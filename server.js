require('dotenv').config();

const crypto = require('crypto');
const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const {
  initDatabase,
  nowIstString,
  touchMeta,
  insertAuditLog,
  getPublicBootstrap,
  getAdminBootstrap,
  mapResultRow
} = require('./db/database');

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'invictus-dev-secret-change-in-production';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const ROLE_META = {
  official: {
    id: 'official',
    title: 'Results Approval Official',
    envKey: 'OFFICIAL_PASSCODE',
    defaultPasscode: 'OFFICIAL2026'
  },
  coordinator: {
    id: 'coordinator',
    title: 'Sports Coordinator',
    envKey: 'COORD_PASSCODE',
    defaultPasscode: 'COORD2026'
  },
  judge: {
    id: 'judge',
    title: 'Judge',
    envKey: 'JUDGE_PASSCODE',
    defaultPasscode: 'JUDGE2026'
  },
  leader: {
    id: 'leader',
    title: 'Team Leader',
    envKey: 'LEADER_PASSCODE',
    defaultPasscode: 'LEADER2026'
  }
};

const VALID_HOUSE_IDS = new Set(['group-a', 'group-b', 'group-c', 'group-d']);
const VALID_RESULT_STATUSES = new Set(['entered', 'submitted', 'verified', 'published', 'returned', 'rejected', 'unpublished', 'archived', 'voided']);
const VALID_PUBLISH_STATUSES = new Set(['draft', 'published', 'unpublished', 'archived']);
const VALID_ENTRY_STATUSES = new Set(['submitted', 'confirmed', 'waitlisted', 'closed']);
const VALID_EVENT_STATUSES = new Set(['scheduled', 'registration_open', 'registration_closed', 'in_progress', 'completed', 'postponed', 'cancelled']);

function safeComparePasscode(provided, expected) {
  const a = Buffer.from(String(provided || ''), 'utf8');
  const b = Buffer.from(String(expected || ''), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const db = initDatabase(process.env.DB_PATH);
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',') }
});

app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',') }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (!payload || !ROLE_META[payload.role]) {
      return res.status(401).json({ error: 'Invalid session role.' });
    }
    req.user = payload;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    authenticateToken(req, res, () => {
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`
        });
      }
      return next();
    });
  };
}

function emitStateChanged(type, details = {}) {
  const payload = { type, at: nowIstString(), ...details };
  io.emit('state:changed', payload);
}

function emitResultPublished(resultRows) {
  const list = (Array.isArray(resultRows) ? resultRows : [resultRows]).filter(Boolean);
  const publicResults = list.map(r => mapResultRow(r, false));
  const at = nowIstString();
  io.emit('result:published', { results: publicResults, at });
  io.emit('state:changed', { type: 'result:published', count: publicResults.length, at });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: nowIstString() });
});

app.post('/api/auth/login', (req, res) => {
  const role = String(req.body?.role || '').trim();
  const passcode = String(req.body?.passcode || '').trim();
  const actorName = String(req.body?.actorName || '').trim();
  const requestedHouse = String(req.body?.houseId || '').trim();
  const judgeScope = String(req.body?.judgeScope || 'all').trim() || 'all';

  const roleMeta = ROLE_META[role];
  if (!roleMeta) {
    return res.status(400).json({ error: 'Select a valid authorized role.' });
  }
  if (actorName.length < 2) {
    return res.status(400).json({ error: 'Official / Staff Name is required (at least 2 characters).' });
  }
  const expectedPasscode = process.env[roleMeta.envKey] || roleMeta.defaultPasscode;
  if (!safeComparePasscode(passcode, expectedPasscode)) {
    return res.status(401).json({ error: `Invalid passcode for ${roleMeta.title}.` });
  }

  let houseId = null;
  if (role === 'leader') {
    houseId = VALID_HOUSE_IDS.has(requestedHouse) ? requestedHouse : 'group-a';
  }

  const sessionUser = {
    id: `${role}:${actorName}`,
    role,
    roleTitle: roleMeta.title,
    name: actorName,
    actorName,
    houseId,
    judgeScope: role === 'judge' ? judgeScope : 'all',
    authenticatedAt: nowIstString()
  };

  const token = jwt.sign(sessionUser, JWT_SECRET, { expiresIn: '12h' });

  insertAuditLog(db, sessionUser, {
    action: 'LOGIN',
    tableName: 'admin_session',
    recordId: role,
    summary: `${roleMeta.title} (${actorName}) signed into the Admin Portal${houseId ? ` (${houseId})` : ''}`,
    houseId
  });
  touchMeta(db, sessionUser);

  return res.json({ token, session: sessionUser });
});

app.post('/api/auth/logout', authenticateToken, (req, res) => {
  insertAuditLog(db, req.user, {
    action: 'LOGOUT',
    tableName: 'admin_session',
    recordId: req.user.role,
    summary: `${req.user.roleTitle} (${req.user.name}) signed out of the Admin Portal`,
    houseId: req.user.houseId || null
  });
  return res.json({ ok: true });
});

app.get('/api/public/bootstrap', (_req, res) => {
  return res.json(getPublicBootstrap(db));
});

app.get('/api/admin/bootstrap', requireRole('official', 'coordinator', 'judge', 'leader'), (req, res) => {
  return res.json(getAdminBootstrap(db, req.user));
});

// =========================================================================
// RESULTS APPROVAL OFFICIAL ENDPOINTS
// =========================================================================
app.patch('/api/official/results/:id/verify', requireRole('official'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });
  const prev = mapResultRow(row, true);
  const note = String(req.body?.note || row.review_note || 'Verified against start list & officiating sheet.').trim();
  const ts = nowIstString();

  db.prepare(`
    UPDATE results
    SET status = 'verified', review_note = ?, verified_by_role = ?, verified_by_name = ?, verified_at = ?,
        updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(note, req.user.roleTitle, req.user.name, ts, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'VERIFY',
    tableName: 'results',
    recordId: row.id,
    summary: `Verified result for ${row.event_id} (${row.team_id}: ${row.performance})`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    reason: note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:verified', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/official/results/:id/publish', requireRole('official'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });
  if (row.status !== 'verified') {
    return res.status(400).json({ error: 'Verify/Approve the result before publishing.' });
  }
  const prev = mapResultRow(row, true);
  const ts = nowIstString();

  db.prepare(`
    UPDATE results
    SET status = 'published', published_by_role = ?, published_by_name = ?, published_at = ?,
        updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(req.user.roleTitle, req.user.name, ts, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'PUBLISH',
    tableName: 'results',
    recordId: row.id,
    summary: `Published official result for ${row.event_id}: ${row.team_id} (${row.performance})`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitResultPublished([updated]);
  return res.json({ result: mapResultRow(updated, true) });
});

app.post('/api/official/results/publish-all', requireRole('official'), (req, res) => {
  const verifiedRows = db.prepare("SELECT * FROM results WHERE status = 'verified'").all();
  if (verifiedRows.length === 0) {
    return res.json({ count: 0, results: [] });
  }
  const ts = nowIstString();
  const updateStmt = db.prepare(`
    UPDATE results
    SET status = 'published', published_by_role = ?, published_by_name = ?, published_at = ?,
        updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `);

  const updatedRows = [];
  const tx = db.transaction(() => {
    for (const r of verifiedRows) {
      const prev = mapResultRow(r, true);
      updateStmt.run(req.user.roleTitle, req.user.name, ts, ts, ts, req.user.roleTitle, req.user.name, r.id);
      const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(r.id);
      updatedRows.push(updated);
      insertAuditLog(db, req.user, {
        action: 'PUBLISH',
        tableName: 'results',
        recordId: r.id,
        summary: `Batch published ${r.event_id}: ${r.team_id} (${r.performance})`,
        oldData: prev,
        newData: mapResultRow(updated, true),
        eventId: r.event_id,
        houseId: r.team_id
      });
    }
    touchMeta(db, req.user);
  });
  tx();

  emitResultPublished(updatedRows);
  return res.json({ count: updatedRows.length, results: updatedRows.map(r => mapResultRow(r, true)) });
});

app.patch('/api/official/results/:id/return-or-reject', requireRole('official'), (req, res) => {
  const targetStatus = String(req.body?.targetStatus || '').trim();
  const note = String(req.body?.note || '').trim();
  if (!['returned', 'rejected'].includes(targetStatus)) {
    return res.status(400).json({ error: 'Invalid targetStatus.' });
  }
  if (!note) {
    return res.status(400).json({ error: 'A note is required to return or reject a result.' });
  }
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });
  const prev = mapResultRow(row, true);
  const ts = nowIstString();

  db.prepare(`
    UPDATE results
    SET status = ?, review_note = ?, updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(targetStatus, note, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: targetStatus === 'rejected' ? 'REJECT' : 'RETURN',
    tableName: 'results',
    recordId: row.id,
    summary: `${targetStatus === 'rejected' ? 'Rejected' : 'Returned'} result for ${row.event_id}`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    reason: note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:returned', { id: row.id, status: targetStatus });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/official/results/:id/correct', requireRole('official'), (req, res) => {
  const performance = String(req.body?.performance || '').trim();
  const medalRaw = String(req.body?.medal || 'none').trim().toLowerCase();
  const note = String(req.body?.note || '').trim();
  if (!performance || !note) {
    return res.status(400).json({ error: 'Corrected mark and update note are required.' });
  }
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });

  const prev = mapResultRow(row, true);
  const medal = ['gold', 'silver', 'bronze', 'none'].includes(medalRaw) ? medalRaw : (row.medal || 'none');
  const placement = medal === 'gold' ? 1 : medal === 'silver' ? 2 : medal === 'bronze' ? 3 : row.placement;
  const ts = nowIstString();
  const correctionNote = `Corrected at ${ts} by ${req.user.roleTitle}: ${note}`;

  db.prepare(`
    UPDATE results
    SET performance = ?, medal = ?, placement = ?, is_corrected = 1, correction_note = ?,
        updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(performance, medal, placement, correctionNote, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'CORRECT',
    tableName: 'results',
    recordId: row.id,
    summary: `Corrected published result for ${row.event_id} (${row.team_id})`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    reason: note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:corrected', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/official/results/:id/unpublish', requireRole('official'), (req, res) => {
  const note = String(req.body?.note || '').trim();
  if (!note) return res.status(400).json({ error: 'Update note required to unpublish.' });
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });

  const prev = mapResultRow(row, true);
  const ts = nowIstString();
  const reviewNote = `Unpublished at ${ts}: ${note}`;

  db.prepare(`
    UPDATE results
    SET status = 'unpublished', review_note = ?, updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(reviewNote, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'UNPUBLISH',
    tableName: 'results',
    recordId: row.id,
    summary: `Unpublished result for ${row.event_id}`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    reason: note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:unpublished', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/official/results/:id/archive', requireRole('official'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result record not found.' });

  const prev = mapResultRow(row, true);
  const ts = nowIstString();
  db.prepare(`
    UPDATE results
    SET status = 'archived', updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'ARCHIVE',
    tableName: 'results',
    recordId: row.id,
    summary: `Archived result record ${row.id}`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:archived', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/official/results/:id/correction-request', requireRole('official'), (req, res) => {
  const approve = Boolean(req.body?.approve);
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row || !row.pending_correction_json) {
    return res.status(404).json({ error: 'Pending correction request not found.' });
  }
  const reqData = JSON.parse(row.pending_correction_json);
  const prev = mapResultRow(row, true);
  const ts = nowIstString();

  if (approve) {
    const corrNote = `Correction approved at ${ts} by ${req.user.roleTitle}: ${reqData.note}`;
    db.prepare(`
      UPDATE results
      SET performance = ?, mark_value = ?, placement = ?, medal = ?, outcome_status = ?,
          is_corrected = 1, correction_note = ?, status = 'published', pending_correction_json = NULL,
          updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
      WHERE id = ?
    `).run(
      reqData.performance,
      reqData.markValue ?? null,
      reqData.placement ?? null,
      reqData.medal || 'none',
      reqData.outcomeStatus || 'normal',
      corrNote,
      ts, ts, req.user.roleTitle, req.user.name,
      row.id
    );
  } else {
    db.prepare(`
      UPDATE results
      SET review_note = ?, pending_correction_json = NULL,
          updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
      WHERE id = ?
    `).run(`Correction request declined by ${req.user.roleTitle} at ${ts}.`, ts, ts, req.user.roleTitle, req.user.name, row.id);
  }

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: approve ? 'APPROVE_CORRECTION' : 'REJECT_CORRECTION',
    tableName: 'results',
    recordId: row.id,
    summary: `${approve ? 'Approved' : 'Rejected'} Judge correction for ${row.event_id}`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    reason: reqData.note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  if (approve) emitResultPublished([updated]);
  else emitStateChanged('result:correction-rejected', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.put('/api/official/scoring', requireRole('official'), (req, res) => {
  const gold = Number(req.body?.gold ?? 10);
  const silver = Number(req.body?.silver ?? 6);
  const bronze = Number(req.body?.bronze ?? 3);
  const isProvisional = Boolean(req.body?.isProvisional);
  const prev = db.prepare('SELECT * FROM scoring_config WHERE id = 1').get();
  const ts = nowIstString();

  db.prepare(`
    UPDATE scoring_config
    SET gold = ?, silver = ?, bronze = ?, is_provisional = ?, last_updated = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = 1
  `).run(gold, silver, bronze, isProvisional ? 1 : 0, ts, req.user.roleTitle, req.user.name);

  insertAuditLog(db, req.user, {
    action: 'UPDATE',
    tableName: 'scoring_config',
    recordId: '1',
    summary: `Updated scoring scheme (${gold}/${silver}/${bronze}, ${isProvisional ? 'Provisional' : 'Official'})`,
    oldData: prev,
    newData: { gold, silver, bronze, isProvisional }
  });
  emitStateChanged('scoring:updated');
  return res.json({ scoringScheme: { isDemo: Boolean(prev.is_demo), isProvisional, gold, silver, bronze } });
});

app.post('/api/official/notices', requireRole('official'), (req, res) => {
  const headline = String(req.body?.headline || '').trim();
  const body = String(req.body?.body || '').trim();
  const kind = req.body?.kind === 'urgent' ? 'urgent' : 'info';
  const internalNote = String(req.body?.internalNote || '').trim();
  const status = req.body?.status === 'draft' ? 'draft' : 'published';
  if (!headline || !body) {
    return res.status(400).json({ error: 'Headline and body are required.' });
  }
  const id = 'NOTICE-' + Date.now();
  const ts = nowIstString();
  const publishedAt = status === 'published' ? ts : null;

  db.prepare(`
    INSERT INTO announcements (id, is_demo, kind, headline, body, internal_note, update_note, is_corrected, status, published_at, last_updated_at, last_updated_by_role, last_updated_by_name)
    VALUES (?, 0, ?, ?, ?, ?, '', 0, ?, ?, ?, ?, ?)
  `).run(id, kind, headline, body, internalNote, status, publishedAt, ts, req.user.roleTitle, req.user.name);

  insertAuditLog(db, req.user, {
    action: status === 'published' ? 'PUBLISH_NOTICE' : 'DRAFT_NOTICE',
    tableName: 'announcements',
    recordId: id,
    summary: `${status === 'published' ? 'Published' : 'Saved draft'} notice: "${headline}"`,
    newData: { id, kind, headline, status }
  });
  touchMeta(db, req.user);
  emitStateChanged('notice:created', { id, status });
  return res.status(201).json({ id, status });
});

app.patch('/api/official/notices/:id/lifecycle', requireRole('official'), (req, res) => {
  const nextStatus = String(req.body?.status || '').trim();
  if (!VALID_PUBLISH_STATUSES.has(nextStatus)) {
    return res.status(400).json({ error: 'Invalid notice status.' });
  }
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Notice not found.' });
  const ts = nowIstString();
  const publishedAt = nextStatus === 'published' && !row.published_at ? ts : row.published_at;

  db.prepare(`
    UPDATE announcements
    SET status = ?, published_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(nextStatus, publishedAt, ts, req.user.roleTitle, req.user.name, row.id);

  insertAuditLog(db, req.user, {
    action: nextStatus.toUpperCase(),
    tableName: 'announcements',
    recordId: row.id,
    summary: `Updated notice "${row.headline}" to ${nextStatus}`,
    oldData: { status: row.status },
    newData: { status: nextStatus }
  });
  touchMeta(db, req.user);
  emitStateChanged('notice:lifecycle', { id: row.id, status: nextStatus });
  return res.json({ ok: true, status: nextStatus });
});

app.patch('/api/official/notices/:id/correct', requireRole('official'), (req, res) => {
  const body = String(req.body?.body || '').trim();
  const note = String(req.body?.note || '').trim();
  if (!body || !note) return res.status(400).json({ error: 'Notice body and update note are required.' });
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Notice not found.' });

  const ts = nowIstString();
  const updateNote = `${note} (${ts} by ${req.user.roleTitle})`;
  db.prepare(`
    UPDATE announcements
    SET body = ?, is_corrected = 1, update_note = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(body, updateNote, ts, req.user.roleTitle, req.user.name, row.id);

  insertAuditLog(db, req.user, {
    action: 'CORRECT_NOTICE',
    tableName: 'announcements',
    recordId: row.id,
    summary: `Corrected published notice "${row.headline}"`,
    oldData: { body: row.body },
    newData: { body, updateNote },
    reason: note
  });
  touchMeta(db, req.user);
  emitStateChanged('notice:corrected', { id: row.id });
  return res.json({ ok: true });
});

// =========================================================================
// SPORTS COORDINATOR ENDPOINTS
// =========================================================================
app.post('/api/coordinator/events', requireRole('coordinator'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Event name is required.' });

  const genderCategory = String(req.body?.genderCategory || 'Boys').trim();
  const category = String(req.body?.category || 'Athletics').trim();
  const competitionFormat = String(req.body?.competitionFormat || 'Individual').trim();
  const resultUnit = String(req.body?.resultUnit || 'score').trim();
  const date = String(req.body?.date || '2026-12-03').trim();
  const startTime = String(req.body?.startTime || 'To be announced').trim() || 'To be announced';
  const endTime = String(req.body?.endTime || 'To be announced').trim() || 'To be announced';
  const venueDisplay = String(req.body?.venueDisplay || 'To be announced').trim() || 'To be announced';
  const rules = String(req.body?.rules || '').trim();
  const publishStatus = req.body?.publishStatus === 'published' ? 'published' : 'draft';
  const id = 'custom-' + Date.now();
  const ts = nowIstString();

  db.prepare(`
    INSERT INTO events (
      id, name, gender_category, category, subcategory, competition_format,
      date, venue_id, venue_display, start_time, end_time, status, publish_status,
      result_unit, rules, status_note, internal_note, update_note, rescheduled, rescheduled_from,
      registration_locked, is_custom, last_updated_at, last_updated_by_role, last_updated_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'scheduled', ?, ?, ?, '', '', '', 0, '', 0, 1, ?, ?, ?)
  `).run(
    id, name, genderCategory, category, category === 'Athletics' ? 'Track' : name,
    competitionFormat, date, venueDisplay, startTime, endTime, publishStatus,
    resultUnit, rules, ts, req.user.roleTitle, req.user.name
  );

  insertAuditLog(db, req.user, {
    action: 'CREATE_EVENT',
    tableName: 'events',
    recordId: id,
    summary: `Created event "${name}" (${genderCategory}) [${publishStatus.toUpperCase()}]`,
    newData: { id, name, genderCategory, date, publishStatus },
    eventId: id
  });
  touchMeta(db, req.user);
  emitStateChanged('event:created', { id, publishStatus });
  return res.status(201).json({ id, publishStatus });
});

app.patch('/api/coordinator/events/:id', requireRole('coordinator'), (req, res) => {
  const cur = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Event not found.' });

  const status = VALID_EVENT_STATUSES.has(req.body?.status) ? req.body.status : cur.status;
  const competitionFormat = String(req.body?.competitionFormat || cur.competition_format).trim();
  const date = String(req.body?.date || cur.date).trim();
  const venueDisplay = String(req.body?.venueDisplay || cur.venue_display).trim() || 'To be announced';
  const startTime = String(req.body?.startTime || cur.start_time).trim() || 'To be announced';
  const endTime = String(req.body?.endTime || cur.end_time).trim() || 'To be announced';
  const rules = String(req.body?.rules ?? cur.rules).trim();
  const statusNote = String(req.body?.statusNote ?? cur.status_note).trim();
  const internalNote = String(req.body?.internalNote ?? cur.internal_note).trim();
  const updateNote = String(req.body?.updateNote || '').trim();

  const timingChanged = date !== cur.date || startTime !== cur.start_time || endTime !== cur.end_time;
  const materialChanged = timingChanged || venueDisplay !== cur.venue_display || status !== cur.status;
  if (cur.publish_status === 'published' && materialChanged && !updateNote) {
    return res.status(400).json({ error: 'Provide a clear Update Note when modifying a published event.' });
  }

  const ts = nowIstString();
  const rescheduled = cur.rescheduled || timingChanged ? 1 : 0;
  const rescheduledFrom = timingChanged ? `${cur.start_time} (${cur.date})` : cur.rescheduled_from;
  const regLocked = status === 'registration_closed' || cur.registration_locked ? 1 : 0;

  db.prepare(`
    UPDATE events
    SET status = ?, competition_format = ?, date = ?, venue_display = ?, start_time = ?, end_time = ?,
        rules = ?, status_note = ?, internal_note = ?, update_note = ?, rescheduled = ?, rescheduled_from = ?,
        registration_locked = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(
    status, competitionFormat, date, venueDisplay, startTime, endTime,
    rules, statusNote, internalNote, updateNote || cur.update_note,
    rescheduled, rescheduledFrom, regLocked, ts, req.user.roleTitle, req.user.name, cur.id
  );

  insertAuditLog(db, req.user, {
    action: 'UPDATE_EVENT',
    tableName: 'events',
    recordId: cur.id,
    summary: `Updated event ${cur.name} (${status})`,
    oldData: { status: cur.status, date: cur.date, startTime: cur.start_time, venueDisplay: cur.venue_display },
    newData: { status, date, startTime, venueDisplay, updateNote },
    reason: updateNote || null,
    eventId: cur.id
  });
  touchMeta(db, req.user);
  emitStateChanged('event:updated', { id: cur.id });
  return res.json({ ok: true });
});

app.patch('/api/coordinator/events/:id/lifecycle', requireRole('coordinator'), (req, res) => {
  const publishStatus = String(req.body?.publishStatus || '').trim();
  const note = String(req.body?.note || '').trim();
  if (!VALID_PUBLISH_STATUSES.has(publishStatus)) {
    return res.status(400).json({ error: 'Invalid publishStatus.' });
  }
  const cur = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Event not found.' });

  const ts = nowIstString();
  db.prepare(`
    UPDATE events
    SET publish_status = ?, update_note = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(publishStatus, note || cur.update_note, ts, req.user.roleTitle, req.user.name, cur.id);

  insertAuditLog(db, req.user, {
    action: publishStatus.toUpperCase(),
    tableName: 'events',
    recordId: cur.id,
    summary: `Set ${cur.name} publish status to ${publishStatus.toUpperCase()}`,
    oldData: { publishStatus: cur.publish_status },
    newData: { publishStatus },
    reason: note || null,
    eventId: cur.id
  });
  touchMeta(db, req.user);
  emitStateChanged('event:lifecycle', { id: cur.id, publishStatus });
  return res.json({ ok: true, publishStatus });
});

app.post('/api/coordinator/entries', requireRole('coordinator'), (req, res) => {
  const eventId = String(req.body?.eventId || '').trim();
  const displayName = String(req.body?.displayName || '').trim();
  const houseId = String(req.body?.houseId || '').trim();
  const genderCategory = String(req.body?.genderCategory || 'Boys').trim();
  const year = String(req.body?.year || '1st Year').trim();
  const department = String(req.body?.department || 'General').trim() || 'General';
  const privatePhone = String(req.body?.privatePhone || '').trim();
  const privateAddress = String(req.body?.privateAddress || '').trim();
  const status = VALID_ENTRY_STATUSES.has(req.body?.status) ? req.body.status : 'confirmed';

  if (displayName.length < 2) return res.status(400).json({ error: 'Participant name must be at least 2 characters.' });
  if (!VALID_HOUSE_IDS.has(houseId)) return res.status(400).json({ error: 'Invalid house selected.' });

  const ev = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
  if (!ev) return res.status(404).json({ error: 'Event not found.' });
  if (ev.gender_category !== 'Mixed' && genderCategory !== ev.gender_category) {
    return res.status(400).json({ error: `Eligibility conflict prevented: ${ev.name} is ${ev.gender_category} only.` });
  }

  let part = db.prepare('SELECT * FROM participants WHERE lower(display_name) = lower(?) AND team_id = ?').get(displayName, houseId);
  if (!part) {
    const partId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO participants (id, display_name, team_id, gender_category, department, year, private_phone, private_address, eligibility_notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 0)
    `).run(partId, displayName, houseId, genderCategory, department, year, privatePhone, privateAddress);
    part = db.prepare('SELECT * FROM participants WHERE id = ?').get(partId);
  } else {
    db.prepare(`
      UPDATE participants
      SET private_phone = CASE WHEN ? != '' THEN ? ELSE private_phone END,
          private_address = CASE WHEN ? != '' THEN ? ELSE private_address END
      WHERE id = ?
    `).run(privatePhone, privatePhone, privateAddress, privateAddress, part.id);
  }

  const dup = db.prepare('SELECT id FROM registrations WHERE event_id = ? AND participant_id = ?').get(ev.id, part.id);
  if (dup) {
    return res.status(409).json({ error: `Duplicate entry prevented: ${displayName} is already registered in ${ev.name}.` });
  }

  const regId = crypto.randomUUID();
  const ts = nowIstString();
  db.prepare(`
    INSERT INTO registrations (id, event_id, participant_id, role, status, internal_note, last_updated_at, last_updated_by_role, last_updated_by_name)
    VALUES (?, ?, ?, 'player', ?, '', ?, ?, ?)
  `).run(regId, ev.id, part.id, status, ts, req.user.roleTitle, req.user.name);

  insertAuditLog(db, req.user, {
    action: 'CREATE_ENTRY',
    tableName: 'registrations',
    recordId: regId,
    summary: `Added ${displayName} (${houseId}) to ${ev.name} [${status}]`,
    newData: { regId, eventId: ev.id, participantId: part.id, status },
    eventId: ev.id,
    houseId
  });
  touchMeta(db, req.user);
  emitStateChanged('entry:created', { eventId: ev.id });
  return res.status(201).json({ id: regId, participantId: part.id });
});

app.patch('/api/coordinator/entries/:id/status', requireRole('coordinator'), (req, res) => {
  const status = String(req.body?.status || '').trim();
  if (!VALID_ENTRY_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid entry status.' });
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.params.id);
  if (!reg) return res.status(404).json({ error: 'Registration not found.' });

  const ts = nowIstString();
  db.prepare(`
    UPDATE registrations
    SET status = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(status, ts, req.user.roleTitle, req.user.name, reg.id);

  insertAuditLog(db, req.user, {
    action: 'UPDATE_ENTRY',
    tableName: 'registrations',
    recordId: reg.id,
    summary: `Updated entry ${reg.id} status to ${status}`,
    oldData: { status: reg.status },
    newData: { status },
    eventId: reg.event_id
  });
  touchMeta(db, req.user);
  emitStateChanged('entry:updated', { id: reg.id });
  return res.json({ ok: true, status });
});

app.delete('/api/coordinator/entries/:id', requireRole('coordinator'), (req, res) => {
  const reg = db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.params.id);
  if (!reg) return res.status(404).json({ error: 'Registration not found.' });
  db.prepare('DELETE FROM registrations WHERE id = ?').run(reg.id);

  insertAuditLog(db, req.user, {
    action: 'DELETE_ENTRY',
    tableName: 'registrations',
    recordId: reg.id,
    summary: `Removed entry from ${reg.event_id}`,
    oldData: reg,
    eventId: reg.event_id
  });
  touchMeta(db, req.user);
  emitStateChanged('entry:deleted', { id: reg.id });
  return res.json({ ok: true });
});

app.patch('/api/coordinator/flags/:id', requireRole('coordinator'), (req, res) => {
  const status = ['open', 'reviewed', 'resolved'].includes(req.body?.status) ? req.body.status : 'reviewed';
  const reply = String(req.body?.coordinatorReply || '').trim();
  const fl = db.prepare('SELECT * FROM team_flags WHERE id = ?').get(req.params.id);
  if (!fl) return res.status(404).json({ error: 'Flag not found.' });

  const ts = nowIstString();
  db.prepare(`
    UPDATE team_flags
    SET status = ?, coordinator_reply = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(status, reply || fl.coordinator_reply, ts, req.user.roleTitle, req.user.name, fl.id);

  insertAuditLog(db, req.user, {
    action: 'FLAG_' + status.toUpperCase(),
    tableName: 'team_flags',
    recordId: fl.id,
    summary: `Marked ${fl.house_id} flag as ${status}`,
    reason: reply || null,
    houseId: fl.house_id,
    eventId: fl.event_id
  });
  touchMeta(db, req.user);
  emitStateChanged('flag:updated', { id: fl.id, status });
  return res.json({ ok: true, status });
});

app.post('/api/coordinator/fixtures/:eventId/generate', requireRole('coordinator'), (req, res) => {
  const eventId = req.params.eventId;
  const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(eventId);
  if (!ev) return res.status(404).json({ error: 'Event not found.' });

  const existing = db.prepare('SELECT draw_locked FROM fixtures WHERE event_id = ?').all(eventId);
  if (existing.some(f => f.draw_locked)) {
    return res.status(400).json({ error: 'Draw is locked. Unlock it first.' });
  }

  const format = req.body?.format === 'knockout' ? 'knockout' : 'round_robin';
  const seeding = req.body?.seeding === 'manual' ? 'manual' : 'random';
  const tieBreakRule = String(req.body?.tieBreakRule || 'head_to_head');
  const order = Array.isArray(req.body?.manualOrder) && req.body.manualOrder.length === 4
    ? req.body.manualOrder.filter(h => VALID_HOUSE_IDS.has(h))
    : ['group-a', 'group-b', 'group-c', 'group-d'];
  const seeds = order.length === 4 ? [...order] : ['group-a', 'group-b', 'group-c', 'group-d'];
  if (seeding === 'random') seeds.sort(() => Math.random() - 0.5);

  const generated = [];
  if (format === 'round_robin') {
    [[seeds[0], seeds[1]], [seeds[2], seeds[3]], [seeds[0], seeds[2]], [seeds[1], seeds[3]], [seeds[0], seeds[3]], [seeds[1], seeds[2]]].forEach(([home, away], i) => {
      generated.push({
        id: crypto.randomUUID(),
        event_id: eventId,
        format: 'round_robin',
        round: `Round ${Math.floor(i / 2) + 1}`,
        match_no: i + 1,
        home_house: home,
        away_house: away,
        scheduled_text: 'To be announced',
        venue_text: 'To be announced',
        status: 'upcoming',
        home_score: null,
        away_score: null,
        winner_house: null,
        next_fixture_id: null,
        third_fixture_id: null,
        draw_locked: 0,
        tie_break_rule: tieBreakRule
      });
    });
  } else {
    const finalId = crypto.randomUUID();
    const thirdId = crypto.randomUUID();
    generated.push(
      { id: crypto.randomUUID(), event_id: eventId, format: 'knockout', round: 'Semi-Final 1', match_no: 1, home_house: seeds[0], away_house: seeds[3], scheduled_text: 'To be announced', venue_text: 'To be announced', status: 'upcoming', home_score: null, away_score: null, winner_house: null, next_fixture_id: finalId, third_fixture_id: thirdId, draw_locked: 0, tie_break_rule: tieBreakRule },
      { id: crypto.randomUUID(), event_id: eventId, format: 'knockout', round: 'Semi-Final 2', match_no: 2, home_house: seeds[1], away_house: seeds[2], scheduled_text: 'To be announced', venue_text: 'To be announced', status: 'upcoming', home_score: null, away_score: null, winner_house: null, next_fixture_id: finalId, third_fixture_id: thirdId, draw_locked: 0, tie_break_rule: tieBreakRule },
      { id: thirdId, event_id: eventId, format: 'knockout', round: '3rd Place', match_no: 3, home_house: null, away_house: null, scheduled_text: 'To be announced', venue_text: 'To be announced', status: 'upcoming', home_score: null, away_score: null, winner_house: null, next_fixture_id: null, third_fixture_id: null, draw_locked: 0, tie_break_rule: tieBreakRule },
      { id: finalId, event_id: eventId, format: 'knockout', round: 'Final', match_no: 4, home_house: null, away_house: null, scheduled_text: 'To be announced', venue_text: 'To be announced', status: 'upcoming', home_score: null, away_score: null, winner_house: null, next_fixture_id: null, third_fixture_id: null, draw_locked: 0, tie_break_rule: tieBreakRule }
    );
  }

  const ins = db.prepare(`
    INSERT INTO fixtures (id, event_id, format, round, match_no, home_house, away_house, scheduled_text, venue_text, status, home_score, away_score, winner_house, next_fixture_id, third_fixture_id, draw_locked, tie_break_rule)
    VALUES (@id, @event_id, @format, @round, @match_no, @home_house, @away_house, @scheduled_text, @venue_text, @status, @home_score, @away_score, @winner_house, @next_fixture_id, @third_fixture_id, @draw_locked, @tie_break_rule)
  `);
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM fixtures WHERE event_id = ?').run(eventId);
    generated.forEach(f => ins.run(f));
    insertAuditLog(db, req.user, {
      action: 'GENERATE_DRAW',
      tableName: 'fixtures',
      recordId: eventId,
      summary: `Generated ${generated.length} ${format} fixtures for ${eventId}`,
      newData: { count: generated.length, format },
      eventId
    });
    touchMeta(db, req.user);
  });
  tx();

  emitStateChanged('fixtures:generated', { eventId });
  return res.status(201).json({ count: generated.length });
});

app.patch('/api/coordinator/fixtures/:eventId/lock', requireRole('coordinator'), (req, res) => {
  const rows = db.prepare('SELECT * FROM fixtures WHERE event_id = ?').all(req.params.eventId);
  if (rows.length === 0) return res.status(404).json({ error: 'No fixtures for this event.' });
  const nextLocked = rows.some(r => r.draw_locked) ? 0 : 1;
  db.prepare('UPDATE fixtures SET draw_locked = ? WHERE event_id = ?').run(nextLocked, req.params.eventId);
  insertAuditLog(db, req.user, {
    action: nextLocked ? 'LOCK_DRAW' : 'UNLOCK_DRAW',
    tableName: 'fixtures',
    recordId: req.params.eventId,
    summary: `${nextLocked ? 'Locked' : 'Unlocked'} fixture draw for ${req.params.eventId}`,
    eventId: req.params.eventId
  });
  touchMeta(db, req.user);
  emitStateChanged('fixtures:lock', { eventId: req.params.eventId });
  return res.json({ drawLocked: Boolean(nextLocked) });
});

app.patch('/api/fixtures/:id', requireRole('coordinator', 'judge'), (req, res) => {
  const f = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(req.params.id);
  if (!f) return res.status(404).json({ error: 'Fixture not found.' });

  const homeScore = req.body?.homeScore === null || req.body?.homeScore === '' || req.body?.homeScore === undefined ? null : Number(req.body.homeScore);
  const awayScore = req.body?.awayScore === null || req.body?.awayScore === '' || req.body?.awayScore === undefined ? null : Number(req.body.awayScore);
  const status = ['upcoming', 'live', 'finished'].includes(req.body?.status) ? req.body.status : f.status;
  const scheduledText = String(req.body?.scheduledText || f.scheduled_text).trim() || 'To be announced';
  const venueText = String(req.body?.venueText || f.venue_text).trim() || 'To be announced';

  let winnerHouse = f.winner_house;
  let loserHouse = null;
  if (status === 'finished' && homeScore !== null && awayScore !== null && homeScore !== awayScore) {
    winnerHouse = homeScore > awayScore ? f.home_house : f.away_house;
    loserHouse = homeScore > awayScore ? f.away_house : f.home_house;
  }

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE fixtures
      SET home_score = ?, away_score = ?, status = ?, scheduled_text = ?, venue_text = ?, winner_house = ?
      WHERE id = ?
    `).run(homeScore, awayScore, status, scheduledText, venueText, winnerHouse, f.id);

    if (winnerHouse && f.next_fixture_id) {
      const col = f.match_no === 1 ? 'home_house' : 'away_house';
      db.prepare(`UPDATE fixtures SET ${col} = ? WHERE id = ?`).run(winnerHouse, f.next_fixture_id);
    }
    if (loserHouse && f.third_fixture_id) {
      const col = f.match_no === 1 ? 'home_house' : 'away_house';
      db.prepare(`UPDATE fixtures SET ${col} = ? WHERE id = ?`).run(loserHouse, f.third_fixture_id);
    }

    insertAuditLog(db, req.user, {
      action: 'UPDATE',
      tableName: 'fixtures',
      recordId: f.id,
      summary: `Updated fixture ${f.round} score/schedule`,
      oldData: f,
      newData: { homeScore, awayScore, status, scheduledText, venueText, winnerHouse },
      eventId: f.event_id
    });
    touchMeta(db, req.user);
  });
  tx();

  emitStateChanged('fixture:updated', { id: f.id });
  return res.json({ ok: true });
});

app.post('/api/fixtures/:eventId/podium', requireRole('coordinator', 'judge'), (req, res) => {
  const rows = db.prepare('SELECT * FROM fixtures WHERE event_id = ? ORDER BY match_no ASC').all(req.params.eventId);
  if (rows.length === 0) return res.status(404).json({ error: 'No fixtures for this event.' });

  let firstHouse = null;
  let secondHouse = null;
  if (rows[0].format === 'knockout') {
    const finalM = rows.find(f => f.round === 'Final' && f.status === 'finished');
    if (finalM && finalM.winner_house) {
      firstHouse = finalM.winner_house;
      secondHouse = finalM.winner_house === finalM.home_house ? finalM.away_house : finalM.home_house;
    }
  } else {
    const stats = {};
    for (const h of VALID_HOUSE_IDS) stats[h] = { houseId: h, pts: 0, diff: 0, gf: 0 };
    for (const f of rows) {
      if (f.status !== 'finished' || !f.home_house || !f.away_house || f.home_score === null || f.away_score === null) continue;
      const hs = Number(f.home_score), as = Number(f.away_score);
      stats[f.home_house].gf += hs;
      stats[f.away_house].gf += as;
      stats[f.home_house].diff += hs - as;
      stats[f.away_house].diff += as - hs;
      if (hs > as) stats[f.home_house].pts += 3;
      else if (as > hs) stats[f.away_house].pts += 3;
      else { stats[f.home_house].pts += 1; stats[f.away_house].pts += 1; }
    }
    const table = Object.values(stats).sort((a, b) => b.pts - a.pts || b.diff - a.diff || b.gf - a.gf);
    firstHouse = table[0]?.houseId || null;
    secondHouse = table[1]?.houseId || null;
  }

  if (!firstHouse) {
    return res.status(400).json({ error: 'Finish decisive match(es) before submitting podium.' });
  }

  const houses = db.prepare('SELECT id, name FROM houses').all();
  const houseMap = Object.fromEntries(houses.map(h => [h.id, h.name]));
  const ts = nowIstString();
  const ins = db.prepare(`
    INSERT INTO results (
      id, client_uuid, is_demo, event_id, participant_id, participant_name, team_id,
      result_type, performance, placement, medal, outcome_status, status,
      entered_by, entered_by_name, entered_by_role, updated_at, last_updated_at, last_updated_by_role, last_updated_by_name
    ) VALUES (?, ?, 0, ?, ?, ?, ?, 'match_outcome', ?, ?, ?, 'normal', 'submitted', ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    [{ house: firstHouse, p: 1, m: 'gold' }, { house: secondHouse, p: 2, m: 'silver' }].forEach(item => {
      if (!item.house) return;
      const id = 'RES-FX-' + Date.now() + '-' + item.p;
      ins.run(
        id, crypto.randomUUID(), req.params.eventId, `TEAM-${item.house}`,
        `${houseMap[item.house] || item.house} Team`, item.house,
        `#${item.p} Finish`, item.p, item.m,
        req.user.id, req.user.name, req.user.roleTitle, ts, ts, req.user.roleTitle, req.user.name
      );
    });
    touchMeta(db, req.user);
  });
  tx();

  emitStateChanged('result:submitted', { eventId: req.params.eventId });
  return res.status(201).json({ ok: true });
});

// =========================================================================
// JUDGE ENDPOINTS
// =========================================================================
app.post('/api/judge/results', requireRole('judge'), (req, res) => {
  const eventId = String(req.body?.eventId || '').trim();
  const teamId = String(req.body?.teamId || '').trim();
  const participantId = String(req.body?.participantId || `TEAM-${teamId}`).trim();
  const resultType = String(req.body?.resultType || 'score').trim();
  const performance = String(req.body?.performance || '').trim();
  const markValue = req.body?.markValue === null || req.body?.markValue === undefined ? null : Number(req.body.markValue);
  const placement = req.body?.placement === null || req.body?.placement === undefined ? null : Number(req.body.placement);
  const medal = ['gold', 'silver', 'bronze', 'none'].includes(req.body?.medal) ? req.body.medal : 'none';
  const outcomeStatus = ['normal', 'tie', 'dq', 'wd', 'dns'].includes(req.body?.outcomeStatus) ? req.body.outcomeStatus : 'normal';
  const targetStatus = req.body?.status === 'entered' ? 'entered' : 'submitted';
  const internalNote = String(req.body?.internalNote || '').trim();

  if (!eventId || !VALID_HOUSE_IDS.has(teamId) || !performance) {
    return res.status(400).json({ error: 'Valid eventId, teamId, and performance mark are required.' });
  }

  const part = db.prepare('SELECT id, display_name, is_demo FROM participants WHERE id = ?').get(participantId);
  const house = db.prepare('SELECT name FROM houses WHERE id = ?').get(teamId);
  const participantName = part ? part.display_name : `${house?.name || teamId} Team`;
  const id = 'RES-' + Date.now();
  const clientUuid = String(req.body?.clientUuid || crypto.randomUUID());
  const ts = nowIstString();

  db.prepare(`
    INSERT INTO results (
      id, client_uuid, is_demo, event_id, participant_id, participant_name, team_id,
      result_type, performance, mark_value, placement, medal, outcome_status, status,
      internal_note, review_note, entered_by, entered_by_name, entered_by_role,
      is_corrected, updated_at, last_updated_at, last_updated_by_role, last_updated_by_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 0, ?, ?, ?, ?)
  `).run(
    id, clientUuid, part?.is_demo ? 1 : 0, eventId, participantId, participantName, teamId,
    resultType, performance, Number.isFinite(markValue) ? markValue : null,
    Number.isFinite(placement) ? placement : null, medal, outcomeStatus, targetStatus,
    internalNote, req.user.id, req.user.name, req.user.roleTitle,
    ts, ts, req.user.roleTitle, req.user.name
  );

  const created = db.prepare('SELECT * FROM results WHERE id = ?').get(id);
  insertAuditLog(db, req.user, {
    action: targetStatus === 'submitted' ? 'SUBMIT_RESULT' : 'ENTER_RESULT',
    tableName: 'results',
    recordId: id,
    summary: `${req.user.roleTitle} ${req.user.name} ${targetStatus} ${eventId}: ${teamId} (${performance})`,
    newData: mapResultRow(created, true),
    eventId,
    houseId: teamId
  });
  touchMeta(db, req.user);
  emitStateChanged('result:created', { id, status: targetStatus });
  return res.status(201).json({ result: mapResultRow(created, true) });
});

app.patch('/api/judge/results/:id/submit', requireRole('judge'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result not found.' });
  if (!['entered', 'returned'].includes(row.status)) {
    return res.status(400).json({ error: 'Only entered or returned results can be submitted.' });
  }
  const prev = mapResultRow(row, true);
  const ts = nowIstString();
  db.prepare(`
    UPDATE results
    SET status = 'submitted', updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'SUBMIT_RESULT',
    tableName: 'results',
    recordId: row.id,
    summary: `Judge submitted ${row.event_id} (${row.performance}) for verification`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:submitted', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.patch('/api/judge/results/:id', requireRole('judge'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result not found.' });
  if (['published', 'verified', 'archived'].includes(row.status)) {
    return res.status(403).json({ error: 'Cannot directly edit verified or published results. Submit a correction request instead.' });
  }
  const performance = String(req.body?.performance || row.performance).trim();
  const internalNote = String(req.body?.internalNote ?? row.internal_note).trim();
  if (!performance) return res.status(400).json({ error: 'Mark cannot be empty.' });

  const prev = mapResultRow(row, true);
  const ts = nowIstString();
  db.prepare(`
    UPDATE results
    SET performance = ?, internal_note = ?, status = 'submitted',
        updated_at = ?, last_updated_at = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = ?
  `).run(performance, internalNote, ts, ts, req.user.roleTitle, req.user.name, row.id);

  const updated = db.prepare('SELECT * FROM results WHERE id = ?').get(row.id);
  insertAuditLog(db, req.user, {
    action: 'REVISE_RESULT',
    tableName: 'results',
    recordId: row.id,
    summary: `Judge revised & resubmitted ${row.event_id} (${performance})`,
    oldData: prev,
    newData: mapResultRow(updated, true),
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:revised', { id: row.id });
  return res.json({ result: mapResultRow(updated, true) });
});

app.post('/api/judge/results/:id/correction-request', requireRole('judge'), (req, res) => {
  const row = db.prepare('SELECT * FROM results WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Result not found.' });
  const performance = String(req.body?.performance || '').trim();
  const note = String(req.body?.note || '').trim();
  if (!performance || !note) {
    return res.status(400).json({ error: 'Corrected mark and explanation note are required.' });
  }
  const ts = nowIstString();
  const pending = {
    performance,
    markValue: row.mark_value,
    placement: row.placement,
    medal: row.medal,
    outcomeStatus: row.outcome_status,
    note,
    requestedByRole: req.user.roleTitle,
    requestedByName: req.user.name,
    requestedAt: ts
  };
  db.prepare('UPDATE results SET pending_correction_json = ? WHERE id = ?').run(JSON.stringify(pending), row.id);

  insertAuditLog(db, req.user, {
    action: 'REQUEST_CORRECTION',
    tableName: 'results',
    recordId: row.id,
    summary: `Judge requested correction on published ${row.event_id} -> ${performance}`,
    reason: note,
    eventId: row.event_id,
    houseId: row.team_id
  });
  touchMeta(db, req.user);
  emitStateChanged('result:correction-requested', { id: row.id });
  return res.json({ ok: true, pendingCorrection: pending });
});

// =========================================================================
// TEAM LEADER ENDPOINTS (HOUSE-SCOPED)
// =========================================================================
app.get('/api/leader/scoped', requireRole('leader'), (req, res) => {
  const data = getAdminBootstrap(db, req.user);
  return res.json({
    houseId: req.user.houseId,
    participants: data.participants,
    registrations: data.registrations,
    teamFlags: data.teamFlags
  });
});

app.post('/api/leader/flags', requireRole('leader'), (req, res) => {
  const houseId = VALID_HOUSE_IDS.has(req.user.houseId) ? req.user.houseId : 'group-a';
  const eventId = String(req.body?.eventId || '').trim();
  const category = String(req.body?.category || 'missing_entry').trim();
  const priority = req.body?.priority === 'urgent' ? 'urgent' : 'normal';
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: 'Details message is required.' });

  const id = 'FLAG-' + Date.now();
  const ts = nowIstString();
  db.prepare(`
    INSERT INTO team_flags (id, house_id, event_id, category, priority, message, status, coordinator_reply, created_at, created_by_role, created_by_name, last_updated_at, last_updated_by_role, last_updated_by_name)
    VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?, ?, ?, ?, ?, ?)
  `).run(id, houseId, eventId, category, priority, message, ts, req.user.roleTitle, req.user.name, ts, req.user.roleTitle, req.user.name);

  insertAuditLog(db, req.user, {
    action: 'FLAG_ISSUE',
    tableName: 'team_flags',
    recordId: id,
    summary: `${houseId} Team Leader flagged ${category} on ${eventId}`,
    newData: { id, houseId, eventId, category, priority },
    eventId,
    houseId
  });
  touchMeta(db, req.user);
  emitStateChanged('flag:created', { id, houseId });
  return res.status(201).json({ id });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
    return next();
  }
  return res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Invictus 2.0 server running on http://localhost:${PORT}`);
  });
}

module.exports = { app, server, io, db };

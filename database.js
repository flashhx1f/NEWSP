const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function nowIstString() {
  try {
    return new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }) + ' IST';
  } catch (e) {
    return new Date().toISOString();
  }
}

const SEED_HOUSES = [
  {
    id: 'group-a',
    group_name: 'Group A',
    name: 'PATRIOT',
    colour_name: 'Burgundy',
    hex: '#7F1D1D',
    accent_hex: '#DC2626',
    flash_primary: '#FF4D6D',
    flash_secondary: '#7F1D1D',
    text_on_badge: '#FFFFFF',
    motto: 'Valor, Discipline, Victory',
    captain: 'To be announced',
    coordinator: 'To be announced',
    emblem_svg: '<svg viewBox="0 0 100 100" class="w-full h-full"><rect width="100" height="100" rx="18" fill="#5B0E14"/><path d="M25 28L42 40V22L50 32L58 22V40L75 28L67 56L58 50V72L50 84L42 72V50L33 56L25 28Z" fill="#FFFFFF"/></svg>'
  },
  {
    id: 'group-b',
    group_name: 'Group B',
    name: 'EMIZANO',
    colour_name: 'Off-white',
    hex: '#F5F5F0',
    accent_hex: '#A8A29E',
    flash_primary: '#F5F5F0',
    flash_secondary: '#3E2B1D',
    text_on_badge: '#29211B',
    motto: 'Grace Under Pressure',
    captain: 'To be announced',
    coordinator: 'To be announced',
    emblem_svg: '<svg viewBox="0 0 100 100" class="w-full h-full"><rect width="100" height="100" rx="18" fill="#F5F5F0"/><circle cx="50" cy="50" r="26" fill="none" stroke="#3E2B1D" stroke-width="6"/><path d="M38 30H64M38 30V66H54M50 44H64M50 44V74" stroke="#3E2B1D" stroke-width="6" stroke-linecap="round"/></svg>'
  },
  {
    id: 'group-c',
    group_name: 'Group C',
    name: 'ROZARIO',
    colour_name: 'Blue',
    hex: '#1D4ED8',
    accent_hex: '#3B82F6',
    flash_primary: '#38BDF8',
    flash_secondary: '#1D4ED8',
    text_on_badge: '#FFFFFF',
    motto: 'Relentless Spirit & Unity',
    captain: 'To be announced',
    coordinator: 'To be announced',
    emblem_svg: '<svg viewBox="0 0 100 100" class="w-full h-full"><rect width="100" height="100" rx="18" fill="#1E3A8A"/><path d="M22 18H78V54C78 72 50 85 50 85C50 85 22 72 22 54V18Z" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="4"/><polygon points="35,44 52,32 68,42 62,64 42,68 32,56" fill="#FFFFFF"/></svg>'
  },
  {
    id: 'group-d',
    group_name: 'Group D',
    name: 'CATALONIA',
    colour_name: 'Green',
    hex: '#15803D',
    accent_hex: '#22C55E',
    flash_primary: '#00FF88',
    flash_secondary: '#15803D',
    text_on_badge: '#FFFFFF',
    motto: 'Precision, Speed, Triumph',
    captain: 'To be announced',
    coordinator: 'To be announced',
    emblem_svg: '<svg viewBox="0 0 100 100" class="w-full h-full"><rect width="100" height="100" rx="18" fill="#0B1910"/><polygon points="50,12 52.5,18 59,18 54,22 56,28 50,24 44,28 46,22 41,18 47.5,18" fill="#D4A44C"/><path d="M28 34H46V82L28 65V34ZM54 34H72V62L54 78V34Z" fill="none" stroke="#D4A44C" stroke-width="5"/></svg>'
  }
];

const KALPETTA_VENUE = 'M. K. Jinachandran Memorial District Stadium, Kalpetta, Wayanad';

const SEED_EVENTS = [
  { id: 'ath-boys-01', name: '100 m Race', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-02', name: '200 m Race', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-03', name: '400 m Race', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-04', name: '1500 m Race', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-05', name: '4 × 400 m Relay', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Relay', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-06', name: '4 × 100 m Relay', gender_category: 'Boys', category: 'Athletics', subcategory: 'Track', competition_format: 'Relay', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'ath-boys-07', name: 'Long Jump', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-boys-08', name: 'High Jump', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'height' },
  { id: 'ath-boys-09', name: 'Shot Put', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-boys-10', name: 'Discus Throw', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-boys-11', name: 'Javelin Throw', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-boys-12', name: 'Hammer Throw', gender_category: 'Boys', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-girls-13', name: 'Shot Put', gender_category: 'Girls', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-girls-14', name: 'Discus Throw', gender_category: 'Girls', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-girls-15', name: 'Hammer Throw', gender_category: 'Girls', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-girls-16', name: 'Javelin Throw', gender_category: 'Girls', category: 'Athletics', subcategory: 'Field', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: null, date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'distance' },
  { id: 'ath-girls-walk-25', name: 'Race Walking', gender_category: 'Girls', category: 'Athletics', subcategory: 'Track', competition_format: 'Individual', min_participants: null, max_participants: null, source_note: 'Girls walking confirmed by coordinator; distance not yet specified.', date: '2026-12-09', venue_id: 'kalpetta-district-stadium', venue_display: KALPETTA_VENUE, result_unit: 'time' },
  { id: 'sport-boys-17', name: 'Football', gender_category: 'Boys', category: 'Team Sports', subcategory: 'Football', competition_format: 'Team', min_participants: 10, max_participants: 12, source_note: '10–12 registered players per team per master book; match line-up requirements To be announced.', date: '2026-12-02', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-boys-18', name: 'Cricket', gender_category: 'Boys', category: 'Team Sports', subcategory: 'Cricket', competition_format: 'Team', min_participants: 10, max_participants: 12, source_note: '10–12 registered players per team per master book; match line-up requirements To be announced.', date: '2026-12-02', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-boys-19', name: 'Badminton – Singles', gender_category: 'Boys', category: 'Team Sports', subcategory: 'Badminton', competition_format: 'Individual', min_participants: 3, max_participants: 5, source_note: '3–5 boys registered per team across singles & doubles combined; max 1 designated substitute.', date: '2026-12-03', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-boys-20', name: 'Badminton – Doubles', gender_category: 'Boys', category: 'Team Sports', subcategory: 'Badminton', competition_format: 'Pair', min_participants: 3, max_participants: 5, source_note: '3–5 boys registered per team across singles & doubles combined; max 1 designated substitute.', date: '2026-12-03', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-girls-21', name: 'Kho-Kho', gender_category: 'Girls', category: 'Team Sports', subcategory: 'Kho-Kho', competition_format: 'Team', min_participants: null, max_participants: null, source_note: 'Team-size limit not supplied in official kit.', date: '2026-12-03', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-girls-22', name: 'Badminton – Singles', gender_category: 'Girls', category: 'Team Sports', subcategory: 'Badminton', competition_format: 'Individual', min_participants: 3, max_participants: 5, source_note: '3–5 girls registered per team across singles & doubles combined; max 1 designated substitute.', date: '2026-12-03', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-girls-23', name: 'Badminton – Doubles', gender_category: 'Girls', category: 'Team Sports', subcategory: 'Badminton', competition_format: 'Pair', min_participants: 3, max_participants: 5, source_note: '3–5 girls registered per team across singles & doubles combined; max 1 designated substitute.', date: '2026-12-03', venue_id: null, venue_display: 'To be announced', result_unit: 'score' },
  { id: 'sport-girls-24', name: 'Penalty Shootout (Girls)', gender_category: 'Girls', category: 'Team Sports', subcategory: 'Penalty Shootout', competition_format: 'Team / format TBD', min_participants: 5, max_participants: null, source_note: 'Minimum 5 per rules document; upper squad cap and shootout format To be announced.', date: '2026-12-02', venue_id: null, venue_display: 'To be announced', result_unit: 'score' }
];

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS houses (
    id TEXT PRIMARY KEY,
    group_name TEXT NOT NULL,
    name TEXT NOT NULL,
    colour_name TEXT NOT NULL,
    hex TEXT NOT NULL,
    accent_hex TEXT NOT NULL,
    flash_primary TEXT NOT NULL,
    flash_secondary TEXT NOT NULL,
    text_on_badge TEXT NOT NULL,
    motto TEXT NOT NULL,
    captain TEXT NOT NULL,
    coordinator TEXT NOT NULL,
    emblem_svg TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender_category TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    competition_format TEXT NOT NULL,
    min_participants INTEGER,
    max_participants INTEGER,
    source_note TEXT,
    date TEXT NOT NULL,
    venue_id TEXT,
    venue_display TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled',
    publish_status TEXT NOT NULL DEFAULT 'published',
    result_unit TEXT NOT NULL DEFAULT 'score',
    rules TEXT DEFAULT '',
    status_note TEXT DEFAULT '',
    internal_note TEXT DEFAULT '',
    update_note TEXT DEFAULT '',
    rescheduled INTEGER NOT NULL DEFAULT 0,
    rescheduled_from TEXT DEFAULT '',
    registration_locked INTEGER NOT NULL DEFAULT 0,
    is_custom INTEGER NOT NULL DEFAULT 0,
    last_updated_at TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS participants (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    team_id TEXT NOT NULL REFERENCES houses(id),
    gender_category TEXT NOT NULL,
    department TEXT DEFAULT '',
    year TEXT DEFAULT '',
    private_phone TEXT DEFAULT '',
    private_address TEXT DEFAULT '',
    eligibility_notes TEXT DEFAULT '',
    is_demo INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS registrations (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'player',
    status TEXT NOT NULL DEFAULT 'submitted',
    internal_note TEXT DEFAULT '',
    last_updated_at TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL,
    UNIQUE(event_id, participant_id)
  );

  CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY,
    client_uuid TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    event_id TEXT NOT NULL,
    participant_id TEXT,
    participant_name TEXT,
    team_id TEXT NOT NULL REFERENCES houses(id),
    result_type TEXT NOT NULL DEFAULT 'score',
    performance TEXT NOT NULL,
    mark_value REAL,
    placement INTEGER,
    medal TEXT DEFAULT 'none',
    outcome_status TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'entered',
    internal_note TEXT DEFAULT '',
    review_note TEXT DEFAULT '',
    entered_by TEXT,
    entered_by_name TEXT,
    entered_by_role TEXT,
    verified_by_role TEXT,
    verified_by_name TEXT,
    verified_at TEXT,
    published_by_role TEXT,
    published_by_name TEXT,
    published_at TEXT,
    void_reason TEXT,
    is_corrected INTEGER NOT NULL DEFAULT 0,
    correction_note TEXT,
    pending_correction_json TEXT,
    updated_at TEXT NOT NULL,
    last_updated_at TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS fixtures (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    format TEXT NOT NULL,
    round TEXT NOT NULL,
    match_no INTEGER NOT NULL,
    home_house TEXT,
    away_house TEXT,
    scheduled_text TEXT NOT NULL DEFAULT 'To be announced',
    venue_text TEXT NOT NULL DEFAULT 'To be announced',
    status TEXT NOT NULL DEFAULT 'upcoming',
    home_score INTEGER,
    away_score INTEGER,
    winner_house TEXT,
    next_fixture_id TEXT,
    third_fixture_id TEXT,
    draw_locked INTEGER NOT NULL DEFAULT 0,
    tie_break_rule TEXT DEFAULT 'head_to_head'
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id TEXT PRIMARY KEY,
    is_demo INTEGER NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'info',
    headline TEXT NOT NULL,
    body TEXT NOT NULL,
    internal_note TEXT DEFAULT '',
    update_note TEXT DEFAULT '',
    is_corrected INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    published_at TEXT,
    last_updated_at TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS team_flags (
    id TEXT PRIMARY KEY,
    house_id TEXT NOT NULL REFERENCES houses(id),
    event_id TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    coordinator_reply TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    created_by_role TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    last_updated_at TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS scoring_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    is_demo INTEGER NOT NULL DEFAULT 1,
    is_provisional INTEGER NOT NULL DEFAULT 1,
    gold INTEGER NOT NULL DEFAULT 10,
    silver INTEGER NOT NULL DEFAULT 6,
    bronze INTEGER NOT NULL DEFAULT 3,
    last_updated TEXT NOT NULL,
    last_updated_by_role TEXT NOT NULL,
    last_updated_by_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    actor_id TEXT,
    actor_name TEXT,
    actor_role TEXT,
    actor_role_id TEXT,
    action TEXT NOT NULL,
    table_name TEXT NOT NULL,
    record_id TEXT,
    summary TEXT NOT NULL,
    old_data_json TEXT,
    new_data_json TEXT,
    reason TEXT,
    event_id TEXT,
    house_id TEXT
  );
`;

function initDatabase(dbPathInput) {
  const dbPath = path.resolve(dbPathInput || path.join(__dirname, 'invictus.sqlite'));
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);

  const houseCount = db.prepare('SELECT COUNT(*) AS cnt FROM houses').get().cnt;
  if (houseCount === 0) {
    const insertHouse = db.prepare(`
      INSERT INTO houses (id, group_name, name, colour_name, hex, accent_hex, flash_primary, flash_secondary, text_on_badge, motto, captain, coordinator, emblem_svg)
      VALUES (@id, @group_name, @name, @colour_name, @hex, @accent_hex, @flash_primary, @flash_secondary, @text_on_badge, @motto, @captain, @coordinator, @emblem_svg)
    `);
    const tx = db.transaction(rows => rows.forEach(r => insertHouse.run(r)));
    tx(SEED_HOUSES);
  }

  const eventCount = db.prepare('SELECT COUNT(*) AS cnt FROM events').get().cnt;
  if (eventCount === 0) {
    const insertEvent = db.prepare(`
      INSERT INTO events (
        id, name, gender_category, category, subcategory, competition_format,
        min_participants, max_participants, source_note, date, venue_id, venue_display,
        start_time, end_time, status, publish_status, result_unit, rules,
        status_note, internal_note, update_note, rescheduled, rescheduled_from,
        registration_locked, is_custom, last_updated_at, last_updated_by_role, last_updated_by_name
      ) VALUES (
        @id, @name, @gender_category, @category, @subcategory, @competition_format,
        @min_participants, @max_participants, @source_note, @date, @venue_id, @venue_display,
        'To be announced', 'To be announced', 'scheduled', 'published', @result_unit, '',
        '', '', '', 0, '',
        0, 0, '27 Nov 2026, 00:18 IST', 'Sports Coordinator', 'System Seed'
      )
    `);
    const tx = db.transaction(rows => rows.forEach(r => insertEvent.run(r)));
    tx(SEED_EVENTS);
  }

  const scoringCount = db.prepare('SELECT COUNT(*) AS cnt FROM scoring_config').get().cnt;
  if (scoringCount === 0) {
    db.prepare(`
      INSERT INTO scoring_config (id, is_demo, is_provisional, gold, silver, bronze, last_updated, last_updated_by_role, last_updated_by_name)
      VALUES (1, 1, 1, 10, 6, 3, '27 Nov 2026, 00:18 IST', 'Sports Coordinator', 'System Seed')
    `).run();
  }

  const partCount = db.prepare('SELECT COUNT(*) AS cnt FROM participants').get().cnt;
  if (partCount === 0) {
    const insertPart = db.prepare(`
      INSERT INTO participants (id, display_name, team_id, gender_category, department, year, private_phone, private_address, eligibility_notes, is_demo)
      VALUES (@id, @display_name, @team_id, @gender_category, @department, @year, @private_phone, @private_address, @eligibility_notes, @is_demo)
    `);
    [
      { id: 'DEMO-A-01', display_name: 'Demo Athlete A', team_id: 'group-a', gender_category: 'Boys', department: 'Computer Science', year: '2nd Year', private_phone: '+91 98000-00101', private_address: 'Hostel Block A, Room 104', eligibility_notes: 'Medical clearance verified', is_demo: 1 },
      { id: 'DEMO-B-01', display_name: 'Demo Athlete B', team_id: 'group-b', gender_category: 'Boys', department: 'Commerce', year: '3rd Year', private_phone: '+91 98000-00102', private_address: 'Hostel Block B, Room 208', eligibility_notes: 'ID card verified', is_demo: 1 },
      { id: 'DEMO-C-01', display_name: 'Demo Athlete C', team_id: 'group-c', gender_category: 'Girls', department: 'Economics', year: '1st Year', private_phone: '+91 98000-00103', private_address: 'College Women Hostel, Room 12', eligibility_notes: 'Cleared for athletics', is_demo: 1 },
      { id: 'DEMO-D-01', display_name: 'Demo Athlete D', team_id: 'group-d', gender_category: 'Girls', department: 'Physics', year: '2nd Year', private_phone: '+91 98000-00104', private_address: 'Day Scholar — Kalpetta Town', eligibility_notes: 'Cleared for track & field', is_demo: 1 }
    ].forEach(p => insertPart.run(p));

    const insertReg = db.prepare(`
      INSERT INTO registrations (id, event_id, participant_id, role, status, internal_note, last_updated_at, last_updated_by_role, last_updated_by_name)
      VALUES (@id, @event_id, @participant_id, @role, @status, @internal_note, @last_updated_at, @last_updated_by_role, @last_updated_by_name)
    `);
    [
      { id: 'DEMO-REG-01', event_id: 'ath-boys-01', participant_id: 'DEMO-A-01', role: 'player', status: 'confirmed', internal_note: 'Lane 4 assignment', last_updated_at: '27 Nov 2026, 10:00 IST', last_updated_by_role: 'Sports Coordinator', last_updated_by_name: 'System Seed' },
      { id: 'DEMO-REG-02', event_id: 'ath-boys-01', participant_id: 'DEMO-B-01', role: 'player', status: 'confirmed', internal_note: 'Lane 5 assignment', last_updated_at: '27 Nov 2026, 10:00 IST', last_updated_by_role: 'Sports Coordinator', last_updated_by_name: 'System Seed' },
      { id: 'DEMO-REG-03', event_id: 'ath-girls-13', participant_id: 'DEMO-C-01', role: 'player', status: 'submitted', internal_note: 'Awaiting warm-up check', last_updated_at: '27 Nov 2026, 10:05 IST', last_updated_by_role: 'Sports Coordinator', last_updated_by_name: 'System Seed' },
      { id: 'DEMO-REG-04', event_id: 'ath-girls-walk-25', participant_id: 'DEMO-D-01', role: 'player', status: 'confirmed', internal_note: '', last_updated_at: '27 Nov 2026, 10:10 IST', last_updated_by_role: 'Sports Coordinator', last_updated_by_name: 'System Seed' }
    ].forEach(r => insertReg.run(r));
  }

  const resCount = db.prepare('SELECT COUNT(*) AS cnt FROM results').get().cnt;
  if (resCount === 0) {
    db.prepare(`
      INSERT INTO results (
        id, client_uuid, is_demo, event_id, participant_id, participant_name, team_id,
        result_type, performance, mark_value, placement, medal, outcome_status, status,
        internal_note, review_note, entered_by, entered_by_name, entered_by_role,
        is_corrected, updated_at, last_updated_at, last_updated_by_role, last_updated_by_name
      ) VALUES (
        'DEMO-RESULT-01', 'demo-res-01', 1, 'ath-boys-01', 'DEMO-A-01', 'Demo Athlete A', 'group-a',
        'time', '00:12.40', 12.40, 1, 'gold', 'normal', 'submitted',
        'Electronic timing +0.4 m/s tailwind (restricted internal judge note)', '', 'judge-panel', 'Demo Judge', 'Judge',
        0, '27 Nov 2026, 12:00 IST', '27 Nov 2026, 12:00 IST', 'Judge', 'Demo Judge'
      )
    `).run();
  }

  const annCount = db.prepare('SELECT COUNT(*) AS cnt FROM announcements').get().cnt;
  if (annCount === 0) {
    const insertAnn = db.prepare(`
      INSERT INTO announcements (id, is_demo, kind, headline, body, internal_note, update_note, is_corrected, status, published_at, last_updated_at, last_updated_by_role, last_updated_by_name)
      VALUES (@id, @is_demo, @kind, @headline, @body, @internal_note, '', 0, @status, @published_at, @last_updated_at, @last_updated_by_role, @last_updated_by_name)
    `);
    insertAnn.run({
      id: 'OFFICIAL-CHANGELOG-01',
      is_demo: 0,
      kind: 'info',
      headline: 'Official Update — Schedule & Stadium Confirmation',
      body: 'Day 1 & Day 2 team sports venues remain To be announced; Day 3 Athletics & Closing Ceremony confirmed at M. K. Jinachandran Memorial District Stadium, Kalpetta.',
      internal_note: 'Confirmed via Principal circular #SD-2026-04',
      status: 'published',
      published_at: '13 Nov 2026',
      last_updated_at: '13 Nov 2026, 16:00 IST',
      last_updated_by_role: 'Results Approval Official',
      last_updated_by_name: 'Organising Committee'
    });
    insertAnn.run({
      id: 'DEMO-NOTICE-01',
      is_demo: 1,
      kind: 'info',
      headline: 'Demonstration draft notice — internal preview only',
      body: 'This draft notice stays hidden from public pages until published by the Results Approval Official.',
      internal_note: 'Draft check before Day 1 briefing',
      status: 'draft',
      published_at: null,
      last_updated_at: '27 Nov 2026, 09:00 IST',
      last_updated_by_role: 'Results Approval Official',
      last_updated_by_name: 'System Seed'
    });
  }

  const flagCount = db.prepare('SELECT COUNT(*) AS cnt FROM team_flags').get().cnt;
  if (flagCount === 0) {
    db.prepare(`
      INSERT INTO team_flags (id, house_id, event_id, category, priority, message, status, coordinator_reply, created_at, created_by_role, created_by_name, last_updated_at, last_updated_by_role, last_updated_by_name)
      VALUES ('FLAG-DEMO-01', 'group-a', 'sport-boys-17', 'missing_entry', 'urgent', 'PATRIOT Boys Football squad currently has fewer than 10 confirmed players; additional nominations submitted for verification.', 'open', '', '27 Nov 2026, 11:30 IST', 'Team Leader', 'PATRIOT Team Leader', '27 Nov 2026, 11:30 IST', 'Team Leader', 'PATRIOT Team Leader')
    `).run();
  }

  const auditCount = db.prepare('SELECT COUNT(*) AS cnt FROM audit_logs').get().cnt;
  if (auditCount === 0) {
    db.prepare(`
      INSERT INTO audit_logs (id, at, actor_id, actor_name, actor_role, actor_role_id, action, table_name, record_id, summary, old_data_json, new_data_json, reason, event_id, house_id)
      VALUES ('DEMO-LOG-01', '27 Nov 2026, 12:00 IST', 'judge-panel', 'Demo Judge', 'Judge', 'judge', 'SUBMIT', 'results', 'DEMO-RESULT-01', 'Judge Demo Judge submitted result for Boys 100 m Race (PATRIOT, 00:12.40) for official verification', NULL, @newData, NULL, 'ath-boys-01', 'group-a')
    `).run({ newData: JSON.stringify({ event_id: 'ath-boys-01', house_id: 'group-a', mark_text: '00:12.40', status: 'submitted' }) });
  }

  return db;
}

function mapEventRow(row, includePrivate = false) {
  const base = {
    id: row.id,
    name: row.name,
    genderCategory: row.gender_category,
    category: row.category,
    subcategory: row.subcategory,
    competitionFormat: row.competition_format,
    minParticipants: row.min_participants,
    maxParticipants: row.max_participants,
    sourceNote: row.source_note,
    date: row.date,
    venueId: row.venue_id,
    venueDisplay: row.venue_display,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    publishStatus: row.publish_status,
    resultUnit: row.result_unit,
    rules: row.rules || '',
    statusNote: row.status_note || '',
    updateNote: row.update_note || '',
    rescheduled: Boolean(row.rescheduled),
    rescheduledFrom: row.rescheduled_from || '',
    registrationLocked: Boolean(row.registration_locked),
    isCustom: Boolean(row.is_custom),
    lastUpdatedAt: row.last_updated_at,
    lastUpdatedByRole: row.last_updated_by_role,
    lastUpdatedByName: row.last_updated_by_name
  };
  if (includePrivate) {
    base.internalNote = row.internal_note || '';
  }
  return base;
}

function mapParticipantRow(row, includePrivate = false) {
  const base = {
    id: row.id,
    displayName: row.display_name,
    teamId: row.team_id,
    genderCategory: row.gender_category,
    department: row.department || '',
    year: row.year || '',
    isDemo: Boolean(row.is_demo)
  };
  if (includePrivate) {
    base.privatePhone = row.private_phone || '';
    base.privateAddress = row.private_address || '';
    base.eligibilityNotes = row.eligibility_notes || '';
  }
  return base;
}

function mapRegistrationRow(row, includePrivate = false) {
  const base = {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    role: row.role,
    status: row.status,
    lastUpdatedAt: row.last_updated_at,
    lastUpdatedByRole: row.last_updated_by_role,
    lastUpdatedByName: row.last_updated_by_name
  };
  if (includePrivate) {
    base.internalNote = row.internal_note || '';
  }
  return base;
}

function mapResultRow(row, includePrivate = false) {
  const base = {
    id: row.id,
    clientUuid: row.client_uuid,
    isDemo: Boolean(row.is_demo),
    eventId: row.event_id,
    participantId: row.participant_id,
    participantName: row.participant_name,
    teamId: row.team_id,
    resultType: row.result_type,
    performance: row.performance,
    markValue: row.mark_value,
    placement: row.placement,
    medal: row.medal || 'none',
    outcomeStatus: row.outcome_status || 'normal',
    status: row.status,
    isCorrected: Boolean(row.is_corrected),
    correctionNote: row.correction_note || null,
    updatedAt: row.updated_at,
    lastUpdatedAt: row.last_updated_at,
    lastUpdatedByRole: row.last_updated_by_role,
    lastUpdatedByName: row.last_updated_by_name
  };
  if (includePrivate) {
    base.internalNote = row.internal_note || '';
    base.reviewNote = row.review_note || '';
    base.enteredBy = row.entered_by;
    base.enteredByName = row.entered_by_name;
    base.enteredByRole = row.entered_by_role;
    base.verifiedByRole = row.verified_by_role;
    base.verifiedByName = row.verified_by_name;
    base.verifiedAt = row.verified_at;
    base.publishedByRole = row.published_by_role;
    base.publishedByName = row.published_by_name;
    base.publishedAt = row.published_at;
    base.voidReason = row.void_reason;
    base.pendingCorrection = row.pending_correction_json ? JSON.parse(row.pending_correction_json) : null;
  }
  return base;
}

function mapFixtureRow(row) {
  return {
    id: row.id,
    eventId: row.event_id,
    format: row.format,
    round: row.round,
    matchNo: row.match_no,
    homeHouse: row.home_house,
    awayHouse: row.away_house,
    scheduledText: row.scheduled_text,
    venueText: row.venue_text,
    status: row.status,
    homeScore: row.home_score,
    awayScore: row.away_score,
    winnerHouse: row.winner_house,
    nextFixtureId: row.next_fixture_id,
    thirdFixtureId: row.third_fixture_id,
    drawLocked: Boolean(row.draw_locked),
    tieBreakRule: row.tie_break_rule || 'head_to_head'
  };
}

function mapAnnouncementRow(row, includePrivate = false) {
  const base = {
    id: row.id,
    isDemo: Boolean(row.is_demo),
    kind: row.kind,
    headline: row.headline,
    body: row.body,
    updateNote: row.update_note || '',
    isCorrected: Boolean(row.is_corrected),
    status: row.status,
    publishedAt: row.published_at,
    lastUpdatedAt: row.last_updated_at,
    lastUpdatedByRole: row.last_updated_by_role,
    lastUpdatedByName: row.last_updated_by_name
  };
  if (includePrivate) {
    base.internalNote = row.internal_note || '';
  }
  return base;
}

function mapFlagRow(row) {
  return {
    id: row.id,
    houseId: row.house_id,
    eventId: row.event_id,
    category: row.category,
    priority: row.priority,
    message: row.message,
    status: row.status,
    coordinatorReply: row.coordinator_reply || '',
    createdAt: row.created_at,
    createdByRole: row.created_by_role,
    createdByName: row.created_by_name,
    lastUpdatedAt: row.last_updated_at,
    lastUpdatedByRole: row.last_updated_by_role,
    lastUpdatedByName: row.last_updated_by_name
  };
}

function buildEventStateFromRows(rows, includePrivate) {
  const customEvents = [];
  const eventOverrides = {};
  for (const row of rows) {
    const mapped = mapEventRow(row, includePrivate);
    if (mapped.isCustom) {
      customEvents.push(mapped);
    } else {
      eventOverrides[mapped.id] = {
        status: mapped.status,
        publishStatus: mapped.publishStatus,
        competitionFormat: mapped.competitionFormat,
        date: mapped.date,
        venueDisplay: mapped.venueDisplay,
        startTime: mapped.startTime,
        endTime: mapped.endTime,
        rules: mapped.rules,
        statusNote: mapped.statusNote,
        updateNote: mapped.updateNote,
        rescheduled: mapped.rescheduled,
        rescheduledFrom: mapped.rescheduledFrom,
        registrationLocked: mapped.registrationLocked,
        lastUpdatedAt: mapped.lastUpdatedAt,
        lastUpdatedByRole: mapped.lastUpdatedByRole,
        lastUpdatedByName: mapped.lastUpdatedByName,
        ...(includePrivate ? { internalNote: mapped.internalNote || '' } : {})
      };
    }
  }
  return { customEvents, eventOverrides };
}

function getScoringConfig(db) {
  const sc = db.prepare('SELECT * FROM scoring_config WHERE id = 1').get();
  return {
    scoringScheme: {
      isDemo: Boolean(sc.is_demo),
      isProvisional: Boolean(sc.is_provisional),
      gold: sc.gold,
      silver: sc.silver,
      bronze: sc.bronze
    },
    lastUpdated: sc.last_updated,
    lastUpdatedByRole: sc.last_updated_by_role,
    lastUpdatedByName: sc.last_updated_by_name
  };
}

function touchMeta(db, actor) {
  const ts = nowIstString();
  db.prepare(`
    UPDATE scoring_config
    SET last_updated = ?, last_updated_by_role = ?, last_updated_by_name = ?
    WHERE id = 1
  `).run(ts, actor.roleTitle, actor.name);
  return ts;
}

function insertAuditLog(db, actor, entry) {
  const id = 'LOG-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
  const at = nowIstString();
  db.prepare(`
    INSERT INTO audit_logs (
      id, at, actor_id, actor_name, actor_role, actor_role_id,
      action, table_name, record_id, summary, old_data_json, new_data_json, reason, event_id, house_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    at,
    actor.id,
    actor.name,
    actor.roleTitle,
    actor.role,
    entry.action,
    entry.tableName,
    entry.recordId || null,
    entry.summary,
    entry.oldData ? JSON.stringify(entry.oldData) : null,
    entry.newData ? JSON.stringify(entry.newData) : null,
    entry.reason || null,
    entry.eventId || null,
    entry.houseId || null
  );
}

function getPublicBootstrap(db) {
  const meta = getScoringConfig(db);
  const allEventRows = db.prepare('SELECT * FROM events ORDER BY date ASC, id ASC').all();
  const customEvents = [];
  const eventOverrides = {};
  for (const row of allEventRows) {
    if (row.publish_status === 'published') {
      const mapped = mapEventRow(row, false);
      if (mapped.isCustom) {
        customEvents.push(mapped);
      } else {
        eventOverrides[mapped.id] = {
          status: mapped.status,
          publishStatus: 'published',
          competitionFormat: mapped.competitionFormat,
          date: mapped.date,
          venueDisplay: mapped.venueDisplay,
          startTime: mapped.startTime,
          endTime: mapped.endTime,
          rules: mapped.rules,
          statusNote: mapped.statusNote,
          updateNote: mapped.updateNote,
          rescheduled: mapped.rescheduled,
          rescheduledFrom: mapped.rescheduledFrom,
          registrationLocked: mapped.registrationLocked,
          lastUpdatedAt: mapped.lastUpdatedAt,
          lastUpdatedByRole: mapped.lastUpdatedByRole,
          lastUpdatedByName: mapped.lastUpdatedByName
        };
      }
    } else if (!row.is_custom) {
      eventOverrides[row.id] = { publishStatus: row.publish_status };
    }
  }

  const participants = db.prepare('SELECT * FROM participants ORDER BY display_name ASC').all().map(r => mapParticipantRow(r, false));
  const results = db.prepare("SELECT * FROM results WHERE status = 'published' ORDER BY rowid ASC").all().map(r => mapResultRow(r, false));
  const fixtures = db.prepare('SELECT * FROM fixtures ORDER BY event_id ASC, match_no ASC').all().map(mapFixtureRow);
  const announcements = db.prepare("SELECT * FROM announcements WHERE status = 'published' ORDER BY rowid DESC").all().map(r => mapAnnouncementRow(r, false));

  return {
    lastUpdated: meta.lastUpdated,
    lastUpdatedByRole: meta.lastUpdatedByRole,
    lastUpdatedByName: meta.lastUpdatedByName,
    scoringScheme: meta.scoringScheme,
    customEvents,
    eventOverrides,
    participants,
    registrations: [],
    results,
    fixtures,
    announcements,
    teamFlags: [],
    auditLog: []
  };
}

function getAdminBootstrap(db, user) {
  const meta = getScoringConfig(db);
  const allEventRows = db.prepare('SELECT * FROM events ORDER BY date ASC, id ASC').all();
  const isLeader = user.role === 'leader';
  const { customEvents, eventOverrides } = buildEventStateFromRows(allEventRows, !isLeader);

  let participantRows = db.prepare('SELECT * FROM participants ORDER BY display_name ASC').all();
  let regRows = db.prepare('SELECT * FROM registrations ORDER BY rowid ASC').all();
  let flagRows = db.prepare('SELECT * FROM team_flags ORDER BY rowid DESC').all();
  let resultRows = db.prepare('SELECT * FROM results ORDER BY rowid ASC').all();
  let auditRows = db.prepare('SELECT * FROM audit_logs ORDER BY rowid DESC LIMIT 250').all();

  if (isLeader) {
    participantRows = participantRows.filter(p => p.team_id === user.houseId);
    const allowedPartIds = new Set(participantRows.map(p => p.id));
    regRows = regRows.filter(r => allowedPartIds.has(r.participant_id));
    flagRows = flagRows.filter(f => f.house_id === user.houseId);
    resultRows = resultRows.filter(r => r.status === 'published');
    auditRows = [];
  } else if (user.role === 'judge') {
    auditRows = auditRows.filter(l => l.actor_id === user.id || l.actor_role_id === 'judge');
  }

  const participants = participantRows.map(r => mapParticipantRow(r, user.role === 'coordinator' || user.role === 'official' || user.role === 'leader'));
  const registrations = regRows.map(r => mapRegistrationRow(r, !isLeader));
  const results = resultRows.map(r => mapResultRow(r, !isLeader));
  const fixtures = db.prepare('SELECT * FROM fixtures ORDER BY event_id ASC, match_no ASC').all().map(mapFixtureRow);
  const announcements = (isLeader
    ? db.prepare("SELECT * FROM announcements WHERE status = 'published' ORDER BY rowid DESC").all()
    : db.prepare('SELECT * FROM announcements ORDER BY rowid DESC').all()
  ).map(r => mapAnnouncementRow(r, !isLeader));

  const auditLog = auditRows.map(l => ({
    id: l.id,
    at: l.at,
    actorId: l.actor_id,
    actorName: l.actor_name,
    actorRole: l.actor_role,
    actorRoleId: l.actor_role_id,
    action: l.action,
    tableName: l.table_name,
    recordId: l.record_id,
    summary: l.summary,
    oldData: l.old_data_json ? JSON.parse(l.old_data_json) : null,
    newData: l.new_data_json ? JSON.parse(l.new_data_json) : null,
    reason: l.reason,
    eventId: l.event_id,
    houseId: l.house_id
  }));

  return {
    lastUpdated: meta.lastUpdated,
    lastUpdatedByRole: meta.lastUpdatedByRole,
    lastUpdatedByName: meta.lastUpdatedByName,
    scoringScheme: meta.scoringScheme,
    customEvents,
    eventOverrides,
    participants,
    registrations,
    results,
    fixtures,
    announcements,
    teamFlags: flagRows.map(mapFlagRow),
    auditLog
  };
}

module.exports = {
  initDatabase,
  nowIstString,
  touchMeta,
  insertAuditLog,
  getPublicBootstrap,
  getAdminBootstrap,
  mapEventRow,
  mapResultRow,
  mapFixtureRow,
  mapAnnouncementRow,
  mapFlagRow
};

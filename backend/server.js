'use strict';

const os      = require('os');
const express = require('express');
const mysql   = require('mysql2/promise');
const client  = require('prom-client');

const app  = express();
app.disable('x-powered-by');
const PORT        = process.env.PORT || 5000;
const APP_VERSION = process.env.APP_VERSION || 'dev';
const STARTED_AT  = new Date();

// Competition tracks a team can choose
const TRACKS = ['AI & Machine Learning', 'Web Development', 'Mobile Apps', 'Cloud & DevOps', 'Open Innovation'];
const DEFAULT_TRACK = 'Open Innovation';

// ─── Middleware ───────────────────────────────────────────────────────────────
// No CORS: Nginx serves the pages and proxies /api from the same origin
app.use(express.json({ limit: '20kb' }));
// Live data: never let the browser reuse an old API answer (the dashboard showed stale counts)
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.urlencoded({ extended: true, limit: '20kb' }));

// ─── Prometheus metrics ───────────────────────────────────────────────────────
const register = new client.Registry();
register.setDefaultLabels({ app: 'hackathon-backend' });
client.collectDefaultMetrics({ register });   // CPU, memory, event loop, GC

const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration (response time) in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

let pool;

const dbUp = new client.Gauge({
  name: 'hackathon_db_up',
  help: '1 if the database answers, 0 otherwise (checked on every scrape)',
  registers: [register],
  async collect() {
    try {
      if (!pool) throw new Error('no pool');
      await pool.query('SELECT 1');
      this.set(1);
    } catch {
      this.set(0);
    }
  },
});

// Business events: team_registered, team_updated, team_deleted, score_submitted, ...
const actionsTotal = new client.Counter({
  name: 'hackathon_actions_total',
  help: 'Number of user actions handled by the API, by action',
  labelNames: ['action'],
  registers: [register],
});

// Gauge whose value is read from the database on every Prometheus scrape
function dbGauge(name, help, sql, labelNames = []) {
  return new client.Gauge({
    name, help, labelNames, registers: [register],
    async collect() {
      if (!pool) return;
      try {
        const [rows] = await pool.query(sql);
        if (labelNames.length === 0) {
          this.set(Number(rows[0].v) || 0);
          return;
        }
        this.reset();
        for (const r of rows) this.set({ [labelNames[0]]: r.label }, Number(r.v) || 0);
      } catch { /* DB down: keep the last value */ }
    },
  });
}

dbGauge('hackathon_teams_registered', 'Number of teams currently registered', 'SELECT COUNT(*) AS v FROM teams');
dbGauge('hackathon_teams_by_track', 'Registered teams per competition track',
  'SELECT track AS label, COUNT(*) AS v FROM teams GROUP BY track', ['track']);
dbGauge('hackathon_scores_submitted', 'Number of judge scores in the database', 'SELECT COUNT(*) AS v FROM scores');
dbGauge('hackathon_average_score', 'Average total judge score (out of 30)',
  'SELECT COALESCE(AVG(innovation + technical + presentation), 0) AS v FROM scores');
dbGauge('hackathon_schedule_items', 'Number of items on the event schedule', 'SELECT COUNT(*) AS v FROM schedule_items');

// Request logger + metrics
app.use((req, res, next) => {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    // Use the matched route (e.g. /api/teams/:id) so labels stay low-cardinality
    const route = req.route ? req.baseUrl + req.route.path : (req.path === '/metrics' ? '/metrics' : 'unmatched');
    const labels = { method: req.method, route, status: res.statusCode };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  if (req.path !== '/metrics' && req.path !== '/api/health') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  }
  next();
});

// ─── DB Config (from env) ─────────────────────────────────────────────────────
const DB_CONFIG = {
  host    : process.env.DB_HOST     || 'localhost',
  user    : process.env.DB_USER     || 'hackathon',
  password: process.env.DB_PASSWORD || 'hackathon_pass',
  database: process.env.DB_NAME     || 'hackathon',
  waitForConnections: true,
  connectionLimit   : 10,
  queueLimit        : 0,
  timezone          : 'Z',      // DATETIME values are UTC
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS teams (
     id            INT          AUTO_INCREMENT PRIMARY KEY,
     team_name     VARCHAR(100) NOT NULL,
     members       VARCHAR(500) NOT NULL,
     project_idea  TEXT         NOT NULL,
     track         VARCHAR(40)  NOT NULL DEFAULT '${DEFAULT_TRACK}',
     registered_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_team_name (team_name)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS scores (
     id           INT          AUTO_INCREMENT PRIMARY KEY,
     team_id      INT          NOT NULL,
     judge_name   VARCHAR(100) NOT NULL,
     innovation   TINYINT      NOT NULL,
     technical    TINYINT      NOT NULL,
     presentation TINYINT      NOT NULL,
     comment      VARCHAR(500) NOT NULL DEFAULT '',
     created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_team_judge (team_id, judge_name),
     CONSTRAINT fk_scores_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS schedule_items (
     id          INT          AUTO_INCREMENT PRIMARY KEY,
     title       VARCHAR(120) NOT NULL,
     starts_at   DATETIME     NOT NULL,
     location    VARCHAR(120) NOT NULL DEFAULT '',
     description VARCHAR(500) NOT NULL DEFAULT '',
     created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS announcements (
     id         INT          AUTO_INCREMENT PRIMARY KEY,
     message    VARCHAR(500) NOT NULL,
     priority   VARCHAR(20)  NOT NULL DEFAULT 'normal',
     created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const DEFAULT_SCHEDULE = [
  ['Opening ceremony', '2027-01-15 09:00:00', 'Main Hall', 'Welcome, rules and the problem statements for every track.'],
  ['Hacking begins', '2027-01-15 10:00:00', 'Labs 1-4', 'Teams start building. Mentors walk around the labs.'],
  ['Mentor sessions', '2027-01-15 14:00:00', 'Seminar Room', 'Book 15 minutes with a mentor for your track.'],
  ['Submission deadline', '2027-01-16 10:00:00', 'Online', 'Push your final code and upload a 3-minute demo video.'],
  ['Judging', '2027-01-16 11:00:00', 'Labs 1-4', 'Judges score innovation, technical depth and presentation.'],
  ['Awards', '2027-01-16 16:00:00', 'Main Hall', 'Results from the leaderboard and prizes for the top teams.'],
];

async function migrate() {
  for (const sql of SCHEMA) await pool.query(sql);

  // Databases created by older versions have no track column yet
  const [cols] = await pool.query(
    "SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'teams' AND COLUMN_NAME = 'track'"
  );
  if (Number(cols[0].c) === 0) {
    await pool.query(`ALTER TABLE teams ADD COLUMN track VARCHAR(40) NOT NULL DEFAULT '${DEFAULT_TRACK}'`);
  }

  const [count] = await pool.query('SELECT COUNT(*) AS c FROM schedule_items');
  if (Number(count[0].c) === 0) {
    await pool.query('INSERT INTO schedule_items (title, starts_at, location, description) VALUES ?', [DEFAULT_SCHEDULE]);
  }
}

// ─── DB Init with retry ───────────────────────────────────────────────────────
async function initDB(maxRetries = 30, delayMs = 3000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[DB] Connection attempt ${attempt}/${maxRetries} → ${DB_CONFIG.host}:3306/${DB_CONFIG.database}`);
      pool = mysql.createPool(DB_CONFIG);
      const conn = await pool.getConnection();
      conn.release();
      await migrate();
      console.log('[DB] Connected and schema ensured ✓');
      return;
    } catch (err) {
      console.error(`[DB] Attempt ${attempt} failed: ${err.message}`);
      if (pool) await pool.end().catch(() => {});
      pool = undefined;
      if (attempt === maxRetries) {
        console.error('[DB] Max retries reached. Exiting.');
        process.exit(1);
      }
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Validates required text fields; returns an error message or null
function checkText(body, fields) {
  for (const [field, max] of fields) {
    const value = body[field];
    if (typeof value !== 'string' || value.trim() === '') return `${field} is required`;
    if (value.trim().length > max) return `${field} must be ${max} characters or fewer`;
  }
  return null;
}

function parseId(value) {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validScore(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}

function normaliseTrack(track) {
  if (track === undefined || track === null || track === '') return DEFAULT_TRACK;
  return TRACKS.includes(track) ? track : null;
}

function countMembers(members) {
  return members.split(',').map(m => m.trim()).filter(Boolean).length;
}

// Wraps a route so database errors become a clean 500 response
function route(label, handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      console.error(`[${label}]`, err.message);
      res.status(500).json({ error: `Failed to ${label}` });
    }
  };
}

// MySQL returns AVG() as text; send numbers to the browser
function toTeam(row) {
  return { ...row, reviews: Number(row.reviews), avg_score: row.avg_score === null ? null : Number(row.avg_score) };
}

const TEAM_COLUMNS = `t.id, t.team_name, t.members, t.project_idea, t.track, t.registered_at,
  COUNT(s.id) AS reviews,
  ROUND(AVG(s.innovation + s.technical + s.presentation), 1) AS avg_score`;

// ─── Routes ──────────────────────────────────────────────────────────────────

// Prometheus scrape endpoint
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Health check (used by Docker, Kubernetes probes and the frontend badge)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.execute('SELECT 1');
    dbUp.set(1);
    res.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    dbUp.set(0);
    res.status(503).json({ status: 'error', db: 'disconnected', error: err.message });
  }
});

// Where and which version is running (shown on the DevOps page)
app.get('/api/info', (_req, res) => {
  let environment = 'Docker';
  if (process.env.KUBERNETES_SERVICE_HOST) environment = 'Kubernetes';
  else if (process.env.ECS_CONTAINER_METADATA_URI_V4 || process.env.ECS_CONTAINER_METADATA_URI) environment = 'AWS ECS';
  res.json({
    app: 'Hackathon Event Management System',
    version: APP_VERSION,
    environment,
    hostname: os.hostname(),
    node: process.version,
    started_at: STARTED_AT.toISOString(),
    uptime_seconds: Math.round(process.uptime()),
  });
});

app.get('/api/tracks', (_req, res) => res.json(TRACKS));

// Numbers for the dashboard
app.get('/api/stats', route('load stats', async (_req, res) => {
  const [[teams]] = await pool.query('SELECT COUNT(*) AS c FROM teams');
  const [memberRows] = await pool.query('SELECT members FROM teams');
  const [[scores]] = await pool.query(
    'SELECT COUNT(*) AS c, ROUND(AVG(innovation + technical + presentation), 1) AS avg FROM scores');
  const [[schedule]] = await pool.query('SELECT COUNT(*) AS c FROM schedule_items');
  const [[announcements]] = await pool.query('SELECT COUNT(*) AS c FROM announcements');
  const [byTrack] = await pool.query('SELECT track, COUNT(*) AS count FROM teams GROUP BY track');
  const counts = Object.fromEntries(byTrack.map(r => [r.track, Number(r.count)]));
  res.json({
    teams: Number(teams.c),
    members: memberRows.reduce((sum, r) => sum + countMembers(r.members), 0),
    scores: Number(scores.c),
    average_score: scores.avg === null ? null : Number(scores.avg),
    schedule_items: Number(schedule.c),
    announcements: Number(announcements.c),
    by_track: TRACKS.map(track => ({ track, count: counts[track] || 0 })),
  });
}));

// ── Teams ──

// List teams, optionally filtered: /api/teams?search=ai&track=Web%20Development
app.get('/api/teams', route('fetch teams', async (req, res) => {
  const where = [];
  const params = [];
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const like = `%${req.query.search.trim()}%`;
    where.push('(t.team_name LIKE ? OR t.members LIKE ? OR t.project_idea LIKE ?)');
    params.push(like, like, like);
  }
  if (typeof req.query.track === 'string' && TRACKS.includes(req.query.track)) {
    where.push('t.track = ?');
    params.push(req.query.track);
  }
  const [rows] = await pool.query(
    `SELECT ${TEAM_COLUMNS} FROM teams t LEFT JOIN scores s ON s.team_id = t.id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     GROUP BY t.id ORDER BY t.registered_at DESC, t.id DESC`, params);
  res.json(rows.map(toTeam));
}));

// One team with all its judge scores
app.get('/api/teams/:id', route('fetch team', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid team ID' });
  const [rows] = await pool.query(
    `SELECT ${TEAM_COLUMNS} FROM teams t LEFT JOIN scores s ON s.team_id = t.id WHERE t.id = ? GROUP BY t.id`, [id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Team not found' });
  const [scores] = await pool.query(
    'SELECT id, judge_name, innovation, technical, presentation, comment, created_at FROM scores WHERE team_id = ? ORDER BY created_at DESC', [id]);
  res.json({ ...toTeam(rows[0]), scores });
}));

function readTeam(body) {
  const error = checkText(body, [['team_name', 100], ['members', 500], ['project_idea', 1000]]);
  if (error) return { error };
  const track = normaliseTrack(body.track);
  if (!track) return { error: `track must be one of: ${TRACKS.join(', ')}` };
  return { team: [body.team_name.trim(), body.members.trim(), body.project_idea.trim(), track] };
}

// Register a team
app.post('/api/teams', route('register team', async (req, res) => {
  const { error, team } = readTeam(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const [result] = await pool.execute(
      'INSERT INTO teams (team_name, members, project_idea, track) VALUES (?, ?, ?, ?)', team);
    const [rows] = await pool.execute('SELECT * FROM teams WHERE id = ?', [result.insertId]);
    actionsTotal.inc({ action: 'team_registered' });
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: `Team name "${team[0]}" is already registered` });
    throw err;
  }
}));

// Edit a team
app.put('/api/teams/:id', route('update team', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid team ID' });
  const { error, team } = readTeam(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const [result] = await pool.execute(
      'UPDATE teams SET team_name = ?, members = ?, project_idea = ?, track = ? WHERE id = ?', [...team, id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Team not found' });
    const [rows] = await pool.execute('SELECT * FROM teams WHERE id = ?', [id]);
    actionsTotal.inc({ action: 'team_updated' });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: `Team name "${team[0]}" is already registered` });
    throw err;
  }
}));

// Delete a team (its scores are deleted with it)
app.delete('/api/teams/:id', route('delete team', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid team ID' });
  const [result] = await pool.execute('DELETE FROM teams WHERE id = ?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Team not found' });
  actionsTotal.inc({ action: 'team_deleted' });
  res.json({ message: 'Team deleted successfully', id });
}));

// ── Judging ──

app.get('/api/scores', route('fetch scores', async (req, res) => {
  const teamId = req.query.team_id ? parseId(req.query.team_id) : null;
  const [rows] = await pool.query(
    `SELECT s.id, s.team_id, t.team_name, s.judge_name, s.innovation, s.technical, s.presentation,
            (s.innovation + s.technical + s.presentation) AS total, s.comment, s.created_at
     FROM scores s JOIN teams t ON t.id = s.team_id
     ${teamId ? 'WHERE s.team_id = ?' : ''} ORDER BY s.created_at DESC, s.id DESC LIMIT 100`, teamId ? [teamId] : []);
  res.json(rows);
}));

// A judge scores a team from 1 to 10 on three criteria
app.post('/api/scores', route('submit score', async (req, res) => {
  const teamId = parseId(req.body.team_id);
  if (!teamId) return res.status(400).json({ error: 'team_id is required' });
  const error = checkText(req.body, [['judge_name', 100]]);
  if (error) return res.status(400).json({ error });
  const marks = ['innovation', 'technical', 'presentation'].map(k => validScore(req.body[k]));
  if (marks.includes(null)) return res.status(400).json({ error: 'innovation, technical and presentation must be whole numbers from 1 to 10' });
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 500) : '';
  const judge = req.body.judge_name.trim();
  try {
    const [result] = await pool.execute(
      'INSERT INTO scores (team_id, judge_name, innovation, technical, presentation, comment) VALUES (?, ?, ?, ?, ?, ?)',
      [teamId, judge, ...marks, comment]);
    actionsTotal.inc({ action: 'score_submitted' });
    res.status(201).json({ id: result.insertId, team_id: teamId, judge_name: judge,
      innovation: marks[0], technical: marks[1], presentation: marks[2], total: marks[0] + marks[1] + marks[2], comment });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: `${judge} has already scored this team` });
    if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(404).json({ error: 'Team not found' });
    throw err;
  }
}));

// Teams ranked by their average total score (out of 30)
app.get('/api/leaderboard', route('load leaderboard', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT t.id, t.team_name, t.track, t.members, COUNT(s.id) AS reviews,
            ROUND(AVG(s.innovation + s.technical + s.presentation), 1) AS avg_score,
            ROUND(AVG(s.innovation), 1) AS innovation, ROUND(AVG(s.technical), 1) AS technical,
            ROUND(AVG(s.presentation), 1) AS presentation
     FROM teams t JOIN scores s ON s.team_id = t.id
     GROUP BY t.id ORDER BY avg_score DESC, reviews DESC, t.team_name ASC`);
  res.json(rows.map((r, i) => ({ rank: i + 1, ...r,
    avg_score: Number(r.avg_score), innovation: Number(r.innovation),
    technical: Number(r.technical), presentation: Number(r.presentation) })));
}));

// ── Schedule ──

app.get('/api/schedule', route('fetch schedule', async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT id, title, DATE_FORMAT(starts_at, '%Y-%m-%dT%H:%i') AS starts_at, location, description
     FROM schedule_items ORDER BY schedule_items.starts_at ASC, id ASC`);
  res.json(rows);
}));

app.post('/api/schedule', route('add schedule item', async (req, res) => {
  const error = checkText(req.body, [['title', 120], ['starts_at', 30]]);
  if (error) return res.status(400).json({ error });
  // Event times are local wall-clock times, e.g. 2027-01-15T13:00
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/.exec(req.body.starts_at.trim());
  if (!match || Number.isNaN(Date.parse(`${match[1]}T${match[2]}:00Z`))) {
    return res.status(400).json({ error: 'starts_at must look like 2027-01-15T13:00' });
  }
  const startsAt = `${match[1]}T${match[2]}`;
  const location = typeof req.body.location === 'string' ? req.body.location.trim().slice(0, 120) : '';
  const description = typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
  const [result] = await pool.execute(
    'INSERT INTO schedule_items (title, starts_at, location, description) VALUES (?, ?, ?, ?)',
    [req.body.title.trim(), `${startsAt.replace('T', ' ')}:00`, location, description]);
  actionsTotal.inc({ action: 'schedule_added' });
  res.status(201).json({ id: result.insertId, title: req.body.title.trim(), starts_at: startsAt, location, description });
}));

app.delete('/api/schedule/:id', route('delete schedule item', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid schedule ID' });
  const [result] = await pool.execute('DELETE FROM schedule_items WHERE id = ?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Schedule item not found' });
  res.json({ message: 'Schedule item deleted', id });
}));

// ── Announcements ──

app.get('/api/announcements', route('fetch announcements', async (_req, res) => {
  const [rows] = await pool.query(
    'SELECT id, message, priority, created_at FROM announcements ORDER BY created_at DESC, id DESC LIMIT 50');
  res.json(rows);
}));

app.post('/api/announcements', route('post announcement', async (req, res) => {
  const error = checkText(req.body, [['message', 500]]);
  if (error) return res.status(400).json({ error });
  const priority = req.body.priority === 'important' ? 'important' : 'normal';
  const [result] = await pool.execute(
    'INSERT INTO announcements (message, priority) VALUES (?, ?)', [req.body.message.trim(), priority]);
  actionsTotal.inc({ action: 'announcement_posted' });
  res.status(201).json({ id: result.insertId, message: req.body.message.trim(), priority, created_at: new Date() });
}));

app.delete('/api/announcements/:id', route('delete announcement', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid announcement ID' });
  const [result] = await pool.execute('DELETE FROM announcements WHERE id = ?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ error: 'Announcement not found' });
  res.json({ message: 'Announcement deleted', id });
}));

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[Unhandled error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
initDB()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[API] Hackathon backend ${APP_VERSION} listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[API] Failed to start:', err);
    process.exit(1);
  });

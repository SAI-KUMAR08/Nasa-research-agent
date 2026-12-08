require('dotenv').config({ path: require('node:path').join(__dirname, '.env'), quiet: true });
const { Pool } = require('pg');
const { randomUUID } = require('node:crypto');

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in backend/.env.');
const address = new URL(process.env.DATABASE_URL);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: local ? undefined : { rejectUnauthorized: true, ca: require('node:fs').readFileSync(require('node:path').join(__dirname, 'supabase-ca.crt')) },
  connectionTimeoutMillis: 8000,
  max: 5
});
pool.on('error', error => console.error('Idle database connection failed:', error.code));

async function initialize() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('CREATE SCHEMA IF NOT EXISTS reach_agent');
    await client.query(`
      CREATE TABLE IF NOT EXISTS reach_agent.research_sessions (
        id uuid PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        kind text NOT NULL,
        question text NOT NULL,
        result jsonb NOT NULL
      )
    `);
    await client.query('CREATE TABLE IF NOT EXISTS reach_agent.accounts(id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL)');
    await client.query('ALTER TABLE reach_agent.research_sessions ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES reach_agent.accounts(id), ADD COLUMN IF NOT EXISTS saved boolean NOT NULL DEFAULT false');
    await client.query('CREATE INDEX IF NOT EXISTS sessions_owner_created ON reach_agent.research_sessions(owner_id,created_at DESC)');
    await client.query("ALTER TABLE reach_agent.accounts ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS photo text NOT NULL DEFAULT ''");
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function saveSession(kind, question, result, owner) {
  const id = randomUUID();
  await pool.query(
    'INSERT INTO reach_agent.research_sessions (id, kind, question, result, owner_id) VALUES ($1,$2,$3,$4::jsonb,$5)',
    [id, kind, question, JSON.stringify(result), owner]
  );
  return { ...result, sessionId: id };
}

async function getSession(id,owner) {
  const { rows } = await pool.query(
    'SELECT id, kind, question, created_at, result FROM reach_agent.research_sessions WHERE id = $1 AND owner_id = $2',
    [id,owner]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return { ...row.result, sessionId: row.id, question: row.question, kind: row.kind, createdAt: row.created_at };
}

if (require.main === module) {
  initialize().then(() => console.log('Connected and initialized research session storage.'))
    .catch(error => { console.error('Database initialization failed:', error.code || error.name); process.exitCode = 1; })
    .finally(() => pool.end());
}
async function appendFollowUp(id, previousCount, turn, owner) {
  const saved = await pool.query(`
    UPDATE reach_agent.research_sessions
    SET result = jsonb_set(result, '{followUps}', coalesce(result->'followUps','[]'::jsonb) || jsonb_build_array($2::jsonb))
    WHERE id = $1 AND owner_id=$4 AND jsonb_array_length(coalesce(result->'followUps','[]'::jsonb)) = $3
  `, [id, JSON.stringify(turn), previousCount,owner]);
  return saved.rowCount === 1;
}
module.exports = { pool, saveSession, getSession, appendFollowUp };



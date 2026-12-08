const {pool} = require('./database');
const {workflow} = require('./workflow');

const questions = [
  'How does spaceflight affect astronaut bone density?',
  'How does microgravity affect plant root growth?'
];

async function seed() {
  const accounts = await pool.query('SELECT count(*)::int AS total FROM reach_agent.accounts');
  if (!accounts.rows[0].total) throw new Error('Create an account before running the sample seed.');
  const examples = [];
  for (const question of questions) {
    const result = await workflow.invoke({question, limit: 3});
    if (!result.report?.summary?.citations?.length) throw new Error('No cited evidence for ' + question);
    examples.push({question, result});
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let inserted = 0;
    for (const {question,result} of examples) {
      const rows = await client.query(
        `INSERT INTO reach_agent.research_sessions (id,kind,question,result,owner_id)
         SELECT md5('astra-sample-v1:' || id::text || $1)::uuid,'sample','Sample · ' || $1,$2::jsonb,id
         FROM reach_agent.accounts ON CONFLICT (id) DO NOTHING`,
        [question,JSON.stringify(result)]
      );
      inserted += rows.rowCount;
    }
    await client.query('COMMIT');
    console.log('Sample topics:', examples.length, 'Accounts:', accounts.rows[0].total, 'Sessions added:', inserted);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

seed().catch(error => {console.error(error.publicMessage || error.message);process.exitCode=1;})
  .finally(()=>pool.end());


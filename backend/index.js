const { pool, saveSession, getSession, appendFollowUp } = require('./database');
const express = require('express');
const { z } = require('zod');

const app = express();
app.use('/api/auth/profile',express.json({limit:'80kb'}));
app.use(express.json({limit:'16kb'}));
// Seeded sessions use hash-derived PostgreSQL UUIDs without RFC version bits.
const sessionIdSchema = z.guid();
const input = z.object({
  question: z.string().trim().min(1).max(500),
  limit: z.number().int().min(1).max(10).default(5)
});

const { terms } = require('./sources');
const { workflow, sessionContext, modelConfig } = require('./workflow');
function writeEvent(res, name, data) {
  if (!res.destroyed && !res.writableEnded) {
    res.write('event: ' + name + '\ndata: ' + JSON.stringify(data) + '\n\n');
  }
}
async function runAgent(req, res, input) {
  if (!req.get('accept')?.split(',').some(type => type.trim().split(';')[0] === 'text/event-stream')) {
    return workflow.invoke(input);
  }
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  writeEvent(res, 'progress', { stage: 'routing', question: input.question });
  return workflow.invoke(input, { configurable: { onProgress: step => writeEvent(res, 'progress', step) } });
}
function finishAgent(res, status, data) {
  if (!res.headersSent) return res.status(status).json(data);
  writeEvent(res, data.error ? 'error' : 'result', { statusCode: status, ...data });
  res.end();
}
app.get('/health', (req, res) => {
  const config = modelConfig();
  res.set('Cache-Control', 'no-store').json({
    status: 'ok',
    revision: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) || null,
    configuredProvider: config.apiKey ? config.provider : null
  });
});
const {router:authRouter,authorize}=require('./auth');
app.use('/api/auth',authRouter);
app.use('/api/research',authorize);
const demoSessions = require('./demo-sessions.json');
app.post('/api/research/demo-sessions', async (req, res) => {
  const saved = await pool.query(
    `INSERT INTO reach_agent.research_sessions (id, owner_id, kind, question, result, saved)
     SELECT md5('astra-demo-v1:' || $1::text || sample.question)::uuid, $1::uuid,
            'sample', sample.question, sample.result, sample.saved
     FROM jsonb_to_recordset($2::jsonb) AS sample(question text, result jsonb, saved boolean)
     WHERE NOT EXISTS (SELECT 1 FROM reach_agent.research_sessions existing
                       WHERE existing.owner_id=$1::uuid AND existing.kind='sample' AND existing.question=sample.question)
     ON CONFLICT (id) DO NOTHING`,
    [req.account.sub, JSON.stringify(demoSessions)]
  );
  res.status(saved.rowCount ? 201 : 200).json({added: saved.rowCount});
});
app.get('/api/research/sessions',async(req,res)=>{
  const {rows}=await pool.query(`SELECT id,question AS title,created_at,saved,result FROM reach_agent.research_sessions WHERE owner_id=$1 ORDER BY coalesce((result #>> '{followUps,-1,createdAt}')::timestamptz,created_at) DESC`,[req.account.sub]);
  res.json(rows.map(({result,...row})=>{
    const sources=new Map();
    for(const turn of [result,...(result.followUps||[])].reverse()) for(const s of turn.sources||[])sources.set(s.id,s);
    return {...row,sources:[...sources.values()]};
  }));
});
app.delete('/api/research/sessions/:id', async (req, res) => {
  if (!sessionIdSchema.safeParse(req.params.id).success) return res.status(400).json({error:'Invalid session ID.'});
  const deleted = await pool.query('DELETE FROM reach_agent.research_sessions WHERE id=$1 AND owner_id=$2', [req.params.id, req.account.sub]);
  if (!deleted.rowCount) return res.status(404).json({error:'Session not found.'});
  res.sendStatus(204);
});
app.patch('/api/research/sessions/:id/saved',async(req,res)=>{
  if(!sessionIdSchema.safeParse(req.params.id).success || typeof req.body?.saved!=='boolean')return res.status(400).json({error:'Invalid bookmark.'});
  const updated=await pool.query('UPDATE reach_agent.research_sessions SET saved=$1 WHERE id=$2 AND owner_id=$3',[req.body.saved,req.params.id,req.account.sub]);
  if(!updated.rowCount)return res.status(404).json({error:'Session not found.'});
  res.json({saved:req.body.saved});
});
app.post(['/api/research','/api/research/agent'], async (req, res) => {
  const parsed = input.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Supply a nonempty message and a limit between 1 and 10.' });
  }
  const result = await runAgent(req, res, parsed.data);
  const session = await saveSession('agent', parsed.data.question, result,req.account.sub);
  finishAgent(res, result.status === 'unavailable' ? 503 : 200, session);
});
app.post('/api/research/sessions/:id/follow-ups', async (req, res) => {
  const { id } = req.params;
  if (!sessionIdSchema.safeParse(id).success) return res.status(400).json({ error: 'Invalid session ID.' });
  const parsed = input.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Supply a nonempty message and a limit between 1 and 10.' });
  const session = await getSession(id,req.account.sub);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  const previousCount = session.followUps?.length || 0;
  const context = sessionContext(session, parsed.data.question, parsed.data.limit);
  const result = await runAgent(req, res, { ...parsed.data, context });
  delete result.context;
  const turn = { ...result, turnNumber: previousCount + 1, createdAt: new Date().toISOString() };
  if (!await appendFollowUp(id, previousCount, turn,req.account.sub)) {
    return finishAgent(res, 409, { error: 'Session history changed during research. Resend to use the latest turn.' });
  }
  finishAgent(res, turn.status === 'unavailable' ? 503 : 201, { sessionId: id, ...turn });
});app.get('/api/research/sessions/:id', async (req, res) => {
  if (!sessionIdSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid session ID.' });
  const session = await getSession(req.params.id,req.account.sub);
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  res.json(session);
});
const {compareSessions} = require('./comparison');
app.post('/api/research/compare', async (req,res) => {
  const parsed=z.tuple([sessionIdSchema,sessionIdSchema]).safeParse(req.body?.sessionIds);
  if(!parsed.success || parsed.data[0].toLowerCase()===parsed.data[1].toLowerCase()) return res.status(400).json({error:'Choose two different session IDs.'});
  const sessions=await Promise.all(parsed.data.map(id=>getSession(id,req.account.sub)));
  if(sessions.some(s=>!s))return res.status(404).json({error:'A selected session could not be found.'});
  res.json(await compareSessions(...sessions));
});
const path = require('node:path');
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
app.use(express.static(frontendDist));
app.get('/{*route}', (req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/') || path.extname(req.path) || !req.accepts('html')) return next();
  res.sendFile(path.join(frontendDist, 'index.html'), error => {
    if (error) next(error.status === 404 ? undefined : error);
  });
});
app.use((err, req, res, next) => {
  console.error('Request failed:', req.method, req.path, err.code || err.name);
  finishAgent(res, err.status || 500, { error: err.publicMessage || (err.status === 400 ? 'Invalid JSON.' : err.status===413 ? 'Request is too large.' : 'Could not complete the request. Check the backend connection and retry.') });
});
app.listen(process.env.PORT || 3000, () => console.log('Research API listening on port', process.env.PORT || 3000));






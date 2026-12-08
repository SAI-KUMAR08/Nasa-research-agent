const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
(async () => {
  const child = spawn(process.execPath, ['index.js'], { env: { ...process.env, PORT: '41371' }, stdio: ['ignore','pipe','inherit'] });
  try {
    await Promise.race([once(child.stdout,'data'), once(child,'exit').then(() => { throw Error('Server exited'); })]);
    const base = 'http://127.0.0.1:41371';
    assert.equal((await fetch(base + '/health')).status, 200);
    const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:process.env.SMOKE_EMAIL,password:process.env.SMOKE_PASSWORD})});
    assert.equal(login.status,200,'Configure SMOKE_EMAIL and SMOKE_PASSWORD with a test account.');
    const cookie=login.headers.getSetCookie()[0].split(';')[0];
    async function post(question) {
      return fetch(base + '/api/research', { method: 'POST', headers: { cookie, 'Content-Type':'application/json' }, body: JSON.stringify({ question, limit: 3 }) });
    }
    assert.equal((await post('')).status, 400);
    const data = await (await post('spaceflight bone resistance exercise')).json();
    console.log('First report:',data.status);
    assert.ok(data.report && data.sources.length);
    const agent = await fetch(base + '/api/research/agent', {method: 'POST', headers: {cookie,'content-type':'application/json'}, body: JSON.stringify({question:'How does resistance exercise affect bone density during spaceflight and after landing?',limit:2})});
    const run = await agent.json();
    assert.equal(agent.status, 200);
    assert.ok(run.plan.length >= 1);
    for (const [i] of run.plan.entries()) {
      assert.deepEqual(run.steps.filter(s => s.subQuestion === i+1).map(s => s.tool).sort(), ['NASA NTRS','PubMed']);
    }
    assert.ok(run.sources.some(s => s.kind === 'NASA NTRS' && s.evidence && s.url === 'https://ntrs.nasa.gov/citations/' + s.id.slice(5)));
    assert.ok(run.sources.some(s => s.kind === 'PubMed' && s.evidence));
    for (const claim of [run.report.summary,...run.report.findings,...run.report.conflicts]) {
      assert.ok(claim.citations.length && claim.citations.every(id => run.sources.some(source => source.id === id)));
    }
    assert.ok(run.sessionId && data.sessionId);
    const exited = once(child, 'exit');
    child.kill();
    await exited;
    const restarted = spawn(process.execPath, ['index.js'], { env: { ...process.env, PORT: '41371' }, stdio: ['ignore','pipe','inherit'] });
    try {
      await Promise.race([once(restarted.stdout,'data'), once(restarted,'exit').then(() => { throw Error('Restart failed'); })]);
      for (const original of [data, run]) {
        const response = await fetch(base + '/api/research/sessions/' + original.sessionId,{headers:{cookie}});
        assert.equal(response.status, 200);
        const saved = await response.json();
        for (const [key, value] of Object.entries(original)) assert.deepEqual(saved[key], value);
        console.log('Retrieved saved', saved.kind, 'session after restart:', saved.sessionId);
      }
    } finally { restarted.kill(); }
  } finally { child.kill(); }
})().catch(err => { console.error(err.message); process.exitCode = 1; });




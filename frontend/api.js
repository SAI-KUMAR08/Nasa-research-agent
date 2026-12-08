export async function loadSession(id) {
  const response = await fetch('/api/research/sessions/' + encodeURIComponent(id));
  if (!response.ok) throw Error(response.status === 404 ? 'Session not found.' : 'Could not open this session. Check the backend connection.');
  return response.json();
}

export async function research(question, limit, sessionId, onStep) {
  const path = sessionId ? '/api/research/sessions/' + encodeURIComponent(sessionId) + '/follow-ups' : '/api/research/agent';
  const response = await fetch(path, {method:'POST',headers:{'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify({question,limit})});
  if(response.status===401){window.dispatchEvent(new Event('astra-expired'));throw Error('Sign in to chat.')}
  if (response.headers.get('content-type')?.includes('application/json')) {
    const data = await response.json();
    if (data.sessionId) return data;
    throw Error(data.error || 'The server could not complete the research.');
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw Error('Research could not start. Check that the Reach_Agent backend is running on port 3000.');
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      buffer += value;
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0,boundary);
        buffer = buffer.slice(boundary + 2);
        const line = block.split('\n').find(s => s.startsWith('data: '));
        if (!line) continue;
        const event = JSON.parse(line.slice(6));
        if (block.startsWith('event: error')) throw Error(event.error || 'Research failed.');
        if (block.startsWith('event: result')) return event;
        onStep(event);
      }
    }
    throw Error('Connection closed before the report arrived.');
  } finally { reader.releaseLock(); }
}


import React,{useState} from 'react';
import {NavLink} from 'react-router-dom';
export default function CompareSessions({history}) {
  const [ids,select]=useState(['','']),[result,show]=useState(null),[busy,wait]=useState(false),[error,fail]=useState('');
  async function compare(){
    wait(true);fail('');show(null);
    try {
      const res=await fetch('/api/research/compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionIds:ids})});
      const data=await res.json();
      if(!res.ok)throw Error(data.error || 'Comparison failed.');
      show(data);
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  function citation(ref) {
    const [num,...parts]=ref.split(':');
    const source=result.sessions[Number(num)-1]?.sources.find(s=>s.id===parts.join(':'));
    return source&&<a key={ref} className="cite" href={source.url} target="_blank" rel="noreferrer">{ref}</a>;
  }
  return <section className="panel"><h1>Compare sessions</h1><div className="compare">{ids.map((id,i)=><label key={i}>Session {i+1}<select disabled={busy} value={id} onChange={e=>{select(ids.map((old,j)=>j===i?e.target.value:old));show(null);fail('')}}><option value="">Choose a session</option>{history.map(h=><option key={h.id} disabled={ids[1-i]===h.id} value={h.id}>{h.title} · {h.id.slice(0,8)}</option>)}</select></label>)}</div>
  {history.length<2&&<p>Start two research chats in <NavLink to="/">Explore</NavLink> to compare them.</p>}
  <button disabled={busy||!ids[0]||!ids[1]||ids[0]===ids[1]} onClick={compare}>{busy?'Comparing…':'Compare'}</button>{error&&<p role="alert">{error}</p>}
  {result&&<><article className="card"><h2>{result.mode==='ai'?'AI comparison':'Evidence comparison'}</h2>{result.notice&&<p>{result.notice}</p>}
  <p>{result.shared.length} shared source{result.shared.length===1?'':'s'} across these sessions.</p>{result.shared.map(s=><a className="cite" key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.id}</a>)}
  {result.analysis&&['similarities','differences','limitations'].map(k=><section key={k}><h3>{k[0].toUpperCase()+k.slice(1)}</h3>{result.analysis[k].map((c,i)=><p key={i}>{typeof c==='string'?c:<>{c.text} {c.refs.map(citation)}</>}</p>)}</section>)}</article>
  <div className="compare">{result.sessions.map((s,i)=><article key={s.id} className="card"><small>Session {i+1} · {s.turns} turns · {s.sources.length} sources</small><h3>{s.question}</h3>{s.findings.slice(0,4).map((f,j)=><p key={j}>{f.text} {f.citations.map(id=>citation((i+1)+':'+id))}</p>)}<details><summary>All sources</summary>{s.sources.map(x=><p key={x.id}><a href={x.url} target="_blank" rel="noreferrer">{x.title}</a></p>)}</details></article>)}</div></>}</section>;
}

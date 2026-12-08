import React,{useState} from 'react';
export default function MemoryGraph({sessions,open,refresh}){
 const [chosen,choose]=useState(''),[zoom,scale]=useState(1);
 const [notice,setNotice]=useState('');
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 async function loadDemo() {
   setLoading(true);
   setError('');
   try {
     const response = await fetch('/api/research/demo-sessions', {method:'POST'});
     if(response.status===401){window.dispatchEvent(new Event('astra-expired'));return;}
     if(!response.ok)throw Error('Could not load the demo chats. Please retry.');
     const {added}=await response.json();
     await refresh();
     setNotice(added ? added+' demo chats added.' : 'Your demo research is up to date.');
   } catch(e){setError(e.message)} finally{setLoading(false)}
 }
 const positions=sessions.map((s,i)=>{const angle=i*2.39996;const radius=39*Math.sqrt(i/Math.max(1,sessions.length-1));return {...s,x:50+Math.cos(angle)*radius,y:50+Math.sin(angle)*radius}});
 const active=positions.find(n=>n.id===chosen)||positions[0];
 const labels=n=>new Set(n.sources.map(s=>s.url));
 const edges=[];for(const [i,n] of positions.entries()){const urls=labels(n);for(const m of positions.slice(0,i)){if(m.sources.some(s=>urls.has(s.url)))edges.push([n,m])}}
 return <section className="panel memory"><h1>Memory graph</h1><button disabled={loading} onClick={loadDemo}>{loading?'Loading demo research�':'Load demo research'}</button>{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}{!active?<div className="card"><p>Start a research chat, or load example chats to explore how shared publications connect them.</p></div>:<><div className="graph-tools"><button onClick={()=>scale(Math.max(.6,zoom-.2))} aria-label="Zoom out">−</button><button onClick={()=>scale(Math.min(2,zoom+.2))} aria-label="Zoom in">+</button><button onClick={()=>scale(1)}>Reset view</button></div><div className="memory-layout"><div className="map-scroll"><div className="node-map" style={{width:zoom*100+'%',height:zoom*440}}><svg viewBox="0 0 100 100" preserveAspectRatio="none">{edges.map(([a,b])=><line key={a.id+b.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>)}</svg>{positions.map(n=><button key={n.id} aria-label={n.title} aria-pressed={n.id===active.id} className="memory-node" onClick={()=>choose(n.id)} style={{left:n.x+'%',top:n.y+'%'}}><i/><span>{n.title}</span></button>)}</div></div><article className="card"><small>Selected session</small><h2>{active.title}</h2><p>{active.sources.length} sources · {edges.filter(pair=>pair.includes(active)).length} linked sessions</p><button onClick={()=>open(active.id)}>Open chat</button></article></div><p>Each dot is one session. Lines connect sessions that cite the same source.</p></>}</section>;
}

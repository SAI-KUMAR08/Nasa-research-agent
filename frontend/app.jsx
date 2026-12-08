import React,{useState,useEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,NavLink,useLocation,useNavigate,Routes,Route} from 'react-router-dom';
import {Search,Trash2,Share2,Copy,Bookmark,Settings,ArrowRight,Menu,X,Orbit,ExternalLink,Check,LoaderCircle} from 'lucide-react';
import {loadSession,research} from './api';
import './style.css';
import {AccountGate} from './AccountGate';
import MemoryGraph from './MemoryGraph';
import {ProfileMenu,EditProfile,Avatar} from './Profile';
import OrbitSky from './OrbitSky';
import CompareSessions from './CompareSessions';

const pages=[['/','Explore',Search],['/graph','Knowledge graph',Share2],['/compare','Compare sessions',Copy],['/library','Saved library',Bookmark]];
function Trace({steps}) {
  return <ol className="trace">{steps.map((s,i)=><li key={i}><b>{s.tool || s.stage}</b> {s.query || s.question || s.mode || ''} {s.count!=null&&<small>{s.count} sources · {s.status || 'reused'}</small>}{s.warning&&<p>{s.warning}</p>}{s.plan?.map(p=><div key={p.question}>{p.question}</div>)}</li>)}</ol>;
}
function UserMessage({user, children}) {
  return <div className="message-row outgoing"><div className="user-message">{children}</div><Avatar user={user}/></div>;
}
function AstraMessage({children}) {
  return <div className="message-row incoming"><span className="astra-avatar" aria-label="Astra"><Orbit size={20}/></span>{children}</div>;
}
function Report({turn}) {
  const ref=(claim)=><React.Fragment>{claim.text} {claim.citations?.map(id=>{const s=turn.sources?.find(x=>x.id===id);return s&&<a className="cite" href={s.url} key={id} target="_blank" rel="noreferrer">{id}</a>})}</React.Fragment>;
  if(turn.reply)return <article className="card"><small>Astra</small><p>{turn.reply}</p>{turn.sources?.map(s=><a className="cite" key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.title}</a>)}</article>;
  const report=turn.report;
  return <article className="card"><small>{turn.turnNumber?'Follow-up '+turn.turnNumber:'Research report'} · {turn.status}</small>
  {turn.steps?.some(s=>s.warning)&&<p role="status">{turn.steps.find(s=>s.warning).warning} {turn.steps.some(s=>s.mode==='source excerpts')?'Showing cited source excerpts.':''}</p>}{report&&<><p>{ref(report.summary)}</p>{report.findings.length>0&&<h3>{turn.steps?.some(s=>s.mode==='source excerpts')?'More source excerpts':'Key findings'}</h3>}{report.findings.map((f,i)=><p key={i}>{ref(f)}</p>)}{report.conflicts?.length>0&&<><h3>Conflicting evidence</h3>{report.conflicts.map((f,i)=><p key={i}>{ref(f)}</p>)}</>}<h3>Open questions</h3>{report.openQuestions.map(q=><p key={q}>{q}</p>)}</>}
  <details><summary>Research plan and steps</summary>{turn.plan?.map(p=><p key={p.question}>{p.question}</p>)}<Trace steps={turn.steps||[]}/></details></article>;
}
function App({user,logout,onSave}){
 const [session,setSession]=useState(null),[question,Q]=useState(''),[follow,F]=useState(''),[busy,B]=useState(false),[steps,S]=useState([]),[error,E]=useState(''),[mobile,M]=useState(false);
 const [pending,setPending]=useState('');
 const [history,H]=useState([]);
 const generation=useRef(0);
 async function refresh(){const r=await fetch('/api/research/sessions');if(r.status===401){window.dispatchEvent(new Event('astra-expired'));return}if(!r.ok)throw Error('Could not load sessions.');H(await r.json())}
 useEffect(()=>{refresh().catch(e=>E(e.message))},[]);
 function reset(){generation.current++;lock.current=false;setSession(null);setPending('');B(false);S([]);F('');Q('');E('');M(false);navigate('/');window.scrollTo(0,0)}
 async function deleteChat(chat) {
   if (lock.current || !window.confirm('Permanently delete "' + chat.title + '" and all its messages?')) return;
   lock.current=true;
   B(true);
   try {
     const response=await fetch('/api/research/sessions/'+chat.id,{method:'DELETE'});
     if(response.status===401){window.dispatchEvent(new Event('astra-expired'));return;}
     if(!response.ok && response.status!==404) throw Error('Could not delete chat. Please try again.');
     H(items=>items.filter(item=>item.id!==chat.id));
     if(session?.sessionId===chat.id) reset();
   } catch(e){E(e.message)} finally {lock.current=false;B(false)}
 }
 async function bookmark(id,value){try{const r=await fetch('/api/research/sessions/'+id+'/saved',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({saved:value})});if(!r.ok)throw Error('Could not update saved library.');await refresh()}catch(e){E(e.message)}}
 const navigate=useNavigate(),location=useLocation(),lock=useRef(false),output=useRef(null);
 useEffect(()=>{M(false)},[location.pathname]);
 const turns=session?[session,...(session.followUps||[])]:[];
 async function open(id){const ticket=generation.current;if(lock.current)return;lock.current=true;B(true);E('');try{const t=await loadSession(id.trim());if(ticket!==generation.current)return;setSession(t);M(false);F('');S([]);navigate('/');setTimeout(()=>output.current?.scrollIntoView(),80)}catch(e){if(ticket===generation.current)E(e.message)}finally{if(ticket===generation.current){lock.current=false;B(false)}}}
 async function run(e,isFollow=false){const ticket=generation.current;e.preventDefault();const q=(isFollow?follow:question).trim();if(q.length<1||lock.current)return;lock.current=true;B(true);S([]);E('');setPending(q);setTimeout(()=>output.current?.scrollIntoView({behavior:'smooth'}),50);
 try{const t=await research(q,5,isFollow?session.sessionId:null,step=>{if(ticket===generation.current)S(prev=>[...prev,step])});await refresh();if(ticket!==generation.current)return;S(prev=>prev.length?prev:(t.steps||[]));
 if(isFollow){setSession(prev=>({...prev,followUps:[...(prev.followUps||[]),t]}));F('')}else{setSession(t);Q('')}if(t.status==='partial'||t.status==='unavailable')E('Search unavailable: '+[...new Set(t.steps.filter(s=>s.status==='unavailable').map(s=>s.tool))].join(', ')+'. See the trace for affected queries.');}
 catch(e){if(ticket===generation.current)E(e.message)}finally{if(ticket===generation.current){setPending('');lock.current=false;B(false)}}}
 useEffect(()=>{if (!busy && session && location.pathname==='/') output.current?.scrollIntoView({block:'end'});},[session,busy,location.pathname]);
 return <><button className="hamb" aria-label="Toggle navigation" onClick={()=>M(!mobile)}>{mobile?<X/>:<Menu/>}</button>
 <aside className={mobile?'opened':''}><NavLink to="/" className="brand" onClick={reset}><Orbit size={54} strokeWidth={1}/><strong>ASTRA</strong><span>SPACE BIOLOGY</span></NavLink><nav>{pages.map(([url,label,Icon])=><NavLink key={url} to={url} end onClick={()=>M(false)}><Icon size={24} strokeWidth={1.4}/>{label}</NavLink>)}</nav><section className="recent-chats" aria-label="Recent chats"><h2>Recents</h2><div>{history.map(h=><div className="recent-row" key={h.id}><button type="button" disabled={busy} aria-current={location.pathname==='/'&&session?.sessionId===h.id?'page':undefined} title={h.title} onClick={()=>open(h.id)}>{h.title}</button><button className="delete-chat" type="button" disabled={busy} onClick={()=>deleteChat(h)} aria-label={"Delete chat: "+h.title} title="Delete chat"><Trash2 size={15}/></button></div>)}{!history.length&&<small>No recent chats yet.</small>}</div></section><ProfileMenu user={user} logout={logout} closeSidebar={()=>M(false)}/></aside>
 <main><div className="global-sky"><OrbitSky/></div>{error&&<div role="alert" className="alert">{error} <button aria-label="Dismiss message" onClick={()=>E('')}><X size={16}/></button></div>}
 <Routes><Route path="/" element={<>{!session&&!pending&&<section className="hero"><div className="intro"><span className="eyebrow">SPACE BIOLOGY KNOWLEDGE ENGINE</span><h1>Explore life.<br/>Beyond Earth.</h1><p>Find NASA biology research, understand experiments, and connect discoveries.</p>
 <form className="search" onSubmit={run}><Search/><input aria-label="Research question" required minLength={1} maxLength={500} value={question} onChange={e=>Q(e.target.value)} placeholder="Ask a question about life in space…"/><button disabled={busy}>{busy?<LoaderCircle className="spin"/>:<>Explore <ArrowRight/></>}</button></form></div></section>}
 {(session||pending)&&<section className="chat panel"><header className="chat-head"><span>ASTRA / Research chat</span><div>{session&&<button onClick={()=>bookmark(session.sessionId,!history.find(h=>h.id===session.sessionId)?.saved)}>{history.find(h=>h.id===session.sessionId)?.saved?'Unsave session':'Save session'}</button>} <button onClick={reset}>New chat</button></div></header>
 {turns.map((t,i)=><div key={i}><UserMessage user={user}>{t.question}</UserMessage><AstraMessage><Report turn={t}/></AstraMessage></div>)}
 {pending&&<><UserMessage user={user}>{pending}</UserMessage><AstraMessage><article className="card" role="status"><small>Astra is working…</small><Trace steps={steps}/></article></AstraMessage></>}
 <div ref={output}/>{session&&<form className="composer" onSubmit={e=>run(e,true)}><input aria-label="Follow-up question" required minLength={1} maxLength={500} disabled={busy} value={follow} onChange={e=>F(e.target.value)} placeholder="Ask a follow-up…"/><button disabled={busy}>Send</button></form>}</section>}</>}/>
 <Route path="/graph" element={<MemoryGraph sessions={history} open={open} refresh={refresh}/>}/>
 <Route path="/compare" element={<CompareSessions history={history}/>}/> <Route path="/library" element={<section className="panel"><h1>Saved library</h1><h2>Saved sessions</h2>{history.filter(h=>h.saved).map(h=><button className="session" disabled={busy} key={h.id} onClick={()=>open(h.id)}>{h.title}<ArrowRight size={17}/></button>)}{!history.some(h=>h.saved)&&<p>No saved sessions yet.</p>}</section>}/>
 <Route path="/settings" element={<EditProfile user={user} onSave={onSave}/>}/>
 <Route path="*" element={<section className="panel"><h1>Page not found</h1><NavLink to="/">Back to Explore</NavLink></section>}/></Routes></main></>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AccountGate>{(user,logout,onSave)=><App key={user.id} user={user} logout={logout} onSave={onSave}/>}</AccountGate></BrowserRouter>);



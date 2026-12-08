import React,{useState,useEffect} from 'react';
export function AccountGate({children}) {
 const [user,setUser]=useState(undefined),[register,mode]=useState(false),[message,error]=useState(''),[busy,wait]=useState(false);
 useEffect(()=>{fetch('/api/auth/me').then(r=>r.ok?r.json():null).then(setUser).catch(()=>setUser(null));},[]);
 useEffect(()=>{const expired=()=>setUser(null);window.addEventListener('astra-expired',expired);return()=>window.removeEventListener('astra-expired',expired)},[]);
 async function submit(e){e.preventDefault();const form=new FormData(e.currentTarget);wait(true);error('');try{const r=await fetch('/api/auth/'+(register?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});const d=await r.json();if(!r.ok)throw Error(d.error);setUser(d)}catch(e){error(e.message)}finally{wait(false)}}
 async function logout(){const r=await fetch('/api/auth/logout',{method:'POST'});if(r.ok){setUser(null);mode(false);error('')}}
 if(user===undefined)return <main>Loading Astra…</main>;
 if(user)return children(user,logout,setUser);
 return <div className="auth-page"><form className="auth-card" onSubmit={submit}><span className="eyebrow">ASTRA SPACE BIOLOGY</span><h1>{register?'Create an account':'Welcome back'}</h1><label>Email<input name="email" type="email" required autoComplete="email"/></label><label>Password<input name="password" type="password" required minLength={8} autoComplete={register?'new-password':'current-password'}/></label>{message&&<p role="alert">{message}</p>}<button disabled={busy}>{register?'Create account':'Sign in'}</button><button type="button" onClick={()=>{mode(!register);error('')}}>{register?'Already registered? Sign in':'Create an account'}</button></form></div>;
}

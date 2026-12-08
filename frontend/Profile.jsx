import React,{useRef,useState,useEffect} from 'react';
import {useNavigate} from 'react-router-dom';
import {UserRound} from 'lucide-react';

export function Avatar({user}) {
  return user.photo ? <img className="avatar" src={user.photo} alt="Profile"/> : <span className="avatar placeholder"><UserRound aria-hidden="true"/></span>;
}
export function ProfileMenu({user,logout,closeSidebar}) {
  const [open,setOpen]=useState(false);
  const root=useRef(null),trigger=useRef(null),navigate=useNavigate();
  useEffect(()=>{
    const close=e=>{if(!root.current?.contains(e.target))setOpen(false)};
    document.addEventListener('pointerdown',close);
    return ()=>document.removeEventListener('pointerdown',close);
  },[]);
  return <div className="profile-menu" ref={root} onMouseEnter={()=>setOpen(true)} onMouseLeave={()=>setOpen(false)}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}}>
    <button ref={trigger} className="avatar-trigger" aria-label="Profile menu" aria-expanded={open} onClick={()=>setOpen(true)}><Avatar user={user}/><span>{user.displayName||user.email}</span></button>
    {open&&<div className="account-popover"><button onClick={()=>{setOpen(false);closeSidebar();navigate('/settings')}}>Settings</button><button onClick={logout}>Sign out</button></div>}
  </div>;
}
export function EditProfile({user,onSave}){
  const [name,setName]=useState(user.displayName||''),[photo,setPhoto]=useState(user.photo||''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  async function upload(file){
    if(!file)return;
    let bitmap;
    try {
      bitmap=await createImageBitmap(file);
      const c=document.createElement('canvas');c.width=c.height=128;
      const side=Math.min(bitmap.width,bitmap.height);
      c.getContext('2d').drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,128,128);
      setPhoto(c.toDataURL('image/jpeg',.76));setNotice('');
    }catch{setNotice('Choose a readable image file.')}finally{bitmap?.close()}
  }
  async function submit(e){e.preventDefault();setBusy(true);try{
    const r=await fetch('/api/auth/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:name.trim(),photo})});
    if(r.status===401)window.dispatchEvent(new Event('astra-expired'));
    const data=await r.json();if(!r.ok)throw Error(data.error||'Could not save profile.');onSave(data);setNotice('Profile saved.');
  }catch(err){setNotice(err.message)}finally{setBusy(false)}}
  return <section className="panel"><h1>Edit profile</h1><form onSubmit={submit}><Avatar user={{...user,photo}}/><label>Profile photo<input type="file" accept="image/*" onChange={e=>upload(e.target.files[0])}/></label>
    <label>Display name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><p>{user.email}</p><button disabled={busy}>Save changes</button><p role="status">{notice}</p></form></section>
}

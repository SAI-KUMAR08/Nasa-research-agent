const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { randomUUID } = require('node:crypto');
const { isIP } = require('node:net');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { z } = require('zod');
const { pool } = require('./database');

const router = express.Router();
const name = 'astra_auth';
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) throw Error('Configure a strong JWT_SECRET in backend/.env.');
const cookie = {httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV === 'production', path:'/'};
const credentials = z.object({ email:z.email().max(254).transform(v=>v.toLowerCase()), password:z.string().min(8).refine(v=>Buffer.byteLength(v)<=72) });
// Railway's public ingress supplies X-Real-IP. Other deployments use the socket peer.
function authRateLimitKey(req) {
  const edgeIp = process.env.RAILWAY_ENVIRONMENT_ID && req.get('x-real-ip');
  const address = edgeIp && isIP(edgeIp) ? edgeIp : req.socket.remoteAddress;
  return ipKeyGenerator(address);
}
const throttle = rateLimit({keyGenerator:authRateLimitKey, windowMs:600000, limit:75, standardHeaders:'draft-7',legacyHeaders:false, message:{error:'Too many attempts. Try again later.'}});
const dummy = bcrypt.hashSync(randomUUID(),12);
function authorize(req,res,next) {
  const bearer=req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  const token=bearer || (req.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1);
  try {req.account=jwt.verify(token,secret,{algorithms:['HS256'],issuer:'astra'});next();}
  catch {res.status(401).json({error:'Sign in to continue.'});}
}
function signedIn(res,user,status) {
  const token=jwt.sign({email:user.email},secret,{subject:user.id,issuer:'astra',algorithm:'HS256',expiresIn:'12h'});
  res.cookie(name,token,{...cookie,maxAge:43200000}).status(status).json({id:user.id,email:user.email,displayName:user.display_name||'',photo:user.photo||''});
}
router.post('/register',throttle,async(req,res)=>{
  const p=credentials.safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Enter a valid email and a password of at least 8 characters and at most 72 bytes.'});
  const {email,password}=p.data;
  const hash=await bcrypt.hash(password,12);
  const {rows}=await pool.query('INSERT INTO reach_agent.accounts(id,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING id,email',[randomUUID(),email,hash]);
  if(!rows.length)return res.status(409).json({error:'Unable to register with that email.'});
  signedIn(res,rows[0],201);
});
router.post('/login',throttle,async(req,res)=>{
  const p=credentials.safeParse(req.body);
  if(!p.success)return res.status(401).json({error:'Invalid email or password.'});
  const {rows}=await pool.query('SELECT id,email,password_hash,display_name,photo FROM reach_agent.accounts WHERE email=$1',[p.data.email]);
  const matches=await bcrypt.compare(p.data.password,rows[0]?.password_hash || dummy);
  if(!rows.length||!matches)return res.status(401).json({error:'Invalid email or password.'});
  signedIn(res,rows[0],200);
});
router.get('/me',authorize,async(req,res)=>{
  const {rows}=await pool.query('SELECT id,email,display_name AS "displayName",photo FROM reach_agent.accounts WHERE id=$1',[req.account.sub]);
  if(!rows.length)return res.status(401).json({error:'Sign in to continue.'});
  res.json(rows[0]);
});
router.patch('/profile',authorize,async(req,res)=>{
  const p=z.object({displayName:z.string().trim().max(80),photo:z.string().max(64000).refine(s=>!s||/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(s))}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Invalid profile name or photo.'});
  const {rows}=await pool.query('UPDATE reach_agent.accounts SET display_name=$1,photo=$2 WHERE id=$3 RETURNING id,email,display_name AS "displayName",photo',[p.data.displayName,p.data.photo,req.account.sub]);
  res.json(rows[0]);
});
router.post('/logout',(req,res)=>res.clearCookie(name,cookie).sendStatus(204));
module.exports={router,authorize};

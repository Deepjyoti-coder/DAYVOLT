import { handleArenaRoutes, syncWorkspaceArtifacts, ensureUserPreferences, ensurePublicProfile } from './arena.js';

const MAX_JSON=750000;
const MAX_AUTH_JSON=8192;
const SESSION_COOKIE='dayvolt_session';
const SESSION_TTL_SECONDS=60*60*24*30; // 30 days
const PBKDF2_ITERATIONS=100000;
const RATE_WINDOW_MS=15*60*1000;
const RATE_MAX_ATTEMPTS=10;
const MAX_RATE_ENTRIES=5000;
const DUMMY_HASH='pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const enc=new TextEncoder();
const rateBuckets=new Map();

const json=(data,status=200,extraHeaders={})=>new Response(JSON.stringify(data),{
  status,
  headers:{
    'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store',
    'x-content-type-options':'nosniff',
    ...extraHeaders,
  },
});

const isRecord=x=>x&&typeof x==='object'&&!Array.isArray(x);
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const validEmail=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x);
const isSameOrigin=(request,url)=>request.headers.get('origin')===url.origin;

function b64urlEncode(bytes){
  let bin='';
  for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function b64urlDecode(str){
  const pad=str.length%4===0?'':'='.repeat(4-(str.length%4));
  const bin=atob(str.replace(/-/g,'+').replace(/_/g,'/')+pad);
  const out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a,b){
  if(a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}

async function sha256Hex(value){
  const digest=await crypto.subtle.digest('SHA-256',enc.encode(value));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

async function derivePbkdf2(password,salt,iterations=PBKDF2_ITERATIONS){
  const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,256);
  return new Uint8Array(bits);
}

async function hashPassword(password){
  const salt=new Uint8Array(16);
  crypto.getRandomValues(salt);
  const hash=await derivePbkdf2(password,salt,PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${b64urlEncode(salt)}$${b64urlEncode(hash)}`;
}

async function verifyPassword(password,stored){
  if(typeof stored!=='string')return false;
  const parts=stored.split('$');
  if(parts.length!==4||parts[0]!=='pbkdf2_sha256')return false;
  const iterations=Number(parts[1]);
  if(!Number.isInteger(iterations)||iterations<1000||iterations>100000)return false;
  let salt,expected;
  try{
    salt=b64urlDecode(parts[2]);
    expected=b64urlDecode(parts[3]);
  }catch{return false}
  const actual=await derivePbkdf2(password,salt,iterations);
  return timingSafeEqual(actual,expected);
}

function randomToken(){
  const bytes=new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return b64urlEncode(bytes);
}

function readCookie(request,name){
  const header=request.headers.get('cookie');
  if(!header)return null;
  for(const part of header.split(';')){
    const idx=part.indexOf('=');
    if(idx===-1)continue;
    const key=part.slice(0,idx).trim();
    if(key===name)return part.slice(idx+1).trim();
  }
  return null;
}

function sessionCookieHeader(token,url,maxAge=SESSION_TTL_SECONDS){
  const parts=[
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if(url.protocol==='https:')parts.push('Secure');
  return parts.join('; ');
}

function clientIp(request){
  return request.headers.get('cf-connecting-ip')
    ||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ||'local';
}

// Per-isolate throttle; combine with platform WAF/rate limits on multi-region production deploys.
function isRateLimited(key){
  const now=Date.now();
  if(rateBuckets.size>MAX_RATE_ENTRIES){
    for(const [k,v] of rateBuckets){
      if(now>v.resetAt)rateBuckets.delete(k);
    }
  }
  const entry=rateBuckets.get(key);
  if(!entry||now>entry.resetAt)return false;
  return entry.count>=RATE_MAX_ATTEMPTS;
}

function recordAttempt(key){
  const now=Date.now();
  const entry=rateBuckets.get(key);
  if(!entry||now>entry.resetAt){
    rateBuckets.set(key,{count:1,resetAt:now+RATE_WINDOW_MS});
    return;
  }
  entry.count++;
}

function clearAttempts(key){
  rateBuckets.delete(key);
}

async function createSession(env,userId,url){
  const token=randomToken();
  const tokenHash=await sha256Hex(token);
  const now=new Date();
  const expires=new Date(now.getTime()+SESSION_TTL_SECONDS*1000);
  await env.DB.prepare('INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash,userId,expires.toISOString(),now.toISOString()).run();
  return sessionCookieHeader(token,url,SESSION_TTL_SECONDS);
}

async function getSessionUser(request,env){
  if(!env?.DB)return null;
  const token=readCookie(request,SESSION_COOKIE);
  if(!token||token.length<20||token.length>200)return null;
  const tokenHash=await sha256Hex(token);
  const row=await env.DB.prepare(
    'SELECT u.id, u.email, u.name, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  ).bind(tokenHash).first();
  if(!row)return null;
  if(Date.parse(row.expires_at)<=Date.now()){
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {id:row.id,email:row.email,name:row.name,createdAt:row.created_at,tokenHash};
}

async function readJsonBody(request,maxBytes){
  if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json')){
    return {error:json({error:'Expected JSON'},415)};
  }
  if(Number(request.headers.get('content-length'))>maxBytes){
    return {error:json({error:'Request too large.'},413)};
  }
  const raw=await request.text();
  if(raw.length>maxBytes){
    return {error:json({error:'Request too large. Export old notes to make room.'},413)};
  }
  try{
    return {body:JSON.parse(raw)};
  }catch{
    return {error:json({error:'Invalid JSON'},400)};
  }
}

function validData(d){
  if(!isRecord(d)||!Array.isArray(d.tasks)||d.tasks.length>3000||!Array.isArray(d.notes)||d.notes.length>2000||!Array.isArray(d.goals)||d.goals.length>1000||!isRecord(d.done)||!isRecord(d.moods)||!isRecord(d.timer))return false;
  if(!d.tasks.every(t=>isRecord(t)&&typeof t.id==='string'&&typeof t.title==='string'&&t.title.length<=200&&validDate(t.start)&&typeof t.category==='string'))return false;
  if(!d.notes.every(n=>isRecord(n)&&typeof n.id==='string'&&typeof n.title==='string'&&typeof n.body==='string'&&validDate(n.date)))return false;
  if(!d.goals.every(g=>isRecord(g)&&typeof g.id==='string'&&typeof g.title==='string'&&Number.isFinite(g.target)&&g.target>0&&Number.isFinite(g.current)))return false;
  if(!Object.entries(d.done).every(([date,logs])=>validDate(date)&&isRecord(logs)&&Object.values(logs).every(l=>isRecord(l)&&typeof l.title==='string'&&typeof l.category==='string'&&Number.isFinite(l.minutes))))return false;
  if(d.profile!=null&&(!isRecord(d.profile)||typeof d.profile.name!=='string'||d.profile.name.length>80||(d.profile.bio!=null&&(typeof d.profile.bio!=='string'||d.profile.bio.length>200))||(d.profile.avatarColor!=null&&(typeof d.profile.avatarColor!=='string'||!/^#[a-fA-F0-9]{6}$/.test(d.profile.avatarColor)))))return false;
  if(d.systems!=null&&(!Array.isArray(d.systems)||d.systems.length>30||!d.systems.every(s=>isRecord(s)&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(s.color))))return false;
  if(d.focusSessions!=null&&(!Array.isArray(d.focusSessions)||d.focusSessions.length>2000||!d.focusSessions.every(f=>isRecord(f)&&typeof f.id==='string'&&validDate(f.date)&&Number.isFinite(f.minutes))))return false;
  if(d.activityLogs!=null&&(!Array.isArray(d.activityLogs)||d.activityLogs.length>3000||!d.activityLogs.every(a=>isRecord(a)&&typeof a.id==='string'&&validDate(a.date)&&typeof a.title==='string')))return false;
  return Number.isFinite(d.timer.minutes)&&Number.isFinite(d.timer.remaining);
}

const publicUser=u=>({id:u.id,name:u.name,email:u.email,...(u.createdAt?{createdAt:u.createdAt}:{})});

export default {
 async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;

  if(path==='/api/session'){
    if(request.method!=='GET')return json({error:'Method not allowed'},405);
    try{
      const user=await getSessionUser(request,env);
      if(!user)return json({authenticated:false,user:null,name:null});
      const countRow=await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?').bind(user.id,new Date().toISOString()).first();
      const preferences=await ensureUserPreferences(env.DB,user.id);
      const publicProfile=await ensurePublicProfile(env.DB,user);
      return json({authenticated:true,user:publicUser(user),name:user.name,activeSessions:Number(countRow?.n||1),preferences,publicProfile});
    }catch(e){
      console.error('Session lookup failed',e?.message);
      return json({error:'Could not verify session. Please try again.'},503);
    }
  }

  if(path==='/api/auth/signup'){
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    const rateKey='signup:'+clientIp(request);
    if(isRateLimited(rateKey))return json({error:'Too many signup attempts. Please wait a few minutes.'},429);
    const parsed=await readJsonBody(request,MAX_AUTH_JSON);
    if(parsed.error)return parsed.error;
    const body=parsed.body||{};
    const name=typeof body.name==='string'?body.name.trim():'';
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
    const password=typeof body.password==='string'?body.password:'';
    if(!name||name.length>80)return json({error:'Please enter your name (up to 80 characters).'},400);
    if(!validEmail(email))return json({error:'Please enter a valid email address.'},400);
    if(password.length<8)return json({error:'Password must be at least 8 characters.'},400);
    if(password.length>128)return json({error:'Password must be 128 characters or fewer.'},400);
    recordAttempt(rateKey);
    try{
      const existing=await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
      if(existing)return json({error:'An account with this email already exists.'},409);
      const id=crypto.randomUUID();
      const passwordHash=await hashPassword(password);
      const now=new Date().toISOString();
      await env.DB.prepare('INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(id,email,name,passwordHash,now).run();
      await ensureUserPreferences(env.DB,id);
      await ensurePublicProfile(env.DB,{id,name,email,createdAt:now});
      const cookie=await createSession(env,id,url);
      const user={id,name,email,createdAt:now};
      return json({authenticated:true,user,name},201,{'set-cookie':cookie});
    }catch(e){
      if(/UNIQUE constraint/i.test(e?.message||'')){
        return json({error:'An account with this email already exists.'},409);
      }
      console.error('Signup failed',e?.message);
      return json({error:'Could not create your account. Please try again.'},503);
    }
  }

  if(path==='/api/auth/login'){
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    const parsed=await readJsonBody(request,MAX_AUTH_JSON);
    if(parsed.error)return parsed.error;
    const body=parsed.body||{};
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
    const password=typeof body.password==='string'?body.password:'';
    if(!validEmail(email)||!password||password.length>128){
      return json({error:'Invalid email or password.'},401);
    }
    const rateKey='login:'+clientIp(request)+':'+email;
    if(isRateLimited(rateKey))return json({error:'Too many sign-in attempts. Please wait a few minutes.'},429);
    try{
      const row=await env.DB.prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?').bind(email).first();
      const ok=await verifyPassword(password,row?row.password_hash:DUMMY_HASH);
      if(!row||!ok){
        recordAttempt(rateKey);
        return json({error:'Invalid email or password.'},401);
      }
      clearAttempts(rateKey);
      const cookie=await createSession(env,row.id,url);
      const user=publicUser(row);
      return json({authenticated:true,user,name:row.name},200,{'set-cookie':cookie});
    }catch(e){
      console.error('Login failed',e?.message);
      return json({error:'Could not sign in right now. Please try again.'},503);
    }
  }

  if(path==='/api/auth/logout'){
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    try{
      const token=readCookie(request,SESSION_COOKIE);
      if(token&&env?.DB){
        const tokenHash=await sha256Hex(token);
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
      }
    }catch(e){
      console.error('Logout cleanup failed',e?.message);
    }
    return json({authenticated:false,user:null,name:null},200,{'set-cookie':sessionCookieHeader('',url,0)});
  }

  if(path==='/api/auth/profile'){
    if(request.method!=='PATCH')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    try{
      const user=await getSessionUser(request,env);
      if(!user)return json({error:'Please sign in.'},401);
      const parsed=await readJsonBody(request,MAX_AUTH_JSON);
      if(parsed.error)return parsed.error;
      const body=parsed.body||{};
      const name=body.name!==undefined?(typeof body.name==='string'?body.name.trim():''):user.name;
      const nextEmail=body.email!==undefined?(typeof body.email==='string'?body.email.trim().toLowerCase():''):user.email;
      const emailChanged=nextEmail!==user.email;
      if(!name||name.length>80)return json({error:'Please enter a valid display name (up to 80 characters).'},400);
      if(emailChanged){
        if(!validEmail(nextEmail))return json({error:'Please enter a valid email address.'},400);
        const currentPassword=typeof body.currentPassword==='string'?body.currentPassword:'';
        if(!currentPassword||currentPassword.length>128)return json({error:'Enter your current password to change your email address.'},400);
        const rateKey='email:'+user.id;
        if(isRateLimited(rateKey))return json({error:'Too many attempts. Please wait a few minutes.'},429);
        const pwRow=await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
        const ok=pwRow&&await verifyPassword(currentPassword,pwRow.password_hash);
        if(!ok){
          recordAttempt(rateKey);
          return json({error:'Current password is incorrect.'},401);
        }
        clearAttempts(rateKey);
        const existing=await env.DB.prepare('SELECT id FROM users WHERE email = ? AND id != ?').bind(nextEmail,user.id).first();
        if(existing)return json({error:'That email address is already registered to another account.'},409);
      }
      await env.DB.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').bind(name,nextEmail,user.id).run();
      return json({user:{id:user.id,name,email:nextEmail,createdAt:user.createdAt},name});
    }catch(e){
      if(/UNIQUE constraint/i.test(e?.message||'')){
        return json({error:'That email address is already registered to another account.'},409);
      }
      console.error('Profile update failed',e?.message);
      return json({error:'Could not update profile.'},503);
    }
  }

  if(path==='/api/auth/logout-all'){
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    try{
      const user=await getSessionUser(request,env);
      if(!user)return json({error:'Please sign in.'},401);
      const parsed=await readJsonBody(request,MAX_AUTH_JSON);
      const includeCurrent=Boolean(!parsed.error&&parsed.body?.includeCurrent);
      if(includeCurrent){
        await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
        return json({authenticated:false,revokedAll:true,activeSessions:0},200,{'set-cookie':sessionCookieHeader('',url,0)});
      }
      const res=await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id,user.tokenHash).run();
      return json({ok:true,revokedCount:Number(res?.meta?.changes||0),activeSessions:1});
    }catch(e){
      console.error('Logout all failed',e?.message);
      return json({error:'Could not sign out other sessions.'},503);
    }
  }

  if(path==='/api/auth/password'){
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    try{
      const user=await getSessionUser(request,env);
      if(!user)return json({error:'Please sign in.'},401);
      const parsed=await readJsonBody(request,MAX_AUTH_JSON);
      if(parsed.error)return parsed.error;
      const body=parsed.body||{};
      const currentPassword=typeof body.currentPassword==='string'?body.currentPassword:'';
      const newPassword=typeof body.newPassword==='string'?body.newPassword:'';
      if(!currentPassword||currentPassword.length>128)return json({error:'Please enter your current password.'},400);
      if(newPassword.length<8)return json({error:'New password must be at least 8 characters.'},400);
      if(newPassword.length>128)return json({error:'New password must be 128 characters or fewer.'},400);
      if(newPassword===currentPassword)return json({error:'New password must be different from your current password.'},400);
      const rateKey='pw:'+user.id;
      if(isRateLimited(rateKey))return json({error:'Too many password attempts. Please wait a few minutes.'},429);
      const row=await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
      const ok=row&&await verifyPassword(currentPassword,row.password_hash);
      if(!ok){
        recordAttempt(rateKey);
        return json({error:'Current password is incorrect.'},401);
      }
      clearAttempts(rateKey);
      const nextHash=await hashPassword(newPassword);
      await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(nextHash,user.id).run();
      // Revoke all other sessions for security; keep the current session active.
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id,user.tokenHash).run();
      return json({ok:true});
    }catch(e){
      console.error('Password change failed',e?.message);
      return json({error:'Could not update password. Please try again.'},503);
    }
  }

  if(path==='/api/auth/account'){
    if(request.method!=='DELETE')return json({error:'Method not allowed'},405);
    if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
    if(!env?.DB)return json({error:'Authentication storage unavailable.'},503);
    try{
      const user=await getSessionUser(request,env);
      if(!user)return json({error:'Please sign in.'},401);
      const parsed=await readJsonBody(request,MAX_AUTH_JSON);
      if(parsed.error)return parsed.error;
      const password=typeof parsed.body?.password==='string'?parsed.body.password:'';
      if(!password||password.length>128)return json({error:'Please confirm your password to delete your account.'},400);
      const rateKey='del:'+user.id;
      if(isRateLimited(rateKey))return json({error:'Too many attempts. Please wait a few minutes.'},429);
      const row=await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
      const ok=row&&await verifyPassword(password,row.password_hash);
      if(!ok){
        recordAttempt(rateKey);
        return json({error:'Password is incorrect.'},401);
      }
      clearAttempts(rateKey);
      // Explicitly clean up all user-owned records across tables.
      const ownedDeletes=[
        ['DELETE FROM challenge_participants WHERE user_id = ?',user.id],
        ['DELETE FROM squad_members WHERE user_id = ?',user.id],
        ['DELETE FROM friend_requests WHERE from_user_id = ? OR to_user_id = ?',user.id,user.id],
        ['DELETE FROM friendships WHERE user_id = ? OR friend_id = ?',user.id,user.id],
        ['DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',user.id,user.id],
        ['DELETE FROM user_reports WHERE reporter_id = ? OR target_user_id = ?',user.id,user.id],
        ['DELETE FROM focus_sessions WHERE user_id = ?',user.id],
        ['DELETE FROM xp_transactions WHERE user_id = ?',user.id],
        ['DELETE FROM activity_logs WHERE user_id = ?',user.id],
        ['DELETE FROM score_snapshots WHERE user_id = ?',user.id],
        ['DELETE FROM daily_tasks WHERE user_id = ?',user.id],
        ['DELETE FROM public_profiles WHERE user_id = ?',user.id],
        ['DELETE FROM user_preferences WHERE user_id = ?',user.id],
        ['DELETE FROM user_workspaces WHERE user_id = ?',user.id],
        ['DELETE FROM sessions WHERE user_id = ?',user.id],
        ['DELETE FROM users WHERE id = ?',user.id],
      ];
      for(const [sql,...params] of ownedDeletes){
        try{await env.DB.prepare(sql).bind(...params).run();}catch{}
      }
      // Clean up orphaned squads whose owner deleted their account
      try{await env.DB.prepare('DELETE FROM squads WHERE owner_id = ?').bind(user.id).run();}catch{}
      return json({deleted:true,authenticated:false},200,{'set-cookie':sessionCookieHeader('',url,0)});
    }catch(e){
      console.error('Account deletion failed',e?.message);
      return json({error:'Could not delete account. Please try again.'},503);
    }
  }

  if(path==='/api/workspace'){
   if(!env?.DB)return json({error:'Cloud storage unavailable.'},503);
   try{
    const user=await getSessionUser(request,env);
    if(!user)return json({error:'Please sign in.'},401);
    if(request.method==='GET'){
      const row=await env.DB.prepare('SELECT data, revision FROM user_workspaces WHERE user_id = ?').bind(user.id).first();
      return json({data:row?JSON.parse(row.data):null,revision:row?.revision||0});
    }
    if(request.method==='PUT'){
      // Only same-origin browser requests may modify a signed-in workspace.
      if(!isSameOrigin(request,url))return json({error:'Origin not permitted'},403);
      const parsed=await readJsonBody(request,MAX_JSON);
      if(parsed.error)return parsed.error;
      const body=parsed.body||{};
      if(!validData(body.data)||!Number.isInteger(body.revision)||body.revision<0)return json({error:'Invalid workspace data'},400);
      const data=JSON.stringify(body.data),now=new Date().toISOString();
      let result;
      if(body.revision===0){
        result=await env.DB.prepare('INSERT OR IGNORE INTO user_workspaces (user_id,data,revision,updated_at) VALUES (?, ?, 1, ?)').bind(user.id,data,now).run();
      }else{
        result=await env.DB.prepare('UPDATE user_workspaces SET data=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=?').bind(data,now,user.id,body.revision).run();
      }
      if(!result.meta.changes)return json({error:'Your workspace was updated elsewhere. Reload it before saving again.'},409);
      try{
        const prefs=await ensureUserPreferences(env.DB,user.id);
        await syncWorkspaceArtifacts(env.DB,user,body.data,prefs);
      }catch(syncErr){console.error('Artifact sync warning',syncErr?.message);}
      return json({revision:body.revision+1});
    }
    return json({error:'Method not allowed'},405);
   }catch(e){console.error('Workspace operation failed',e?.message);return json({error:'Could not access cloud storage. Please try again.'},503)}
  }

  if(path==='/api/preferences'||path==='/api/workspace/merge'||path.startsWith('/api/xp/')||path.startsWith('/api/arena/')){
    try{
      const user=await getSessionUser(request,env);
      const handled=await handleArenaRoutes({
        request,url,path,env,user,
        deps:{json,isSameOrigin,readJsonBody,isRateLimited,recordAttempt,validData},
      });
      if(handled)return handled;
    }catch(e){
      console.error('Arena/API route failed',path,e?.message);
      return json({error:'Request failed. Please try again.',code:'SERVER_ERROR'},503);
    }
  }

  return json({error:'Not found'},404);
 }
};

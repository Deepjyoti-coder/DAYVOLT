"use strict";
const ICONS={
home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',chart:'<path d="M3 3v18h18M8 16v-4M13 16V8M18 16V5"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',note:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8"/>',timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M19 5l2 2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .6 1.6-2.4 2.4-1.6-.6-2 1-.5 1.6h-3l-.6-1.6-2-1-1.6.6-2.4-2.4.6-1.6-1-2L2 12.5v-1l1.6-.6 1-2L4 7.3 6.4 5l1.6.6 2-1L10.5 3h3l.5 1.6 2 1 1.6-.6L20 7.3l-.6 1.6 1 2 1.6.6v1l-1.6.5z"/>',plus:'<path d="M12 5v14M5 12h14"/>',left:'<path d="m15 18-6-6 6-6"/>',right:'<path d="m9 18 6-6-6-6"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',book:'<path d="M12 6v14M3 4h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5v15h-5a4 4 0 0 0-4 2 4 4 0 0 0-4-2H3z"/>',dumbbell:'<path d="M6 9v6M18 9v6M3 8v8M21 8v8M6 12h12"/>',sparkle:'<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z"/>',brief:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18m-11 0v2h4v-2"/>',heart:'<path d="M20.8 5.6a5.4 5.4 0 0 0-7.6 0L12 6.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 22l8.8-8.8a5.4 5.4 0 0 0 0-7.6z"/>',bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',flame:'<path d="M12 22c-4 0-7-3-7-7 0-3 2-6 5-8 0 3 2 4 2 4 2-3 3-6 2-9 5 5 7 9 7 13 0 4-4 7-9 7z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',trophy:'<path d="M8 3h8v10a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4M16 5h4v3a4 4 0 0 1-4 4M12 17v4M8 21h8"/>',edit:'<path d="m14 5 5 5M4 20l4-.8L20 7l-4-4L4 15z"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',play:'<path d="m8 5 12 7-12 7z"/>',pause:'<path d="M9 5v14M15 5v14"/>',reset:'<path d="M4 11a8 8 0 1 1 3 7M4 3v8h8"/>',logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>'
};
const icon=(n)=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[n]||ICONS.sparkle)+'</svg>';
const DEFAULT_SYSTEMS=[{id:'study',name:'Study',color:'#b7a3ff',icon:'book'},{id:'fitness',name:'Fitness',color:'#c8fa68',icon:'dumbbell'},{id:'selfcare',name:'Self-care',color:'#ffa6c9',icon:'sparkle'},{id:'career',name:'Career',color:'#8dcaff',icon:'brief'},{id:'life',name:'Life',color:'#ffc391',icon:'heart'}];
let CATS=DEFAULT_SYSTEMS.map(c=>({...c}));
const cat=(id)=>CATS.find(c=>c.id===id)||DEFAULT_SYSTEMS[4];
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dateFrom=s=>new Date(s+'T12:00:00');const today=()=>dateKey(new Date());const shift=(s,n)=>{let d=dateFrom(s);d.setDate(d.getDate()+n);return dateKey(d)};
const dateFmt=(s,o={month:'short',day:'numeric'})=>dateFrom(s).toLocaleDateString('en-IN',o);
const timeFmt=s=>s?new Date('2000-01-01T'+s).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):'Any time';
const STORE='levelup.life.v1';
const GUEST_FLAG='levelup.guest-active.v2';
const LOCAL_USERS_KEY='dayvolt.local-users.v1';
const LOCAL_SESSION_KEY='dayvolt.local-session.v1';
const localWsKey=(id)=>'dayvolt.ws.'+id;
const isAccountMode=()=>mode==='cloud'||mode==='local-account';
let serverApiAvailable=true;
let exportMod=null, brainMod=null, tourMod=null, arenaMod=null;
let userPreferences={tourCompleted:false,timezone:(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch{return 'UTC'}})(),restDays:[]};
let voiceRec=null, voiceActive=false;
const getExportMod=async()=>(exportMod||(exportMod=await import('./export.js')));
const getBrainMod=async()=>(brainMod||(brainMod=await import('./braindump.js')));
const getTourMod=async()=>(tourMod||(tourMod=await import('./tour.js')));
const getArenaMod=async()=>(arenaMod||(arenaMod=await import('./arena.js')));
const tourStorageKey=()=>mode==='guest'?'dayvolt.tour.guest':account?.id?'dayvolt.tour.'+account.id:'dayvolt.tour.guest';
function isTourCompletedLocal(){try{return localStorage.getItem(tourStorageKey())==='done'}catch{return false}}
async function markTourCompleted(done=true){
  userPreferences.tourCompleted=done;
  try{if(done)localStorage.setItem(tourStorageKey(),'done');else localStorage.removeItem(tourStorageKey())}catch{}
  if(mode==='cloud'){
    try{await fetch('/api/preferences',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({tourCompleted:done,timezone:userPreferences.timezone})})}catch{}
  }
}
async function launchTour(force=false){
  if(!ready)return;
  if(!force&&(userPreferences.tourCompleted||isTourCompletedLocal()))return;
  try{
    const mod=await getTourMod();
    mod.startTour({
      navigate:(p)=>{page=p;render();},
      onFinish:(completed)=>{markTourCompleted(true);if(completed)toast('Tour complete! You’re all set ⚡');goto('today');},
    });
  }catch(err){console.error('Tour load error',err)}
}

const _enc=new TextEncoder();
function _b64urlEncode(bytes){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function _b64urlDecode(str){const pad=str.length%4===0?'':'='.repeat(4-(str.length%4));const bin=atob(str.replace(/-/g,'+').replace(/_/g,'/')+pad);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out}
function _timingSafeEq(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0}
async function _hashPw(pw){const salt=new Uint8Array(16);crypto.getRandomValues(salt);const key=await crypto.subtle.importKey('raw',_enc.encode(pw),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:100000},key,256);return 'pbkdf2_sha256$100000$'+_b64urlEncode(salt)+'$'+_b64urlEncode(new Uint8Array(bits))}
async function _verifyPw(pw,stored){if(typeof stored!=='string')return false;const p=stored.split('$');if(p.length!==4||p[0]!=='pbkdf2_sha256')return false;try{const salt=_b64urlDecode(p[2]),exp=_b64urlDecode(p[3]);const key=await crypto.subtle.importKey('raw',_enc.encode(pw),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:Number(p[1])||100000},key,256);return _timingSafeEq(new Uint8Array(bits),exp)}catch{return false}}
function _readLocalUsers(){try{const list=JSON.parse(localStorage.getItem(LOCAL_USERS_KEY)||'[]');return Array.isArray(list)?list:[]}catch{return []}}
function _writeLocalUsers(list){localStorage.setItem(LOCAL_USERS_KEY,JSON.stringify(list))}
function _readLocalSession(){try{const s=JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY)||'null');return s&&typeof s.userId==='string'?s:null}catch{return null}}
function _readLocalWs(id){try{const s=JSON.parse(localStorage.getItem(localWsKey(id))||'null');return validateBackup(s)?s:null}catch{return null}}
function _writeLocalWs(id,data){localStorage.setItem(localWsKey(id),JSON.stringify(data))}
function loadLocalAccountWorkspace(user){
 account={id:user.id,name:user.name,email:user.email,createdAt:user.createdAt||''};
 activeSessions=1;profileMsg='';profileErr='';emailMsg='';emailErr='';pwMsg='';pwErr='';
 mode='local-account';
 try{localStorage.setItem(LOCAL_SESSION_KEY,JSON.stringify({userId:user.id}));localStorage.removeItem(GUEST_FLAG)}catch{}
 dirty=false;syncConflict=false;syncError='';clearTimeout(syncTimer);
 selected=today();filter='all';noteFilter='all';noteQuery='';page=location.hash.startsWith('#arena')?'arena':'today';onboardPacks=new Set();
 initialLocal=safeRead();
 setState(_readLocalWs(user.id)||base(account.name));
 if(state.profile.onboarded)enterWorkspace();else onboarding();
}
const DAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const TEMPLATE_PACKS=[
 {id:'study',title:'Study mode',desc:'Deep work, revision & reading',category:'study',tasks:[['Deep work / study',60,'09:00'],['Review what I learned',15,'20:00']]},
 {id:'fitness',title:'Fitness journey',desc:'Movement, recovery & consistency',category:'fitness',tasks:[['Workout or active recovery',40,'17:00'],['Stretch or mobility',10,'']]},
 {id:'selfcare',title:'Glow up',desc:'Skincare, grooming & self-care',category:'selfcare',tasks:[['Morning skincare & grooming',10,'07:30'],['Evening self-care',10,'21:00']]},
 {id:'career',title:'Career builder',desc:'Skills, projects & personal brand',category:'career',tasks:[['Build a project or learn a skill',30,'19:00'],['Review career priorities',10,'']]},
 {id:'life',title:'Balanced life',desc:'Reflection, downtime & planning',category:'life',tasks:[['Plan my day',5,'08:00'],['Reflect & plan tomorrow',5,'21:30']]},
 {id:'mind',title:'Mindful reset',desc:'Rest, journaling & time for yourself',category:'life',tasks:[['Take a screen-free break',10,''],['Write a short journal entry',5,'']]}
];
const AVATAR_COLORS=['#b7a3ff','#c8fa68','#ffa6c9','#8dcaff','#ffc391','#7df0c4'];
let state=null, account=null, mode='entry', authTab='login', authError='', authBusy=false, authShowPass=false, activeSessions=1, profileMsg='', profileErr='', emailMsg='', emailErr='', pwMsg='', pwErr='', revision=0, dirty=false, syncing=false,syncTimer=null, syncConflict=false, syncError='', initialLocal=null;
let onboardPacks=new Set(), ready=false;
function base(name=''){return {tasks:[],done:{},notes:[],goals:[],moods:{},focusSessions:[],activityLogs:[],timer:{minutes:25,remaining:1500,end:null,category:'study',label:'Focus session'},started:today(),profile:{name,onboarded:false,bio:'',avatarColor:'#b7a3ff'},systems:DEFAULT_SYSTEMS.map(c=>({...c}))}}
function safeRead(){try{let s=JSON.parse(localStorage.getItem(STORE));return validateBackup(s)?s:null}catch{return null}}
function findAnyLocalWorkspace(){
  const g=safeRead();
  if(g&&hasMeaningfulData(g))return {source:'guest',key:STORE,data:g};
  try{
    const users=_readLocalUsers();
    for(const u of users){
      const ws=_readLocalWs(u.id);
      if(ws&&hasMeaningfulData(ws))return {source:'local-account',key:localWsKey(u.id),data:ws,email:u.email};
    }
  }catch{}
  return g?{source:'guest',key:STORE,data:g}:null;
}
function normalize(s,name=''){s.profile=s.profile&&typeof s.profile.name==='string'?s.profile:{name:name||'Deep',onboarded:true};s.profile.name=(s.profile.name||name||'Friend').slice(0,80);s.profile.bio=typeof s.profile.bio==='string'?s.profile.bio.slice(0,200):'';s.profile.avatarColor=typeof s.profile.avatarColor==='string'&&/^#[a-fA-F0-9]{6}$/.test(s.profile.avatarColor)?s.profile.avatarColor:'#b7a3ff';s.focusSessions=Array.isArray(s.focusSessions)?s.focusSessions:[];s.activityLogs=Array.isArray(s.activityLogs)?s.activityLogs:[];s.systems=Array.isArray(s.systems)&&s.systems.length?s.systems.filter(c=>c&&/^[a-zA-Z0-9_-]+$/.test(c.id)&&typeof c.name==='string'&&/^#[a-fA-F0-9]{6}$/.test(c.color)).map(c=>({id:c.id,name:c.name.slice(0,32),color:c.color,icon:ICONS[c.icon]?c.icon:'sparkle'})):DEFAULT_SYSTEMS.map(c=>({...c}));if(!s.systems.length)s.systems=DEFAULT_SYSTEMS.map(c=>({...c}));return s}
function setState(s){state=normalize(s,account?.name||'');CATS=state.systems; if(!CATS.some(c=>c.id===state.timer.category))state.timer.category=CATS[0].id}
function updateSync(text,kind=''){const isAcc=isAccountMode();let el=$('#syncStatus');if(el){el.textContent=text;el.className='sync-status '+kind;el.title=text}if($('#profileMode'))$('#profileMode').textContent=mode==='cloud'?(account?.email||text||'Cloud account'):mode==='local-account'?(account?.email||text||'This device'):'Guest · this device';if($('#signInTopBtn'))$('#signInTopBtn').classList.toggle('hidden',mode!=='guest');if($('#guestSignInSidebarBtn'))$('#guestSignInSidebarBtn').classList.toggle('hidden',mode!=='guest');if($('#profileButton'))$('#profileButton').classList.toggle('hidden',!isAcc);if($('#logoutSidebarBtn'))$('#logoutSidebarBtn').classList.toggle('hidden',!isAcc);if($('#topAvatarBtn'))$('#topAvatarBtn').classList.toggle('hidden',!isAcc)}
function save(){
 if(!state)return;
 if(mode==='guest'){try{localStorage.setItem(STORE,JSON.stringify(state));updateSync('On this device','synced')}catch{toast('Could not save: browser storage is full or unavailable.')}return}
 if(mode==='local-account'&&account?.id){try{_writeLocalWs(account.id,state);updateSync('Saved on device','synced')}catch{toast('Could not save: browser storage is full or unavailable.')}return}
 if(mode!=='cloud')return;
 dirty=true;
 if(syncConflict){updateSync('Sync conflict','error');return}
 updateSync('Saving…','saving');clearTimeout(syncTimer);syncTimer=setTimeout(flush,180);
}
async function flush(){
 if(mode!=='cloud'||!dirty||syncConflict||syncing)return;
 syncing=true;dirty=false;
 const snapshot=JSON.stringify({data:state,revision});
 try{
   const res=await fetch('/api/workspace',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:snapshot,keepalive:snapshot.length<60000});
   const data=await res.json();
   if(!res.ok){
     dirty=true;syncError=data.error||'Could not save';
     if(res.status===409){syncConflict=true;updateSync('Sync conflict','error');toast('Another device updated this workspace. Export your changes before reloading.')}
     else{updateSync('Sync failed','error');toast(syncError)}
   }else{revision=data.revision;syncError='';updateSync(dirty?'Saving…':'Cloud saved',dirty?'saving':'synced')}
 }catch{dirty=true;syncError='No connection. Your changes are still open in this tab.';updateSync('Offline · unsaved','error')}
 finally{syncing=false;if(dirty&&!syncConflict&&!syncError){clearTimeout(syncTimer);syncTimer=setTimeout(flush,120)}}
}
window.addEventListener('online',()=>{if(mode==='cloud'&&dirty&&!syncConflict){syncError='';flush()}else if(mode==='cloud'&&!dirty&&!syncing){pullLatestCloudWorkspace()}});
async function pullLatestCloudWorkspace(){
  if(mode!=='cloud'||dirty||syncing||!ready)return;
  try{
    const r=await fetch('/api/workspace',{cache:'no-store',credentials:'same-origin'});
    if(r.status===401){toast('Session expired. Please sign in again.');signOut();return}
    if(!r.ok)return;
    const cloud=await r.json();
    if(cloud.data&&cloud.revision>revision){
      revision=cloud.revision;
      setState(cloud.data);
      syncConflict=false;syncError='';
      render();
      updateSync('Synced from cloud','synced');
    }
  }catch{}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pullLatestCloudWorkspace()});
window.addEventListener('focus',()=>pullLatestCloudWorkspace());
window.addEventListener('beforeunload',e=>{if(mode==='cloud'&&(dirty||syncing)){e.preventDefault();e.returnValue=''}});
function profileName(){return (state?.profile?.name||account?.name||'Friend').trim()||'Friend'}
function preferredName(){return profileName().split(/\s+/)[0]}
const BRAND_LOGO='<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#c8fa68" fill-rule="evenodd" d="M17 10H50C77 10 92 26 92 50C92 74 77 90 50 90H17Q8 90 8 81V19Q8 10 17 10ZM26 26H49C65 26 74 36 74 49H58V62H42V74H26Z"/></svg>';
function entryBrand(){return '<div class="onboarding-brand"><span class="brand-icon">'+BRAND_LOGO+'</span><strong>DAYVOLT<span class="lime">.</span></strong></div>'}
function entryPage(error='',tab=authTab){
 authTab=tab==='signup'?'signup':'login';
 authError=error;
 mode='entry';ready=false;initialLocal=safeRead();
 $('#app').classList.add('hidden');$('#mobileNav').classList.add('hidden');$('#entry').classList.remove('hidden');
 const isSignup=authTab==='signup';
 $('#entry').innerHTML='<div class="entry-card"><div class="entry-art"><div><div class="brand"><span class="brand-icon">'+BRAND_LOGO+'</span><div>DAYVOLT<span class="lime">.</span><small>CHARGE YOUR DAY</small></div></div><h1>Charge your <span class="lime">day.</span></h1><p>DAYVOLT is a gamified personal growth app that helps you organize your day, build habits, track goals and become a better version of yourself — one small win at a time.</p></div><div class="entry-preview"><div class="entry-preview-row">'+catIcon('study')+' Study session <b>+20 XP</b></div><div class="entry-preview-row">'+catIcon('fitness')+' Workout <b>+20 XP</b></div><div class="entry-preview-row">'+catIcon('selfcare')+' Self-care <b>+20 XP</b></div></div></div><div class="entry-actions"><div><h2>'+(isSignup?'Create your account.':'Welcome back.')+'</h2><p style="margin-top:5px">'+(isSignup?'Track your own habits, goals and XP in a private workspace.':'Sign in to continue your streaks and progress.')+'</p></div><div class="auth-tabs" role="tablist"><button type="button" role="tab" aria-selected="'+(!isSignup)+'" class="auth-tab '+(!isSignup?'active':'')+'" data-auth-tab="login">Sign in</button><button type="button" role="tab" aria-selected="'+isSignup+'" class="auth-tab '+(isSignup?'active':'')+'" data-auth-tab="signup">Create account</button></div><form id="authForm" class="auth-form" data-mode="'+authTab+'">'+(isSignup?'<div><label for="authName">Your name</label><input id="authName" name="name" class="field" required maxlength="80" autocomplete="name" placeholder="Deepjyoti Saha"></div>':'')+'<div><label for="authEmail">Email</label><input id="authEmail" name="email" type="email" class="field" required maxlength="254" autocomplete="email" placeholder="you@example.com"></div><div><label for="authPassword">Password</label><div class="password-wrap"><input id="authPassword" name="password" type="'+(authShowPass?'text':'password')+'" class="field" required minlength="'+(isSignup?'8':'1')+'" maxlength="128" autocomplete="'+(isSignup?'new-password':'current-password')+'" placeholder="'+(isSignup?'At least 8 characters':'Enter your password')+'"><button type="button" class="password-toggle" data-act="toggle-password" aria-label="'+(authShowPass?'Hide password':'Show password')+'">'+(authShowPass?'Hide':'Show')+'</button></div>'+(isSignup?'<span class="auth-field-hint">Use at least 8 characters.</span>':'')+'</div>'+(authError?'<p class="auth-error" role="alert">'+esc(authError)+'</p>':'')+'<button class="btn primary" type="submit" '+(authBusy?'disabled':'')+'>'+(authBusy?(isSignup?'Creating account…':'Signing in…'):(isSignup?'Create account':'Sign in'))+'</button></form><div class="divider-text">or</div><button class="btn outline" data-entry="guest">'+(initialLocal?'Continue as guest on this device':'Try as guest')+'</button><p class="privacy">'+(serverApiAvailable?'Every account is cloud-synced across all your devices. Guest progress stays only in this browser.':'Device-only mode: cloud database is not configured on this server yet, so accounts currently save only in this browser. Add TURSO_DATABASE_URL &amp; TURSO_AUTH_TOKEN in Vercel to enable cross-device sync.')+'</p><p class="brand-credit">Founded by Deepjyoti Saha</p></div></div>';
}
async function loadCloudWorkspace(user,sessionsCount=1,prefs=null){
 account={id:user.id||'',name:user.name||'',email:user.email||'',createdAt:user.createdAt||''};
 activeSessions=sessionsCount||1;
 if(prefs)userPreferences={...userPreferences,...prefs};
 else{try{const pr=await fetch('/api/preferences',{cache:'no-store',credentials:'same-origin'});if(pr.ok){const pd=await pr.json();if(pd.preferences)userPreferences={...userPreferences,...pd.preferences}}}catch{}}
 profileMsg='';profileErr='';emailMsg='';emailErr='';pwMsg='';pwErr='';
 mode='cloud';
 try{localStorage.removeItem(GUEST_FLAG)}catch{}
 dirty=false;syncConflict=false;syncError='';clearTimeout(syncTimer);
 selected=today();filter='all';noteFilter='all';noteQuery='';page=location.hash.startsWith('#arena')?'arena':'today';onboardPacks=new Set();
 const r=await fetch('/api/workspace',{cache:'no-store',credentials:'same-origin'});
 if(!r.ok)throw Error('Could not load your workspace.');
 const cloud=await r.json();
 revision=cloud.revision||0;
 const localFound=findAnyLocalWorkspace();
 initialLocal=localFound?.data||null;
 initialLocalKey=localFound?.key||STORE;
 setState(cloud.data||base(account.name));
 if(state.profile.onboarded){
   enterWorkspace();
   if(initialLocal&&hasMeaningfulData(initialLocal))promptGuestMerge(localFound?.source==='local-account'?localFound.email:'');
 }else onboarding();
}
let initialLocalKey=STORE;
function hasMeaningfulData(ws){return Boolean(ws&&((ws.tasks?.length||0)>0||(ws.notes?.length||0)>0||(ws.goals?.length||0)>0||Object.keys(ws.done||{}).length>0))}
function localMergeWorkspaces(existing,guest){
  const merged=structuredClone(existing);
  const sysIds=new Set(merged.systems.map(s=>s.id)),sysNames=new Set(merged.systems.map(s=>s.name.toLowerCase()));
  for(const s of (guest.systems||[])){if(!sysIds.has(s.id)&&!sysNames.has(s.name.toLowerCase())&&merged.systems.length<30){merged.systems.push({...s});sysIds.add(s.id);sysNames.add(s.name.toLowerCase())}}
  const taskIds=new Set(merged.tasks.map(t=>t.id)),taskFps=new Set(merged.tasks.map(t=>t.title.trim().toLowerCase()+'|'+t.category+'|'+t.start+'|'+(t.repeat?'r':'o')));
  let tasksAdded=0,compAdded=0,notesAdded=0,goalsAdded=0;
  for(const t of (guest.tasks||[])){const fp=t.title.trim().toLowerCase()+'|'+t.category+'|'+t.start+'|'+(t.repeat?'r':'o');if(!taskIds.has(t.id)&&!taskFps.has(fp)){merged.tasks.push({...t});taskIds.add(t.id);taskFps.add(fp);tasksAdded++}}
  for(const [d,logs] of Object.entries(guest.done||{})){merged.done[d]=merged.done[d]||{};const norms=new Set(Object.values(merged.done[d]).map(l=>(l.title||'').trim().toLowerCase()));for(const [tid,l] of Object.entries(logs||{})){const nm=(l.title||'').trim().toLowerCase();if(!merged.done[d][tid]&&!norms.has(nm)){merged.done[d][tid]={...l};norms.add(nm);compAdded++}}}
  const nIds=new Set(merged.notes.map(n=>n.id));for(const n of (guest.notes||[])){if(!nIds.has(n.id)){merged.notes.push({...n});nIds.add(n.id);notesAdded++}}
  const gIds=new Set(merged.goals.map(g=>g.id));for(const g of (guest.goals||[])){if(!gIds.has(g.id)){merged.goals.push({...g});gIds.add(g.id);goalsAdded++}}
  for(const [d,m] of Object.entries(guest.moods||{})){if(!merged.moods[d])merged.moods[d]=m}
  return {merged,stats:{tasksAdded,completionsMerged:compAdded,notesAdded,goalsAdded}};
}
function promptGuestMerge(localEmail=''){
  const label=localEmail?`We found a previous local-device account (<b>${esc(localEmail)}</b>) on this device.`:'We found progress saved on this device.';
  modal('Upload local progress to cloud?','<p class="subtitle">'+label+' Merge it safely into your cloud account so you can access it from any device? Existing items won’t be duplicated or overwritten.</p><div class="modal-actions"><button class="btn outline" type="button" data-act="dismiss-merge">Keep separate</button><button class="btn primary" type="button" data-act="confirm-merge">Upload & merge</button></div>');
}
async function performGuestMerge(){
  if(!initialLocal||!isAccountMode())return;
  if(mode==='cloud'){
    try{
      const res=await fetch('/api/workspace/merge',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({guestData:initialLocal})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok){toast(data.error||'Could not merge local data.');return}
      setState(data.data);revision=data.revision;initialLocal=null;
      try{if(initialLocalKey)localStorage.removeItem(initialLocalKey);localStorage.removeItem(GUEST_FLAG)}catch{}
      closeModal();render();
      const st=data.stats||{};
      toast(`Synced to cloud: ${st.tasksAdded||0} tasks, ${st.completionsMerged||0} wins, ${st.notesAdded||0} notes, ${st.goalsAdded||0} goals.`);
    }catch{toast('Could not reach the server. Your local data is still safe on this device.')}
  }else{
    const {merged,stats}=localMergeWorkspaces(state,initialLocal);
    setState(merged);initialLocal=null;
    try{if(initialLocalKey)localStorage.removeItem(initialLocalKey);localStorage.removeItem(GUEST_FLAG)}catch{}
    save();closeModal();render();
    toast(`Merged: ${stats.tasksAdded} tasks, ${stats.completionsMerged} wins, ${stats.notesAdded} notes, ${stats.goalsAdded} goals.`);
  }
}
async function submitAuth(form){
 if(authBusy)return;
 const v=Object.fromEntries(new FormData(form));
 const isSignup=form.dataset.mode==='signup';
 const email=(v.email||'').trim().toLowerCase();
 const password=v.password||'';
 const name=(v.name||'').trim();
 if(isSignup&&!name){entryPage('Please enter your name.',authTab);return}
 if(!email){entryPage('Please enter your email address.',authTab);return}
 if(isSignup&&password.length<8){entryPage('Password must be at least 8 characters.',authTab);return}
 authBusy=true;
 const btn=form.querySelector('button[type="submit"]');
 if(btn){btn.disabled=true;btn.textContent=isSignup?'Creating account…':'Signing in…'}
 if(!serverApiAvailable){
   try{
     const users=_readLocalUsers();
     if(isSignup){
       if(users.some(u=>u.email===email)){authBusy=false;entryPage('An account with this email already exists.',authTab);if($('#authEmail'))$('#authEmail').value=email;if($('#authName'))$('#authName').value=name;return}
       const user={id:uid(),name,email,passwordHash:await _hashPw(password),createdAt:new Date().toISOString()};
       users.push(user);_writeLocalUsers(users);
       authBusy=false;authShowPass=false;loadLocalAccountWorkspace(user);
       toast('Welcome to DAYVOLT, '+preferredName()+'!');
     }else{
       const user=users.find(u=>u.email===email);
       const ok=user&&await _verifyPw(password,user.passwordHash);
       if(!user||!ok){authBusy=false;entryPage('Invalid email or password.',authTab);if($('#authEmail'))$('#authEmail').value=email;return}
       authBusy=false;authShowPass=false;loadLocalAccountWorkspace(user);
       toast('Signed in as '+preferredName()+'.');
     }
   }catch{
     authBusy=false;entryPage('Could not access browser storage.',authTab);
   }
   return;
 }
 try{
   const res=await fetch(isSignup?'/api/auth/signup':'/api/auth/login',{
     method:'POST',
     credentials:'same-origin',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify(isSignup?{name,email,password}:{email,password}),
   });
   const data=await res.json().catch(()=>({}));
   if(!res.ok){
     authBusy=false;
     entryPage(data.error||'Authentication failed. Please try again.',authTab);
     const emailEl=$('#authEmail');if(emailEl)emailEl.value=email;
     const nameEl=$('#authName');if(nameEl&&isSignup)nameEl.value=name;
     return;
   }
   authBusy=false;authShowPass=false;
   await loadCloudWorkspace(data.user||{name:data.name||name,email});
   toast(isSignup?'Welcome to DAYVOLT, '+preferredName()+'!':'Signed in as '+preferredName()+'.');
 }catch{
   authBusy=false;
   entryPage('Could not reach the server. Please try again.',authTab);
   const emailEl=$('#authEmail');if(emailEl)emailEl.value=email;
   const nameEl=$('#authName');if(nameEl&&isSignup)nameEl.value=name;
 }
}
async function signOut(){
 if(mode==='cloud'&&(dirty||syncing)&&!confirm('You have unsaved changes. Log out anyway?'))return;
 clearTimeout(syncTimer);dirty=false;syncConflict=false;syncError='';
 if(mode==='cloud'){try{await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'})}catch{}}
 try{localStorage.removeItem(GUEST_FLAG);localStorage.removeItem(LOCAL_SESSION_KEY)}catch{}
 account=null;state=null;revision=0;activeSessions=1;selected=today();filter='all';noteFilter='all';noteQuery='';page='today';authShowPass=false;
 closeModal();entryPage('','login');toast('Logged out.');
}
async function logoutOthers(){
 if(mode==='local-account'){toast('Local device accounts only use this browser.');return}
 if(!confirm('Log out of all other devices and browsers? Your current session will stay signed in.'))return;
 try{
   const res=await fetch('/api/auth/logout-all',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({includeCurrent:false})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok){toast(data.error||'Could not log out other sessions.');return}
   activeSessions=1;
   render();
   toast(data.revokedCount?'Signed out '+data.revokedCount+' other session'+(data.revokedCount===1?'':'s')+'.':'No other active sessions found.');
 }catch{toast('Could not reach the server. Please try again.')}
}
async function refreshSessionMeta(){
 if(mode!=='cloud')return;
 try{
   const res=await fetch('/api/session',{cache:'no-store',credentials:'same-origin'});
   if(!res.ok)return;
   const data=await res.json();
   if(data.authenticated){
     account={...account,...data.user};
     activeSessions=Number(data.activeSessions||1);
     if(page==='profile')render();
   }
 }catch{}
}
function templateCard(p,selected=false,onboarding=false){return '<button type="button" class="template-card '+(selected?'selected':'')+'" data-'+(onboarding?'onboard-pack':'template-pack')+'="'+p.id+'"><div class="template-head">'+catIcon(p.category)+'<span class="template-label">'+(onboarding?(selected?'Selected':'Select'):'+ Add')+'</span></div><strong>'+p.title+'</strong><p>'+p.desc+'</p></button>'}
function onboarding(){
 ready=false;$('#app').classList.add('hidden');$('#mobileNav').classList.add('hidden');$('#entry').classList.remove('hidden');
 let name=state.profile.name||account?.name||'';
 $('#entry').innerHTML='<div class="onboarding">'+entryBrand()+'<h1>Design your daily life.</h1><p class="subtitle">Pick what matters to you. These are optional starter packs — everything can be changed later.</p><div class="panel"><form id="onboardForm"><label for="onboardName">What should we call you?</label><input id="onboardName" name="name" class="field" required maxlength="80" placeholder="Your first name" value="'+esc(name)+'" style="margin-top:7px"><div class="panel-head section-gap"><div><h2>Choose your focus areas</h2><p>Tap as many or as few as you like.</p></div></div><div class="template-grid" id="onboardPacks">'+TEMPLATE_PACKS.map(p=>templateCard(p,onboardPacks.has(p.id),true)).join('')+'</div><div class="onboarding-footer"><span class="sub" id="selectedPacks">'+onboardPacks.size+' packs selected. You can start empty, too.</span><button class="btn primary" type="submit">Create my workspace</button></div></form>'+(isAccountMode()&&initialLocal?'<div class="setting-line section-gap"><h3>Already tracked here?</h3><p class="subtitle">Your previous guest workspace is still on this device. Import it into this account only if it belongs to you.</p><button class="btn outline" data-entry="import-local" style="margin-top:12px">Merge my guest progress</button></div>':'')+'</div></div>';
}
function enterWorkspace(){ready=true;$('#entry').classList.add('hidden');$('#app').classList.remove('hidden');$('#mobileNav').classList.remove('hidden');render();updateSync(mode==='cloud'?(dirty?'Saving…':'Cloud saved'):'Saved on device',dirty?'saving':'synced');setTimeout(()=>launchTour(false),550)}
function startGuest(){account=null;mode='guest';try{localStorage.setItem(GUEST_FLAG,'yes');localStorage.removeItem(LOCAL_SESSION_KEY)}catch{};setState(initialLocal||base(''));if(initialLocal){state.profile.onboarded=true;enterWorkspace()}else onboarding()}
async function boot(){
 initialLocal=safeRead();
 try{
   const res=await fetch('/api/session',{cache:'no-store',credentials:'same-origin'});
   const ct=res.headers.get('content-type')||'';
   if(!res.ok||!ct.includes('application/json'))throw Error('NO_API');
   const session=await res.json();
   if(typeof session.authenticated!=='boolean')throw Error('NO_API');
   serverApiAvailable=true;
   if(session.authenticated){
     await loadCloudWorkspace(session.user||{name:session.name||''},session.activeSessions||1,session.preferences||null);
   }else{
     let guest=false;try{guest=localStorage.getItem(GUEST_FLAG)==='yes'}catch{}
     if(guest&&initialLocal)startGuest();else entryPage();
   }
 }catch{
   serverApiAvailable=false;
   const localSess=_readLocalSession();
   const localUser=localSess?_readLocalUsers().find(u=>u.id===localSess.userId):null;
   if(localUser){loadLocalAccountWorkspace(localUser);return}
   let guest=false;try{guest=localStorage.getItem(GUEST_FLAG)==='yes'}catch{}
   if(guest&&initialLocal)startGuest();else entryPage();
 }
}
function addPack(id){let p=TEMPLATE_PACKS.find(x=>x.id===id);if(!p)return 0;let count=0;p.tasks.forEach(([title,minutes,time])=>{if(state.tasks.some(t=>t.repeat&&t.title.toLowerCase()===title.toLowerCase()&&t.category===p.category))return;state.tasks.push({id:uid(),title,category:p.category,minutes,time,repeat:true,days:[0,1,2,3,4,5,6],start:today()});count++});return count}
function repeatText(t){if(!t.repeat)return 'Once';let days=t.days;if(!Array.isArray(days)||days.length===7)return 'Daily';if(days.length===5&&[1,2,3,4,5].every(d=>days.includes(d)))return 'Weekdays';if(days.length===2&&[0,6].every(d=>days.includes(d)))return 'Weekends';return [1,2,3,4,5,6,0].filter(d=>days.includes(d)).map(d=>DAY_NAMES[d]).join(', ')}
function weekPicker(days){return '<div class="week-picker">'+[1,2,3,4,5,6,0].map(d=>'<label><input type="checkbox" name="days" value="'+d+'" '+(days.includes(d)?'checked':'')+'><span>'+DAY_NAMES[d]+'</span></label>').join('')+'</div>'}
function weekMode(t){if(!t.repeat)return 'once';if(!t.days||t.days.length===7)return 'daily';if(t.days.length===5&&[1,2,3,4,5].every(d=>t.days.includes(d)))return 'weekdays';if(t.days.length===2&&[0,6].every(d=>t.days.includes(d)))return 'weekends';return 'custom'}
let selected=today(),page='today',filter='all',noteFilter='all',noteQuery='',progressDays=7;
const names={today:'Today',schedule:'Schedule',routine:'My routine',progress:'Progress',goals:'Goals',notes:'Notes',focus:'Focus zone',arena:'VOLT Arena',profile:'Profile'};
const getTasks=d=>state.tasks.filter(t=>t.repeat?t.start<=d&&!((t.end||'9999-12-31')<d)&&(!Array.isArray(t.days)||t.days.includes(dateFrom(d).getDay())):t.start===d).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99'));
const logs=d=>state.done[d]||{};
const completed=d=>Object.values(logs(d));
const xpFor=d=>completed(d).length*20;
const allDates=()=>Object.keys(state.done).filter(d=>completed(d).length).sort();
const totalXP=()=>allDates().reduce((a,d)=>a+xpFor(d),0);
const activeDays=(n=7,end=today())=>Array.from({length:n},(_,i)=>shift(end,-i)).filter(d=>completed(d).length>0).length;
function streak(){let d=completed(today()).length?today():shift(today(),-1),n=0;while(completed(d).length){n++;d=shift(d,-1)}return n}
function bestStreak(){let a=allDates(),max=0,cur=0,last='';a.forEach(d=>{cur=last&&shift(last,1)===d?cur+1:1;max=Math.max(max,cur);last=d});return max}
const minutesFor=d=>completed(d).reduce((n,l)=>n+(Number(l.minutes)||0),0);
const fmtMinutes=n=>n>=60?Math.floor(n/60)+'h '+(n%60?n%60+'m':''):n+'m';
function stat(label,value,foot,ico,color){return '<div class="stat"><div class="stat-top"><span class="stat-icon" style="--c:'+color+'">'+icon(ico)+'</span>'+label+'</div><div class="stat-value">'+value+'</div><div class="stat-foot">'+foot+'</div></div>'}
function categoryTag(id){let c=cat(id);return '<span class="category-tag" style="--c:'+c.color+'">'+esc(c.name)+'</span>'}
function catIcon(id){let c=cat(id);return '<div class="cat-icon" style="--c:'+c.color+'">'+icon(c.icon)+'</div>'}
function renderIcons(){$$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))}
function toast(msg){let el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(window.toastTimeout);window.toastTimeout=setTimeout(()=>el.classList.remove('show'),2700)}
function goto(p,f='all'){if(p==='profile'&&!isAccountMode()){entryPage('','login');toast('Sign in to manage your personal profile.');return}page=names[p]?p:'today';filter=f;if(!location.hash.startsWith('#'+page))location.hash=page;render();window.scrollTo({top:0,behavior:'instant'})}
function heading(title,sub,actions=''){return '<div class="page-heading"><div><div class="eyebrow">'+dateFmt(today(),{weekday:'long',month:'long',day:'numeric'})+'</div><h1>'+title+'</h1><p class="subtitle">'+sub+'</p></div>'+actions+'</div>'}
function dateControls(){return '<div class="date-controls"><button class="icon-btn" data-act="date-prev" aria-label="Previous day">'+icon('left')+'</button><button class="date-text plain-button" data-act="date-today" title="Jump to today">'+(selected===today()?'Today':dateFmt(selected,{weekday:'short',month:'short',day:'numeric'}))+'</button><button class="icon-btn" data-act="date-next" aria-label="Next day">'+icon('right')+'</button></div>'}
function weekStrip(){let day=dateFrom(selected),monday=shift(selected,-((day.getDay()+6)%7));return '<div class="day-strip">'+Array.from({length:7},(_,i)=>{let d=shift(monday,i);return '<button class="day '+(d===selected?'active ':'')+(completed(d).length?'has-win':'')+'" data-date="'+d+'"><span>'+dateFmt(d,{weekday:'short'})+'</span><b>'+dateFrom(d).getDate()+'</b><i></i></button>'}).join('')+'</div>'}
function filters(current=filter,prefix='task'){return '<div class="filters"><button class="chip '+(current==='all'?'active':'')+'" data-'+prefix+'-filter="all">All</button>'+CATS.map(c=>'<button class="chip '+(current===c.id?'active':'')+'" data-'+prefix+'-filter="'+esc(c.id)+'"><span style="background:'+c.color+';width:7px;height:7px;border-radius:50%"></span>'+esc(c.name)+'</button>').join('')+'</div>'}
function taskRow(t){let l=logs(selected)[t.id],done=!!l;return '<div class="task-row '+(done?'done':'')+'"><button class="check" data-task-toggle="'+esc(t.id)+'" aria-label="'+(done?'Undo ':'Complete ')+esc(t.title)+'" '+(selected>today()?'disabled':'')+'>'+icon('check')+'</button><div class="task-main"><div class="task-title">'+esc(t.title)+'</div><div class="task-detail">'+categoryTag(t.category)+'<span>'+timeFmt(t.time)+'</span>'+((done?l.minutes:t.minutes)?'<span>'+fmtMinutes(Number(done?l.minutes:t.minutes))+(done?' logged':'')+'</span>':'')+(t.repeat?'<span>↻ '+esc(repeatText(t))+'</span>':'')+'</div></div><span class="xp">'+(done?'+20 XP':'20 XP')+'</span><button class="task-menu" data-task-edit="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'">···</button></div>'}
function taskPanel(isSchedule=false){let tasks=getTasks(selected),visible=tasks.filter(t=>filter==='all'||t.category===filter);return '<div class="panel quests-panel"><div class="panel-head"><div><h2>'+(isSchedule?'Your schedule':'Daily quests')+'</h2><p>'+tasks.filter(t=>logs(selected)[t.id]).length+' of '+tasks.length+' completed</p></div><button class="btn small outline" data-act="add-task">'+icon('plus')+' Add task</button></div>'+weekStrip()+filters()+'<div>'+ (visible.length?visible.map(taskRow).join(''):'<div class="empty"><b>Nothing planned here.</b>Add a task or log a win.</div>')+'</div></div>'}
function capturePanel(){return '<div class="panel capture"><div class="panel-head"><div style="display:flex;gap:10px;align-items:center"><div class="capture-icon">'+icon('sparkle')+'</div><div><h2>Brain dump</h2><p>Multi-activity quick logger.</p></div></div><span class="parser-tag">Rule-based</span></div><textarea id="quickInput" aria-label="Write a quick log" placeholder="Studied Python for 2 hours, workout 45 min and skincare..."></textarea><div class="capture-action"><button class="btn primary" data-act="parse-log">'+icon('bolt')+' Review wins</button><button class="btn outline voice-btn" data-act="voice-quick" aria-label="Voice input" title="Voice to text">🎤</button><button class="btn outline" data-act="capture-note">'+icon('note')+'</button></div><p class="capture-hint">One sentence, multiple wins. You confirm before XP is saved.</p></div>'}
function vibes(){let list=[['low','🌙','Slow day'],['normal','🌤️','Balanced'],['high','⚡','Locked in']],v=state.moods[selected];return '<div class="panel"><div class="panel-head"><div><h2>Energy check</h2><p>Meet yourself where you are.</p></div></div><div class="vibe-options">'+list.map(([id,emoji,label])=>'<button data-vibe="'+id+'" class="vibe '+(v===id?'active':'')+'"><span>'+emoji+'</span>'+label+'</button>').join('')+'</div><p class="vibe-note">'+(v==='low'?'Minimum mode: pick one small win. Rest counts, too.':v==='high'?'Use your energy on the priority that matters most.':v==='normal'?'Make steady progress without overloading the day.':'Optional check-in — no score for your mood.')+'</p></div>'}
function systemPanel(days=1){let ds=Array.from({length:days},(_,i)=>shift(selected,-i));return '<div class="panel"><div class="panel-head"><div><h2>Life systems</h2><p>'+ (days===1?'Your balance today':'Completed actions in the last '+days+' days')+'</p></div><button class="plain-button" data-page="progress">View progress</button></div><div class="category-list">'+CATS.map(c=>{let count=ds.reduce((a,d)=>a+getTasks(d).filter(t=>t.category===c.id).length,0),done=ds.reduce((a,d)=>a+completed(d).filter(l=>l.category===c.id).length,0),pct=count?Math.min(100,Math.round(done/count*100)):0;return '<div class="cat-row">'+catIcon(c.id)+'<div><div class="cat-label">'+esc(c.name)+'</div><div class="bar" style="--c:'+c.color+'"><div style="width:'+pct+'%"></div></div></div><span class="cat-percent">'+done+'/'+count+'</span></div>'}).join('')+'</div></div>'}
function todayPage(){let tasks=getTasks(selected),done=tasks.filter(t=>logs(selected)[t.id]).length,percent=tasks.length?Math.round(done/tasks.length*100):0,level=1+Math.floor(totalXP()/200),m=state.moods[selected],title=selected===today()?'Hey, '+esc(preferredName())+'! ✦':dateFmt(selected,{weekday:'long'})+' replay';let wins=activeDays();let easiest=tasks.filter(t=>!logs(selected)[t.id]).sort((a,b)=>(a.minutes||5)-(b.minutes||5))[0];return heading(title,selected===today()?'Let’s make today count. Small wins, big energy.':'Explore your plan and wins for this day.',dateControls())+
'<div class="hero"><div class="hero-copy"><span class="pill">'+icon('bolt')+' LEVEL '+level+' · '+(level===1?'The Starter':'Momentum builder')+'</span><h2>'+(percent===100&&tasks.length?'You showed up.':'Become 1% better.')+'</h2><p>'+(m==='low'?(easiest?'One small win: '+esc(easiest.title)+'. That’s enough to build momentum.':'You have no quests left. Take a breath.'):done?'Every action counts. Keep building your story.':'Focus on what you can do today, not everything at once.')+'</p><div class="hero-meta"><div><strong>'+totalXP()+' XP</strong> <span>total earned</span></div><div><strong>'+wins+'/7</strong> <span>active days</span></div></div></div><div class="ring-block"><div class="ring" style="--pct:'+percent+'%"><div class="ring-inner"><strong>'+percent+'%</strong><small>DAILY QUESTS</small></div></div><div class="ring-caption">'+done+' of '+tasks.length+' wins logged</div></div></div>'+
'<div class="stats">'+stat('Day streak',streak()+' <span style="font-size:15px">'+(streak()===1?'day':'days')+'</span>','Best: '+bestStreak()+' '+(bestStreak()===1?'day':'days'),'flame','#ffc391')+stat('Momentum',wins+'/7','Active days this week','bolt','#c8fa68')+stat('Time logged',fmtMinutes(minutesFor(selected)),'Across completed actions','clock','#b7a3ff')+stat('Total wins',allDates().reduce((a,d)=>a+completed(d).length,0),'Progress never resets','trophy','#ffa6c9')+'</div><div class="two-col"><div class="stack">'+(state.tasks.length?'':'<div class="new-user-hint"><div><b>Make your first routine.</b><p>Add your own habits or use a starter pack.</p></div><button class="btn primary small" data-page="routine">Customize</button></div>')+taskPanel()+systemPanel()+'</div><div class="stack">'+capturePanel()+vibes()+'<div class="panel"><div class="panel-head"><div><h2>Focus zone</h2><p>Make time for your big goals.</p></div><span class="capture-icon">'+icon('timer')+'</span></div><button class="btn primary" style="width:100%" data-page="focus">'+icon('play')+' Start a focus session</button></div>'+recentNotes()+'</div></div>'}
function recentNotes(){let notes=state.notes.filter(n=>n.date===selected).slice(0,2);return '<div class="panel"><div class="panel-head"><h2>Quick notes</h2><button class="plain-button" data-act="add-note">+ New</button></div>'+(notes.length?notes.map(n=>'<div class="task-row"><div class="task-main"><div class="task-title">'+esc(n.title)+'</div><div class="task-detail">'+esc(n.body.slice(0,65))+'</div></div><button class="task-menu" data-note-edit="'+esc(n.id)+'" aria-label="Open note">···</button></div>').join(''):'<p class="subtitle">No notes for this day yet.</p>')+'<button class="plain-button" style="margin-top:10px" data-page="notes">All notes</button></div>'}
function routinePage(){
 let recurring=state.tasks.filter(t=>t.repeat).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99'));
 let upcoming=state.tasks.filter(t=>!t.repeat&&t.start>=today()&&!logs(t.start)[t.id]).sort((a,b)=>a.start.localeCompare(b.start));
 const row=t=>'<div class="routine-row">'+catIcon(t.category)+'<div class="task-main"><div class="task-title">'+esc(t.title)+'</div><div class="task-detail">'+categoryTag(t.category)+'<span>'+esc(repeatText(t))+'</span><span>'+esc(timeFmt(t.time))+'</span>'+(t.minutes?'<span>'+fmtMinutes(t.minutes)+'</span>':'')+(!t.repeat?'<span>'+dateFmt(t.start)+'</span>':'')+'</div></div><button class="icon-btn" data-task-edit="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'">'+icon('edit')+'</button></div>';
 return heading('Make it yours.','Build a routine around your real life.')+'<div class="routine-hero"><div><h2>Your routine, your rules.</h2><p>Create habits once, choose the days they repeat, and they appear automatically on your schedule.</p></div><div class="routine-actions"><button class="btn primary" data-act="add-routine">'+icon('plus')+' Add habit</button><button class="btn outline" data-act="bulk-tasks">'+icon('note')+' Bulk add</button></div></div><div class="routine-grid"><div class="stack"><div class="panel"><div class="panel-head"><div><h2>Recurring habits</h2><p>'+recurring.length+' active habits</p></div><button class="plain-button" data-act="add-routine">+ New</button></div>'+(recurring.length?recurring.map(row).join(''):'<div class="empty"><b>Start with one small habit.</b>Pick a starter pack or add your own.</div>')+'</div><div class="panel"><div class="panel-head"><h2>Upcoming one-time tasks</h2><button class="plain-button" data-act="add-task">+ New</button></div>'+(upcoming.length?upcoming.map(row).join(''):'<div class="empty">No upcoming one-time tasks.</div>')+'</div><div class="panel"><div class="panel-head"><div><h2>Starter packs</h2><p>Add a ready-made routine in one tap.</p></div></div><div class="template-grid">'+TEMPLATE_PACKS.map(p=>templateCard(p)).join('')+'</div></div></div><div class="stack"><div class="panel"><div class="panel-head"><div><h2>Your life systems</h2><p>Organize tasks however you like.</p></div><button class="btn small outline" data-act="add-system">'+icon('plus')+' New</button></div>'+CATS.map(c=>'<div class="system-item">'+catIcon(c.id)+'<b>'+esc(c.name)+'</b><button class="icon-btn" data-system-edit="'+esc(c.id)+'" aria-label="Edit '+esc(c.name)+'">'+icon('edit')+'</button></div>').join('')+'</div><div class="panel"><div class="panel-head"><div><h2>Your profile</h2><p>'+esc(profileName())+'</p></div><button class="btn small outline" data-act="edit-profile">'+icon('edit')+' Edit</button></div><p class="subtitle">'+(mode==='cloud'?'Signed in. Your routine follows your account.':'Guest workspace. Sign in to keep your data across devices.')+'</p></div></div></div>'
}
function bulkForm(){modal('Add your tasks in seconds','<form id="bulkForm"><p class="subtitle">Paste a list. Each line becomes a separate task.</p><label>Tasks (one per line)</label><textarea class="field" name="titles" required maxlength="5000" placeholder="Study Python\nWalk for 30 minutes\nPlan tomorrow"></textarea><label>Life system</label><select class="field" name="category">'+options(filter==='all'?CATS[0].id:filter)+'</select><label>Start date</label><input type="date" class="field" name="start" required value="'+today()+'"><label>Repeat</label><select class="field" name="repeatMode" data-repeat-select><option value="daily">Every day</option><option value="weekdays">Weekdays</option><option value="weekends">Weekends</option><option value="once">One time</option><option value="custom">Custom days</option></select><div class="custom-days hidden" style="margin-top:11px">'+weekPicker([1,2,3,4,5])+'</div><div class="modal-actions"><button class="btn primary" type="submit">Create tasks</button></div></form>')}
function systemForm(c){let editing=!!c;c=c||{name:'',color:'#b7a3ff',icon:'sparkle'};modal(editing?'Edit life system':'Create a life system','<form id="systemForm" data-id="'+(editing?esc(c.id):'')+'"><label>Name</label><input name="name" class="field" required maxlength="32" placeholder="e.g. Side hustle" value="'+esc(c.name)+'"><label>Color</label><input name="color" class="field" type="color" value="'+esc(c.color)+'" style="height:48px"><label>Icon</label><select name="icon" class="field">'+[['sparkle','Sparkle'],['book','Book'],['dumbbell','Fitness'],['brief','Work'],['heart','Heart'],['target','Target'],['bolt','Energy'],['note','Journal']].map(([i,n])=>'<option value="'+i+'" '+(i===c.icon?'selected':'')+'>'+n+'</option>').join('')+'</select><div class="modal-actions">'+(editing&&!DEFAULT_SYSTEMS.some(x=>x.id===c.id)?'<button class="btn danger" type="button" data-system-delete="'+esc(c.id)+'">Delete</button>':'')+'<button class="btn primary" type="submit">Save system</button></div></form>')}
function profileForm(){modal('Your profile','<form id="profileForm"><label>Display name</label><input name="name" class="field" required maxlength="80" value="'+esc(profileName())+'"><div class="modal-actions"><button class="btn primary" type="submit">Save name</button></div></form>')}
function getRepeat(form,v){let mode=v.repeatMode;let days=mode==='custom'?new FormData(form).getAll('days').map(Number):mode==='weekdays'?[1,2,3,4,5]:mode==='weekends'?[0,6]:[0,1,2,3,4,5,6];if(mode==='custom'&&!days.length){toast('Choose at least one repeat day.');return null}return {repeat:mode!=='once',days:mode==='once'?undefined:days}}
function profileRender(){const p=profileName(),initial=p[0]?.toUpperCase()||'D',col=state?.profile?.avatarColor||'#b7a3ff';$('#profileName').textContent=p;$('#profileAvatar').textContent=initial;$('#profileAvatar').style.setProperty('--avatar-bg',col);if($('#topAvatarText')){$('#topAvatarText').textContent=initial;$('#topAvatarBtn').style.setProperty('--avatar-bg',col)}}
function memberSinceText(){if(!account?.createdAt)return '';const d=new Date(account.createdAt);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-IN',{month:'short',day:'numeric',year:'numeric'})}
function profilePage(){
 const p=profileName(),bio=state?.profile?.bio||'',col=state?.profile?.avatarColor||'#b7a3ff',level=1+Math.floor(totalXP()/200),wins=allDates().reduce((a,d)=>a+completed(d).length,0),since=memberSinceText();
 return heading('Your profile','Manage your identity, account security, and active sessions.',isAccountMode()?'<button class="btn danger" type="button" data-act="sign-out">'+icon('logout')+' Log out</button>':'<button class="btn primary" type="button" data-act="open-auth">Sign in / Create account</button>')
 +'<div class="profile-hero"><div class="profile-hero-main"><div class="profile-avatar-lg" style="--avatar-bg:'+esc(col)+'">'+esc(p[0]?.toUpperCase()||'D')+'</div><div class="profile-hero-meta"><h2>'+esc(p)+'</h2><p>'+(isAccountMode()?esc(account?.email||''):'Guest workspace · stored on this device')+'</p>'+(bio?'<p class="profile-bio-line">'+esc(bio)+'</p>':'')+'<div class="profile-badges"><span class="pill">'+icon('bolt')+' LEVEL '+level+'</span>'+(since?'<span class="pill">Member since '+esc(since)+'</span>':'')+'<span class="pill">'+(mode==='cloud'?'Synced account':mode==='local-account'?'Local account (this device)':'Guest mode')+'</span></div></div></div><div class="profile-hero-actions"><button class="btn small outline" type="button" data-act="export">'+icon('download')+' Export Center</button>'+(isAccountMode()?'<button class="btn small outline" type="button" data-act="sign-out">'+icon('logout')+' Log out</button>':'')+'</div></div>'
 +'<div class="profile-stats">'+stat('Total XP',totalXP(),'Level '+level,'trophy','#c8fa68')+stat('Current streak',streak()+' <span style="font-size:15px">'+(streak()===1?'day':'days')+'</span>','Best: '+bestStreak()+' days','flame','#ffc391')+stat('Total wins',wins,'All-time completed','check','#b7a3ff')+stat('Active days',activeDays(30)+'/30','Last 30 days','bolt','#ffa6c9')+'</div>'
 +'<div class="profile-grid"><div class="stack">'
 +'<div class="panel"><div class="panel-head"><div><h2>Profile details</h2><p>Update how you appear in DAYVOLT.</p></div></div><form id="profileManageForm" class="auth-form"><div><label for="pfName">Display name</label><input id="pfName" name="name" class="field" required maxlength="80" value="'+esc(p)+'"></div><div><label for="pfBio">Short bio / motto (optional)</label><textarea id="pfBio" name="bio" class="field" maxlength="200" style="min-height:78px" placeholder="e.g. Charging every day, one win at a time.">'+esc(bio)+'</textarea></div><div><label>Avatar color</label><div class="color-swatches">'+AVATAR_COLORS.map(c=>'<button type="button" class="swatch '+(col.toLowerCase()===c.toLowerCase()?'active':'')+'" style="--sw:'+c+'" data-avatar-color="'+c+'" aria-label="Choose color '+c+'"></button>').join('')+'</div><input type="hidden" name="avatarColor" id="pfColor" value="'+esc(col)+'"></div>'+(profileErr?'<p class="auth-error" role="alert">'+esc(profileErr)+'</p>':'')+(profileMsg?'<p class="inline-success" role="status">'+esc(profileMsg)+'</p>':'')+'<div class="modal-actions" style="margin-top:6px"><button class="btn primary" type="submit">Save profile</button></div></form></div>'
 +(isAccountMode()?'<div class="panel"><div class="panel-head"><div><h2>Email address</h2><p>Used to sign in to your personal account.</p></div></div><form id="emailUpdateForm" class="auth-form"><div><label for="pfEmail">Email</label><input id="pfEmail" name="email" type="email" class="field" required maxlength="254" autocomplete="email" value="'+esc(account?.email||'')+'"></div><div><label for="pfEmailPw">Confirm current password</label><input id="pfEmailPw" name="currentPassword" type="password" class="field" required maxlength="128" autocomplete="current-password" placeholder="Required to change email"></div>'+(emailErr?'<p class="auth-error" role="alert">'+esc(emailErr)+'</p>':'')+(emailMsg?'<p class="inline-success" role="status">'+esc(emailMsg)+'</p>':'')+'<div class="modal-actions" style="margin-top:6px"><button class="btn primary" type="submit">Update email</button></div></form></div>':'')
 +'</div><div class="stack">'
 +(isAccountMode()?'<div class="panel"><div class="panel-head"><div><h2>Security & password</h2><p>Keep your account protected.</p></div></div><form id="inlinePwForm" class="auth-form"><div><label for="inCurPw">Current password</label><input id="inCurPw" name="currentPassword" type="password" class="field" required maxlength="128" autocomplete="current-password"></div><div><label for="inNewPw">New password</label><input id="inNewPw" name="newPassword" type="password" class="field" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters"></div><div><label for="inCfmPw">Confirm new password</label><input id="inCfmPw" name="confirmPassword" type="password" class="field" required minlength="8" maxlength="128" autocomplete="new-password"></div>'+(pwErr?'<p class="auth-error" role="alert">'+esc(pwErr)+'</p>':'')+(pwMsg?'<p class="inline-success" role="status">'+esc(pwMsg)+'</p>':'')+'<div class="modal-actions" style="margin-top:6px"><button class="btn primary" type="submit">Update password</button></div></form></div>'
 +'<div class="panel"><div class="panel-head"><div><h2>Sessions & logout</h2><p>'+(mode==='cloud'?'Control where your account stays signed in.':'Your account is saved in this browser on this device.')+'</p></div></div><div class="session-row"><div><b>Current device</b><small>'+activeSessions+' active session'+(activeSessions===1?'':'s')+' on this account</small></div><span class="session-pill">Active now</span></div><div style="display:grid;gap:9px"><button class="btn outline" type="button" data-act="sign-out">'+icon('logout')+' Log out of this device</button>'+(mode==='cloud'?'<button class="btn outline" type="button" data-act="logout-others">Log out all other devices</button>':'')+'</div></div>'
 +'<div class="panel"><div class="panel-head"><div><h2>Danger zone</h2><p>Permanent actions for this account.</p></div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn danger" type="button" data-act="delete-account">Delete account</button><button class="btn outline" type="button" data-act="reset-data">Reset progress</button></div></div>'
 :'<div class="panel"><div class="panel-head"><div><h2>Save your progress to an account</h2><p>Sign up or log in to keep your own separate workspace and password protection.</p></div></div><button class="btn primary" style="width:100%" type="button" data-act="open-auth">Sign in / Create account</button></div>')
 +'</div></div>';
}

function schedulePage(){return heading('Your game plan','Make space for the things that actually matter.',dateControls())+'<div class="schedule-creator"><button class="btn primary" data-page="routine">'+icon('settings')+' Customize my routine</button><button class="btn outline" data-act="bulk-tasks">'+icon('plus')+' Add multiple tasks</button></div><div class="two-col"><div class="stack">'+taskPanel(true)+'</div><div class="stack">'+capturePanel()+vibes()+'</div></div>'}
function activityPanel(){let items=allDates().slice().reverse().flatMap(d=>completed(d).map(l=>({...l,date:d}))).slice(0,20);return '<div class="panel"><div class="panel-head"><div><h2>Recent wins</h2><p>Actual activities you logged</p></div></div>'+ (items.length?items.map(l=>'<div class="task-row">'+catIcon(l.category)+'<div class="task-main"><div class="task-title">'+esc(l.title)+'</div><div class="task-detail">'+dateFmt(l.date)+' · '+cat(l.category).name+(l.minutes?' · '+fmtMinutes(l.minutes):'')+'</div></div><span class="xp">+20 XP</span></div>').join(''):'<div class="empty">Your first win will show up here.</div>')+'</div>'}
function progressPage(){let n=progressDays,dates=Array.from({length:n},(_,i)=>shift(today(),i-n+1)),counts=dates.map(d=>completed(d).length),max=Math.max(1,...counts),activity=dates.filter(d=>completed(d).length).length,all=dates.reduce((a,d)=>a+minutesFor(d),0),savedSelected=selected;selected=today();let systems=systemPanel(n);selected=savedSelected;return heading('Proof of progress','Your journey is bigger than a single streak.','<div class="filters"><button class="chip '+(n===7?'active':'')+'" data-days="7">7 days</button><button class="chip '+(n===30?'active':'')+'" data-days="30">30 days</button></div>')+'<div class="progress-top">'+stat('Active days',activity+'/'+n,'Show up, even for one win','bolt','#c8fa68')+stat('Time logged',fmtMinutes(all),'From completed quests','clock','#b7a3ff')+stat('Lifetime XP',totalXP(),'Level '+(1+Math.floor(totalXP()/200))+' · '+(200-totalXP()%200)+' XP to next level','trophy','#ffa6c9')+'</div><div class="two-col"><div class="stack"><div class="panel"><div class="panel-head"><div><h2>Wins over time</h2><p>Completed actions per day</p></div></div><div class="chart">'+dates.map((d,i)=>'<div class="chart-col" title="'+dateFmt(d)+': '+counts[i]+' wins"><span class="chart-value">'+(n===7?counts[i]:'')+'</span><div class="chart-bar" style="height:'+Math.max(2,counts[i]/max*125)+'px;opacity:'+(counts[i]?1:.25)+'"></div><span class="chart-label">'+(n===7?dateFmt(d,{weekday:'short'}):i%5===0?dateFrom(d).getDate():'')+'</span></div>').join('')+'</div></div><div class="panel"><div class="panel-head"><div><h2>Consistency map</h2><p>Last 28 days · each square is a day</p></div></div><div class="heatmap">'+Array.from({length:28},(_,i)=>{let d=shift(today(),i-27),c=completed(d).length;return '<button class="heat-cell '+(c?'active':'')+'" '+(c?'style="background:rgba(200,250,104,'+Math.min(1,.35+c*.12)+')"':'')+' data-open-date="'+d+'" title="'+dateFmt(d)+': '+c+' wins">'+dateFrom(d).getDate()+'</button>'}).join('')+'</div><div class="goal-meta"><span>Less activity</span><span>More activity</span></div></div>'+activityPanel()+'</div><div class="stack">'+systems+'<div class="panel"><h2>Momentum, not perfection</h2><p class="subtitle">Longest streak: '+bestStreak()+' days. Your total XP and completed actions stay with you even if you miss a day.</p></div></div></div>'}
function goalCurrent(g){if(!g.mode||g.mode==='manual')return g.current;return allDates().filter(d=>d>=(g.since||state.started||today())).reduce((sum,d)=>sum+completed(d).filter(l=>l.category===g.category).reduce((v,l)=>v+(g.mode==='minutes'?Number(l.minutes)||0:1),0),0)}
function goalsPage(){return heading('Your next era','Set goals you can actually move forward.','<button class="btn primary" data-act="add-goal">'+icon('plus')+' New goal</button>')+(state.goals.length?'<div class="goal-grid">'+state.goals.map(g=>{let current=goalCurrent(g),pct=Math.min(100,Math.round(current/g.target*100));return '<div class="goal-card"><div class="goal-title-row">'+catIcon(g.category)+'<div class="task-main">'+esc(g.title)+'</div><button class="task-menu" data-goal-edit="'+esc(g.id)+'" aria-label="Edit goal">···</button></div><p>'+esc(g.description||'Every little step matters.')+'</p><div class="bar" style="--c:'+cat(g.category).color+'"><div style="width:'+pct+'%"></div></div><div class="goal-meta"><b style="color:var(--text)">'+current+' / '+g.target+' '+esc(g.mode==='minutes'?'minutes':g.mode==='wins'?'wins':g.unit)+'</b><span>'+pct+'%</span></div>'+(g.deadline?'<p style="margin-top:7px">Target date: '+dateFmt(g.deadline,{day:'numeric',month:'short',year:'numeric'})+'</p>':'')+'<div class="goal-actions">'+(!g.mode||g.mode==='manual'?'<button class="btn small primary" data-goal-update="'+esc(g.id)+'">'+icon('plus')+' Update progress</button>':'<span class="pill">'+icon('bolt')+' Auto-tracking '+(g.mode==='minutes'?'minutes':'wins')+'</span>')+'</div></div>'}).join('')+'</div>':'<div class="panel empty"><b>No goals yet.</b>Start with something meaningful: finish an ML course, build a project, or maintain a workout routine.<div style="margin-top:15px"><button class="btn primary" data-act="add-goal">'+icon('plus')+' Create your first goal</button></div></div>')}
function notesPage(){let filtered=state.notes.filter(n=>(noteFilter==='all'||n.category===noteFilter)&&(!noteQuery||(n.title+' '+n.body).toLowerCase().includes(noteQuery.toLowerCase())));return heading('The brain dump','Ideas, reflections, study notes and tiny breakthroughs.','<button class="btn primary" data-act="add-note">'+icon('plus')+' New note</button>')+'<div class="panel" style="margin-bottom:15px"><input class="field" id="noteSearch" aria-label="Search notes" placeholder="Search your notes..." value="'+esc(noteQuery)+'"><div style="margin-top:13px">'+filters(noteFilter,'note')+'</div></div><div class="note-grid" id="notesGrid">'+noteCards(filtered)+'</div>'}
function noteCards(notes){return notes.length?notes.map(n=>'<div class="note-card" style="--c:'+cat(n.category).color+'"><div class="note-top">'+categoryTag(n.category)+'<button class="task-menu" data-note-edit="'+esc(n.id)+'" aria-label="Edit note">···</button></div><h3>'+esc(n.title)+'</h3><p>'+esc(n.body)+'</p><div class="goal-meta"><span>'+dateFmt(n.date,{day:'numeric',month:'short',year:'numeric'})+'</span><button class="plain-button" data-note-edit="'+esc(n.id)+'">Open note</button></div></div>').join(''):'<div class="empty" style="grid-column:1/-1"><b>No matching notes</b>Capture an idea or write a reflection.</div>'}
function focusPage(){let t=state.timer;return heading('Lock in.','One thing at a time. Make deep work feel effortless.')+'<div class="panel focus-panel"><span class="pill">'+icon('timer')+' FOCUS SESSION</span><div class="timer-face" id="timerDisplay">'+timerText()+'</div><div class="focus-settings"><button class="chip '+(t.minutes===15?'active':'')+'" data-timer-min="15">15 min</button><button class="chip '+(t.minutes===25?'active':'')+'" data-timer-min="25">25 min</button><button class="chip '+(t.minutes===50?'active':'')+'" data-timer-min="50">50 min</button></div><div style="max-width:350px;margin:20px auto 0;text-align:left"><label class="small-text">Session title</label><input id="focusLabel" class="field" value="'+esc(t.label)+'" '+(t.end?'disabled':'')+'><label class="small-text">Life system</label><select class="field" id="focusCategory" '+(t.end?'disabled':'')+'>'+options(t.category)+'</select></div><div class="focus-controls"><button class="btn primary" data-act="timer-toggle" id="timerToggle">'+icon(t.end?'pause':'play')+(t.end?'Pause':'Start focus')+'</button><button class="btn outline" data-act="timer-reset">'+icon('reset')+' Reset</button>'+(t.remaining<t.minutes*60&&!t.end?'<button class="btn outline" data-act="timer-finish">'+icon('check')+' Log elapsed</button>':'')+'</div><p class="subtitle" style="margin-top:20px">Completed sessions automatically become wins.</p></div>'}
function timerText(){let t=state.timer,r=t.end?Math.max(0,Math.ceil((t.end-Date.now())/1000)):t.remaining;return String(Math.floor(r/60)).padStart(2,'0')+':'+String(r%60).padStart(2,'0')}
function arenaPagePlaceholder(){
  setTimeout(async()=>{
    try{
      const mod=await getArenaMod();
      const html=mod.renderArenaPage({heading,modal,closeModal,toast,isCloud:()=>mode==='cloud',serverApiAvailable});
      const el=$('#content');if(el&&page==='arena'){el.innerHTML=html;renderIcons()}
    }catch{const el=$('#content');if(el&&page==='arena')el.innerHTML='<div class="panel empty"><b>Could not load VOLT Arena</b>Please check your connection and retry.</div>'}
  },0);
  return '<div class="panel"><div class="skeleton-list"><div class="skeleton-row"><div class="skel skel-circle"></div><div class="skel-stack"><div class="skel skel-line"></div><div class="skel skel-line short"></div></div></div></div></div>';
}
function render(){if(!ready||!state)return;profileRender(); $('#breadcrumb').textContent=names[page];$('#topDate').textContent=dateFmt(today(),{weekday:'short',month:'short',day:'numeric'});$$('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));$('#systemNav').innerHTML=CATS.map(c=>'<button class="nav system-nav '+(filter===c.id&&(page==='today'||page==='schedule')?'active':'')+'" data-system="'+esc(c.id)+'"><span class="sys-dot" style="--c:'+c.color+'"></span>'+esc(c.name)+'</button>').join('');$('#content').innerHTML=({today:todayPage,schedule:schedulePage,routine:routinePage,progress:progressPage,goals:goalsPage,notes:notesPage,focus:focusPage,arena:arenaPagePlaceholder,profile:profilePage}[page]||todayPage)();renderIcons()}
function options(selectedId){return CATS.map(c=>'<option value="'+esc(c.id)+'" '+(selectedId===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')}
function modal(title,html){$('#modal').innerHTML='<div class="modal-head"><h2>'+title+'</h2><button class="icon-btn" data-act="close-modal" aria-label="Close dialog">'+icon('close')+'</button></div>'+html;$('#modalBackdrop').classList.remove('hidden');setTimeout(()=>$('#modal').querySelector('input, textarea, select, button')?.focus(),30)}
function closeModal(){$('#modalBackdrop').classList.add('hidden');$('#modal').innerHTML=''}
function taskForm(t,asRoutine=false){let editing=!!t;t=t||{title:'',category:filter==='all'?CATS[0].id:filter,minutes:0,time:'',start:asRoutine?today():selected,repeat:asRoutine};let m=weekMode(t);modal(editing?'Edit quest':asRoutine?'Create a habit':'Add a quest','<form id="taskForm" data-id="'+(editing?esc(t.id):'')+'"><label>Quest title</label><input name="title" class="field" required maxlength="150" placeholder="e.g. Learn RAG basics" value="'+esc(t.title)+'"><label>Life system</label><select class="field" name="category">'+options(t.category)+'</select><div class="form-row"><div><label>Start date</label><input name="start" type="date" class="field" required value="'+esc(t.start)+'"></div><div><label>Time (optional)</label><input name="time" type="time" class="field" value="'+esc(t.time)+'"></div></div><label>Duration in minutes (optional)</label><input name="minutes" type="number" class="field" min="0" max="1440" value="'+(t.minutes||'')+'" placeholder="30"><label>Repeat</label><select class="field" name="repeatMode" data-repeat-select>'+[['once','One time'],['daily','Every day'],['weekdays','Weekdays'],['weekends','Weekends'],['custom','Custom days']].map(([key,label])=>'<option value="'+key+'" '+(m===key?'selected':'')+'>'+label+'</option>').join('')+'</select><div class="custom-days '+(m==='custom'?'':'hidden')+'" style="margin-top:11px">'+weekPicker(t.days||[1,2,3,4,5])+'</div><div class="modal-actions">'+(editing?'<button type="button" class="btn danger" data-task-delete="'+esc(t.id)+'">Delete</button>':'')+'<button type="submit" class="btn primary">Save quest</button></div></form>')}
function noteForm(n,body=''){let editing=!!n;n=n||{title:body.trim().slice(0,55).split('\n')[0],body,category:noteFilter==='all'?'life':noteFilter,date:selected};modal(editing?'Edit note':'New note','<form id="noteForm" data-id="'+(editing?esc(n.id):'')+'"><label>Title</label><input class="field" name="title" maxlength="160" value="'+esc(n.title)+'" placeholder="What’s on your mind?"><label>Life system</label><select name="category" class="field">'+options(n.category)+'</select><label>Note</label><textarea class="field" name="body" required placeholder="Just write...">'+esc(n.body)+'</textarea><label>Date</label><input class="field" type="date" name="date" required value="'+esc(n.date)+'"><div class="modal-actions">'+(editing?'<button type="button" class="btn danger" data-note-delete="'+esc(n.id)+'">Delete</button>':'')+'<button class="btn primary" type="submit">Save note</button></div></form>')}
function goalForm(g){let editing=!!g;g=g||{title:'',description:'',category:'study',current:0,target:10,unit:'sessions',deadline:'',mode:'manual',since:today()};modal(editing?'Edit goal':'New goal','<form id="goalForm" data-id="'+(editing?esc(g.id):'')+'"><label>Goal</label><input class="field" name="title" required maxlength="150" value="'+esc(g.title)+'" placeholder="e.g. Finish my ML course"><label>Why it matters (optional)</label><textarea class="field" name="description" placeholder="What will this change for you?">'+esc(g.description)+'</textarea><label>Life system</label><select class="field" name="category">'+options(g.category)+'</select><label>Tracking method</label><select class="field" name="mode"><option value="manual" '+(!g.mode||g.mode==='manual'?'selected':'')+'>Manual milestone</option><option value="wins" '+(g.mode==='wins'?'selected':'')+'>Automatic: completed wins in this system</option><option value="minutes" '+(g.mode==='minutes'?'selected':'')+'>Automatic: logged minutes in this system</option></select><p class="small-text">Automatic goals use activity from your selected system starting on the goal creation date.</p><div class="form-row"><div><label>Target</label><input name="target" class="field" type="number" required min="1" max="10000000" step="any" value="'+g.target+'"></div><div><label>Unit</label><input name="unit" required class="field" maxlength="30" value="'+esc(g.unit)+'"></div></div><label>Target date (optional)</label><input name="deadline" type="date" class="field" value="'+esc(g.deadline)+'"><div class="modal-actions">'+(editing?'<button type="button" class="btn danger" data-goal-delete="'+esc(g.id)+'">Delete</button>':'')+'<button type="submit" class="btn primary">Save goal</button></div></form>')}
function updateGoal(g){modal('Move your goal forward','<form id="goalUpdateForm" data-id="'+esc(g.id)+'"><p class="subtitle">'+esc(g.title)+'</p><label>Current progress ('+esc(g.unit)+')</label><input name="current" type="number" min="0" max="10000000" step="any" required class="field" value="'+g.current+'"><p class="small-text">Enter your actual total, not the increase.</p><div class="modal-actions"><button class="btn primary" type="submit">Update progress</button></div></form>')}
function logTask(t,d,minutes=t.minutes,label=t.title){state.done[d]??={};state.done[d][t.id]={title:label,category:t.category,minutes:Number(minutes)||0};save()}
function toggleTask(id){let t=state.tasks.find(t=>t.id===id);if(!t||selected>today())return;if(logs(selected)[id]){delete state.done[selected][id];save();toast('Quest marked incomplete.')}else{logTask(t,selected);toast('Quest completed! +20 XP ⚡')}render()}
function makeWin(title,category,minutes,d){let t={id:uid(),title,category,minutes,time:'',repeat:false,start:d};state.tasks.push(t);logTask(t,d,minutes)}
const matchers=[
['selfcare',/skin|face wash|moistur|groom|hair|sunscreen|shower|beard|self.care/i],
['fitness',/gym|workout|lift|walk|run|push.up|cardio|training|yoga|stretch|fitness|steps|dumbbell/i],
['study',/stud(y|ied)|learn|lecture|revision|revis(ed|e)|class|exam|read|course|math|dsa|\bml\b|machine learning|focus|homework/i],
['career',/project|code|coding|github|linkedin|intern|job|portfolio|resume|client|business/i],
['life',/reflect|journal|plan|sleep|clean|meditat|cook|family|friend|water|rest/i]];
function parse(text){return text.split(/[\n;,]+|\s+and\s+/i).map(s=>s.trim()).filter(Boolean).slice(0,20).map(raw=>{let m=raw.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)(?:\s*(\d+)\s*(?:mins?|m))?\b/i),m2=raw.match(/(\d+)\s*(?:minutes?|mins?|m)\b/i);let minutes=m?Math.round(Number(m[1])*60+Number(m[3]||0)):m2?Number(m2[1]):0;let category=(matchers.find(([,r])=>r.test(raw))||['life'])[0];let t=raw.charAt(0).toUpperCase()+raw.slice(1);return {raw,title:t,category,minutes:Math.min(1440,minutes)}})}
let pendingLogs=[];
async function toggleVoiceCapture(targetInputId,btn){
  try{
    const mod=await getBrainMod();
    if(voiceActive&&voiceRec){voiceRec.stop();voiceActive=false;btn?.classList.remove('recording');return}
    if(!mod.isVoiceInputSupported()){toast('Voice input is not supported in this browser. Type your activities instead.');return}
    voiceActive=true;btn?.classList.add('recording');
    toast('Listening… speak your completed activities.');
    voiceRec=mod.startVoiceCapture({
      onResult:(txt)=>{const el=$(targetInputId);if(el)el.value=(el.value?el.value+', ':'')+txt;toast('Captured voice input!')},
      onError:(msg)=>toast(msg),
      onEnd:()=>{voiceActive=false;voiceRec=null;btn?.classList.remove('recording')},
    });
  }catch{voiceActive=false;btn?.classList.remove('recording');toast('Voice input unavailable.')}
}
async function previewLogs(raw){
  if(selected>today()){toast('Select today or a past day to log a completed win.');return}
  if(!raw||!raw.trim()){toast('Write something to log first.');return}
  let mod;
  try{mod=await getBrainMod()}catch{toast('Parser could not load.');return}
  pendingLogs=mod.parseBrainDump(raw,{systems:CATS,dailyTasks:getTasks(selected),completedLogs:logs(selected)});
  if(!pendingLogs.length){toast('Could not detect any activities. Try separating with commas.');return}
  modal('Review detected wins','<p class="subtitle">Smart rule-based parser found <b>'+pendingLogs.length+'</b> item'+(pendingLogs.length===1?'':'s')+' for '+dateFmt(selected)+'. Review before saving — duplicates and uncertain entries start unchecked.</p><form id="logForm">'+pendingLogs.map((l,i)=>'<div class="setting-line"><label class="switch-row"><input type="checkbox" name="include'+i+'" '+(l.includeByDefault?'checked':'')+'> Include this win <span style="margin-left:auto;color:var(--lime);font-size:12px">'+(l.isDuplicate?'0 XP (duplicate)':'+20 XP')+'</span></label><div class="parse-meta">'+(l.matchedTaskTitle?'<span class="parse-badge match">Matches task: '+esc(l.matchedTaskTitle)+'</span>':'')+(l.isDuplicate?'<span class="parse-badge dup">Duplicate</span>':l.uncertain?'<span class="parse-badge warn">Please verify</span>':'<span class="parse-badge">High confidence</span>')+'</div>'+(l.duplicateReason?'<p class="dup-warning">'+esc(l.duplicateReason)+'</p>':'')+'<input aria-label="Win title" name="title'+i+'" required class="field" value="'+esc(l.title)+'"><div class="form-row"><div><label>Life system</label><select class="field" name="category'+i+'">'+options(l.category)+'</select></div><div><label>Minutes</label><input class="field" name="minutes'+i+'" type="number" min="0" max="1440" value="'+l.minutes+'"></div></div></div>').join('')+'<div class="modal-actions"><button class="btn outline" data-act="close-modal" type="button">Cancel</button><button class="btn primary" type="submit">'+icon('check')+' Save confirmed wins</button></div></form>');
}
function quickModal(){modal('Quick log','<p class="subtitle">Capture multiple activities in one sentence (rule-based parser, not AI).</p><label>What did you do?</label><textarea class="field" id="modalQuickInput" placeholder="Studied Python for 2 hours, completed workout for 45 minutes and did skincare."></textarea><div class="capture-action" style="margin-top:8px"><button class="btn outline voice-btn" type="button" data-act="voice-modal">🎤 Voice input</button></div><p class="small-text">Review categories, matched tasks, durations, and duplicates before XP is awarded.</p><div class="modal-actions"><button class="btn outline" data-act="modal-note" type="button">'+icon('note')+' Save as note</button><button class="btn primary" data-act="modal-parse" type="button">'+icon('bolt')+' Review wins</button></div>')}
function exportCenterModal(){
  modal('Data Export Center','<p class="subtitle">Download clean, readable reports or manage advanced backups. Passwords, tokens, and internal keys are never exported.</p><label for="exportRange">Report date range</label><select id="exportRange" class="field" style="max-width:200px"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select><div class="export-cards"><div class="export-card"><span class="export-badge">EXCEL .XLSX</span><h3>Structured Workbook</h3><p>8 worksheets: Summary, Tasks & History, Habits, Goals, Focus Sessions, XP Ledger, Progress, and Notes. Formula-injection safe.</p><button class="btn primary small" type="button" data-act="export-xlsx">'+icon('download')+' Download .xlsx</button></div><div class="export-card"><span class="export-badge purple">PDF REPORT</span><h3>Branded Progress Report</h3><p>DAYVOLT styled report with KPIs, 14-day chart, 28-day heatmap, goal bars, and earned achievements.</p><button class="btn outline small" type="button" data-act="export-pdf">'+icon('download')+' Download .pdf</button></div></div><details class="subtle-details"><summary>Advanced Backup (JSON export & restore)</summary><p class="small-text">For full workspace restore or moving between devices. Imported JSON backups are schema-validated before restoring.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn outline small" type="button" data-act="export-json">'+icon('download')+' Export JSON</button><label class="btn outline small" style="display:inline-flex;cursor:pointer;margin:0"><input id="importFile" type="file" accept="application/json" hidden> Restore JSON backup</label></div></details>');
}
async function runExport(kind){
  try{
    const mod=await getExportMod();
    const rangeDays=Number($('#exportRange')?.value)||30;
    const meta={rangeDays,userName:profileName()};
    if(kind==='xlsx'){
      const bytes=mod.buildXlsxBytes(state,meta);
      mod.triggerDownload(bytes,'dayvolt-data-'+today()+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast('Excel workbook downloaded!');
    }else if(kind==='pdf'){
      const bytes=mod.buildPdfBytes(state,meta);
      mod.triggerDownload(bytes,'dayvolt-report-'+today()+'.pdf','application/pdf');
      toast('PDF progress report downloaded!');
    }else{
      const safe=mod.sanitizeBackupForExport(state);
      mod.triggerDownload(JSON.stringify(safe,null,2),'dayvolt-backup-'+today()+'.json','application/json');
      toast('JSON backup downloaded.');
    }
  }catch(err){console.error(err);toast('Export failed. Please try again.')}
}
function settings(){modal('Settings & data','<div class="setting-line"><div class="panel-head"><div><h3>'+esc(profileName())+'</h3><p>'+(isAccountMode()?'Signed in'+(account?.email?' · '+esc(account.email):''):'Guest on this device')+'</p></div>'+(isAccountMode()?'<button class="btn small outline" data-page="profile">Manage profile</button>':'<button class="btn small primary" type="button" data-act="open-auth">Sign In</button>')+'</div>'+(isAccountMode()?'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small outline" type="button" data-act="change-password">Change password</button><button class="btn small danger" type="button" data-act="sign-out">'+icon('logout')+' Log out</button></div>':'<p class="small-text">Guest progress stays on this device. Sign in or create an account to sync across devices and join VOLT Arena.</p>')+'</div><div class="setting-line"><h3>Data Export Center</h3><p>'+(mode==='cloud'?'Export your cloud progress to Excel (.xlsx), branded PDF report, or advanced JSON backup.':'Export your local progress to Excel (.xlsx), branded PDF report, or advanced JSON backup.')+'</p>'+(mode==='cloud'&&dirty&&!syncConflict?'<button class="btn outline small" data-act="retry-sync">Retry sync</button> ':'')+'<button class="btn primary small" type="button" data-act="export">'+icon('download')+' Open Export Center</button></div><div class="setting-line"><h3>Guided onboarding tour</h3><p>Replay the interactive spotlight walkthrough of every DAYVOLT feature.</p><button class="btn outline small" type="button" data-act="restart-tour">'+icon('sparkle')+' Restart tour</button></div><div class="setting-line"><h3>Customize your routine</h3><p>Create recurring tasks, select specific days, and add custom life systems.</p><button class="btn outline small" data-page="routine">My routine</button></div><div class="setting-line"><h3>Reset data</h3><p>This removes your saved progress, notes and goals from this workspace.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn danger small" data-act="reset-data">Reset everything</button>'+(isAccountMode()?'<button class="btn outline small" type="button" data-act="delete-account">Delete account</button>':'')+'</div></div><div class="setting-line"><p class="brand-credit" style="margin:0">DAYVOLT. — Charge your day. Level up your life. · Founded by Deepjyoti Saha</p></div>')}
async function submitProfileManage(form){
 profileErr='';profileMsg='';
 const v=Object.fromEntries(new FormData(form));
 const nextName=(v.name||'').trim();
 const nextBio=(v.bio||'').trim().slice(0,200);
 const nextColor=/^#[a-fA-F0-9]{6}$/.test(v.avatarColor||'')?v.avatarColor:state.profile.avatarColor;
 if(!nextName){profileErr='Display name cannot be empty.';render();return}
 state.profile.name=nextName;state.profile.bio=nextBio;state.profile.avatarColor=nextColor;
 if(mode==='cloud'){
   try{
     const res=await fetch('/api/auth/profile',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:nextName})});
     const data=await res.json().catch(()=>({}));
     if(!res.ok){profileErr=data.error||'Could not update profile.';render();return}
     account={...account,...data.user};
   }catch{profileErr='Could not reach the server. Please try again.';render();return}
 }else if(mode==='local-account'&&account?.id){
   const users=_readLocalUsers();
   const idx=users.findIndex(u=>u.id===account.id);
   if(idx!==-1){users[idx].name=nextName;_writeLocalUsers(users)}
   account.name=nextName;
 }
 save();profileMsg='Profile updated!';render();toast('Profile updated.');
}
async function submitEmailUpdate(form){
 emailErr='';emailMsg='';
 const v=Object.fromEntries(new FormData(form));
 const nextEmail=(v.email||'').trim().toLowerCase();
 if(!nextEmail){emailErr='Please enter a valid email address.';render();return}
 if(mode==='local-account'&&account?.id){
   const users=_readLocalUsers();
   const idx=users.findIndex(u=>u.id===account.id);
   if(idx===-1||!(await _verifyPw(v.currentPassword||'',users[idx].passwordHash))){emailErr='Current password is incorrect.';render();return}
   if(users.some(u=>u.email===nextEmail&&u.id!==account.id)){emailErr='That email address is already registered to another account.';render();return}
   users[idx].email=nextEmail;_writeLocalUsers(users);account.email=nextEmail;
   emailMsg='Email updated to '+account.email+'.';render();toast('Email updated.');return;
 }
 try{
   const res=await fetch('/api/auth/profile',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:nextEmail,currentPassword:v.currentPassword})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok){emailErr=data.error||'Could not update email.';render();return}
   account={...account,...data.user};
   emailMsg='Email updated to '+account.email+'.';render();toast('Email updated.');
 }catch{emailErr='Could not reach the server. Please try again.';render()}
}
async function submitInlinePassword(form){
 pwErr='';pwMsg='';
 const v=Object.fromEntries(new FormData(form));
 if(v.newPassword!==v.confirmPassword){pwErr='New passwords do not match.';render();return}
 if(mode==='local-account'&&account?.id){
   const users=_readLocalUsers();
   const idx=users.findIndex(u=>u.id===account.id);
   if(idx===-1||!(await _verifyPw(v.currentPassword||'',users[idx].passwordHash))){pwErr='Current password is incorrect.';render();return}
   if(v.newPassword===v.currentPassword){pwErr='New password must be different from your current password.';render();return}
   users[idx].passwordHash=await _hashPw(v.newPassword);_writeLocalUsers(users);
   pwMsg='Password updated!';render();toast('Password updated.');return;
 }
 try{
   const res=await fetch('/api/auth/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:v.currentPassword,newPassword:v.newPassword})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok){pwErr=data.error||'Could not update password.';render();return}
   activeSessions=1;pwMsg='Password updated. All other sessions were signed out.';render();toast('Password updated.');
 }catch{pwErr='Could not reach the server. Please try again.';render()}
}
function changePasswordModal(err=''){modal('Change password','<form id="changePasswordForm" class="auth-form"><div><label for="curPw">Current password</label><input id="curPw" name="currentPassword" type="password" class="field" required maxlength="128" autocomplete="current-password"></div><div><label for="newPw">New password</label><input id="newPw" name="newPassword" type="password" class="field" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters"></div><div><label for="cfmPw">Confirm new password</label><input id="cfmPw" name="confirmPassword" type="password" class="field" required minlength="8" maxlength="128" autocomplete="new-password"></div>'+(err?'<p class="auth-error" role="alert">'+esc(err)+'</p>':'')+'<div class="modal-actions"><button class="btn outline" type="button" data-act="close-modal">Cancel</button><button class="btn primary" type="submit">Update password</button></div></form>')}
function deleteAccountModal(err=''){modal('Delete account','<p class="subtitle">This permanently deletes your DAYVOLT account (<b>'+esc(account?.email||'')+'</b>) and all saved progress. This cannot be undone.</p><form id="deleteAccountForm" class="auth-form"><div><label for="delPw">Enter your password to confirm</label><input id="delPw" name="password" type="password" class="field" required maxlength="128" autocomplete="current-password"></div>'+(err?'<p class="auth-error" role="alert">'+esc(err)+'</p>':'')+'<div class="modal-actions"><button class="btn outline" type="button" data-act="close-modal">Cancel</button><button class="btn danger" type="submit">Delete permanently</button></div></form>')}
async function submitChangePassword(form){
 const v=Object.fromEntries(new FormData(form));
 if(v.newPassword!==v.confirmPassword){changePasswordModal('New passwords do not match.');return}
 if(mode==='local-account'&&account?.id){
   const users=_readLocalUsers();
   const idx=users.findIndex(u=>u.id===account.id);
   if(idx===-1||!(await _verifyPw(v.currentPassword||'',users[idx].passwordHash))){changePasswordModal('Current password is incorrect.');return}
   if(v.newPassword===v.currentPassword){changePasswordModal('New password must be different from your current password.');return}
   users[idx].passwordHash=await _hashPw(v.newPassword);_writeLocalUsers(users);
   closeModal();toast('Password updated.');return;
 }
 try{
   const res=await fetch('/api/auth/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:v.currentPassword,newPassword:v.newPassword})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok){changePasswordModal(data.error||'Could not update password.');return}
   closeModal();toast('Password updated. Other sessions were signed out.');
 }catch{changePasswordModal('Could not reach the server. Please try again.')}
}
async function submitDeleteAccount(form){
 const v=Object.fromEntries(new FormData(form));
 if(mode==='local-account'&&account?.id){
   const users=_readLocalUsers();
   const idx=users.findIndex(u=>u.id===account.id);
   if(idx===-1||!(await _verifyPw(v.password||'',users[idx].passwordHash))){deleteAccountModal('Password is incorrect.');return}
   users.splice(idx,1);_writeLocalUsers(users);
   try{localStorage.removeItem(localWsKey(account.id));localStorage.removeItem(LOCAL_SESSION_KEY);localStorage.removeItem(GUEST_FLAG)}catch{}
   account=null;state=null;revision=0;selected=today();filter='all';noteFilter='all';noteQuery='';page='today';authShowPass=false;
   closeModal();entryPage('','signup');toast('Account deleted.');return;
 }
 try{
   const res=await fetch('/api/auth/account',{method:'DELETE',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:v.password})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok){deleteAccountModal(data.error||'Could not delete account.');return}
   clearTimeout(syncTimer);dirty=false;syncConflict=false;syncError='';
   try{localStorage.removeItem(GUEST_FLAG)}catch{}
   account=null;state=null;revision=0;selected=today();filter='all';noteFilter='all';noteQuery='';page='today';authShowPass=false;
   closeModal();entryPage('','signup');toast('Account deleted.');
 }catch{deleteAccountModal('Could not reach the server. Please try again.')}
}
function exportData(){exportCenterModal()}
function validateBackup(x){return x&&Array.isArray(x.tasks)&&Array.isArray(x.notes)&&Array.isArray(x.goals)&&x.done&&typeof x.done==='object'&&x.moods&&typeof x.moods==='object'&&x.timer&&Number.isFinite(x.timer.minutes)&&Number.isFinite(x.timer.remaining)&&x.tasks.every(t=>typeof t.id==='string'&&typeof t.title==='string'&&typeof t.start==='string')&&x.notes.every(n=>typeof n.title==='string'&&typeof n.body==='string'&&typeof n.date==='string')&&x.goals.every(g=>Number.isFinite(g.target)&&g.target>0&&Number.isFinite(g.current))}
function finishTimer(manual=false){let t=state.timer,seconds=t.end?Math.max(0,Math.ceil((t.end-Date.now())/1000)):t.remaining,elapsed=manual?Math.floor((t.minutes*60-seconds)/60):t.minutes;if(elapsed<1){toast('Focus for at least one minute before logging.');return}state.focusSessions=Array.isArray(state.focusSessions)?state.focusSessions:[];state.focusSessions.unshift({id:uid(),label:t.label||'Focus session',category:t.category,minutes:elapsed,date:today(),createdAt:new Date().toISOString()});makeWin(t.label||'Focus session',t.category,elapsed,today());t.end=null;t.remaining=t.minutes*60;save();toast('Focus session logged! +20 XP ⚡');render()}
function timerReset(){let t=state.timer;t.end=null;t.remaining=t.minutes*60;save();render()}
function timerToggle(){let t=state.timer;if(t.end){t.remaining=Math.max(0,Math.ceil((t.end-Date.now())/1000));t.end=null}else{t.label=$('#focusLabel')?.value.trim()||'Focus session';t.category=$('#focusCategory')?.value||'study';t.end=Date.now()+1000*t.remaining}save();render()}
function confirmModal(title,message,action){modal(title,'<p class="subtitle">'+message+'</p><div class="modal-actions"><button class="btn outline" data-act="close-modal">Cancel</button><button class="btn danger" data-confirm="'+action+'">Confirm</button></div>')}
document.addEventListener('click',e=>{let b=e.target.closest('button, a.brand');if(!b)return;let d=b.dataset;if(arenaMod&&arenaMod.handleArenaClick(e)){return}if(d.authTab){const em=$('#authEmail')?.value||'';const nm=$('#authName')?.value||'';entryPage('',d.authTab);if($('#authEmail'))$('#authEmail').value=em;if($('#authName'))$('#authName').value=nm;return}if(d.act==='toggle-password'){authShowPass=!authShowPass;const p=$('#authPassword');if(p){p.type=authShowPass?'text':'password';b.textContent=authShowPass?'Hide':'Show';b.setAttribute('aria-label',authShowPass?'Hide password':'Show password')}return}if(d.entry){if(d.entry==='guest')startGuest();if(d.entry==='retry')boot();if(d.entry==='import-local'&&initialLocal&&isAccountMode()){performGuestMerge();return}return}if(d.onboardPack){const id=d.onboardPack;if(onboardPacks.has(id))onboardPacks.delete(id);else onboardPacks.add(id);$('#onboardPacks').innerHTML=TEMPLATE_PACKS.map(p=>templateCard(p,onboardPacks.has(p.id),true)).join('');$('#selectedPacks').textContent=onboardPacks.size+' packs selected. You can start empty, too.';return}if(!ready)return;if(d.templatePack){let count=addPack(d.templatePack);save();render();toast(count?count+' habits added to your routine.':'You already have this pack.');return}if(d.systemEdit){systemForm(CATS.find(c=>c.id===d.systemEdit));return}if(d.systemDelete){if(state.tasks.some(t=>t.category===d.systemDelete)||state.goals.some(g=>g.category===d.systemDelete)||state.notes.some(n=>n.category===d.systemDelete)||allDates().some(date=>completed(date).some(l=>l.category===d.systemDelete))){toast('Move existing tasks, goals and notes to another system first.');return}confirmModal('Delete this system?','This removes the unused custom life system.','system:'+d.systemDelete);return}if(b.classList.contains('brand')){e.preventDefault();goto('today');return}if(d.avatarColor){$('#pfColor').value=d.avatarColor;$$('.swatch').forEach(s=>s.classList.toggle('active',s.dataset.avatarColor===d.avatarColor));const av=$('.profile-avatar-lg');if(av)av.style.setProperty('--avatar-bg',d.avatarColor);return}if(d.page){closeModal();if(d.page==='profile'){profileMsg='';profileErr='';emailMsg='';emailErr='';pwMsg='';pwErr='';refreshSessionMeta()}goto(d.page);return}if(d.system){goto('schedule',d.system);return}if(d.date){selected=d.date;render();return}if(d.openDate){selected=d.openDate;goto('today');return}if(d.taskFilter){filter=d.taskFilter;render();return}if(d.noteFilter){noteFilter=d.noteFilter;render();return}if(d.days){progressDays=Number(d.days);render();return}if(d.taskToggle){toggleTask(d.taskToggle);return}if(d.taskEdit){taskForm(state.tasks.find(t=>t.id===d.taskEdit));return}if(d.noteEdit){noteForm(state.notes.find(n=>n.id===d.noteEdit));return}if(d.goalEdit){goalForm(state.goals.find(g=>g.id===d.goalEdit));return}if(d.goalUpdate){updateGoal(state.goals.find(g=>g.id===d.goalUpdate));return}if(d.vibe){state.moods[selected]=d.vibe;save();render();return}if(d.taskDelete){confirmModal('Delete this quest?','This removes the quest from your plan. Previously logged wins will be preserved.','task:'+d.taskDelete);return}if(d.noteDelete){confirmModal('Delete this note?','This cannot be undone.','note:'+d.noteDelete);return}if(d.goalDelete){confirmModal('Delete this goal?','This removes the goal and its recorded progress.','goal:'+d.goalDelete);return}if(d.confirm){let [kind,id]=d.confirm.split(':');if(kind==='task')state.tasks=state.tasks.filter(t=>t.id!==id);if(kind==='note')state.notes=state.notes.filter(n=>n.id!==id);if(kind==='goal')state.goals=state.goals.filter(g=>g.id!==id);if(kind==='system'){state.systems=state.systems.filter(c=>c.id!==id);CATS=state.systems;filter='all';noteFilter='all';if(state.timer.category===id)state.timer.category=CATS[0].id}if(kind==='reset'){let name=profileName();setState(base(name));state.profile.onboarded=true;selected=today()}save();closeModal();render();toast('Updated.');return}if(d.timerMin){state.timer.minutes=Number(d.timerMin);timerReset();return}
switch(d.act){case 'date-prev':selected=shift(selected,-1);render();break;case 'date-next':selected=shift(selected,1);render();break;case 'date-today':selected=today();render();break;case 'add-task':taskForm();break;case 'add-routine':taskForm(null,true);break;case 'bulk-tasks':bulkForm();break;case 'add-system':systemForm();break;case 'edit-profile':profileForm();break;case 'retry-sync':syncError='';flush();closeModal();break;case 'change-password':changePasswordModal();break;case 'delete-account':deleteAccountModal();break;case 'logout-others':logoutOthers();break;case 'sign-out':signOut();break;case 'open-auth':closeModal();entryPage('','login');break;case 'add-goal':goalForm();break;case 'add-note':noteForm();break;case 'close-modal':closeModal();break;case 'parse-log':previewLogs($('#quickInput')?.value||'');break;case 'capture-note':noteForm(null,$('#quickInput')?.value||'');break;case 'voice-quick':toggleVoiceCapture('#quickInput',b);break;case 'voice-modal':toggleVoiceCapture('#modalQuickInput',b);break;case 'modal-parse':previewLogs($('#modalQuickInput')?.value||'');break;case 'modal-note':noteForm(null,$('#modalQuickInput')?.value||'');break;case 'export':exportCenterModal();break;case 'export-xlsx':runExport('xlsx');break;case 'export-pdf':runExport('pdf');break;case 'export-json':runExport('json');break;case 'restart-tour':closeModal();launchTour(true);break;case 'confirm-merge':performGuestMerge();break;case 'dismiss-merge':closeModal();break;case 'reset-data':confirmModal('Reset all data?','Your saved quests, logs, notes and goals will be replaced with the starter routine.','reset');break;case 'timer-toggle':timerToggle();break;case 'timer-reset':timerReset();break;case 'timer-finish':finishTimer(true);break}
});
document.addEventListener('submit',e=>{e.preventDefault();let f=e.target,v=Object.fromEntries(new FormData(f)),id=f.dataset.id;if(arenaMod&&f.id.startsWith('arena')){arenaMod.handleArenaSubmit(f);return}if(f.id==='authForm'){submitAuth(f);return}if(f.id==='profileManageForm'){submitProfileManage(f);return}if(f.id==='emailUpdateForm'){submitEmailUpdate(f);return}if(f.id==='inlinePwForm'){submitInlinePassword(f);return}if(f.id==='changePasswordForm'){submitChangePassword(f);return}if(f.id==='deleteAccountForm'){submitDeleteAccount(f);return}if(f.id==='onboardForm'){if(!v.name.trim())return;const nextName=v.name.trim();state.profile={name:nextName,onboarded:true,bio:state.profile.bio||'',avatarColor:state.profile.avatarColor||'#b7a3ff'};if(mode==='cloud'){account.name=nextName;fetch('/api/auth/profile',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:nextName})}).catch(()=>{})}else if(mode==='local-account'&&account?.id){const users=_readLocalUsers();const idx=users.findIndex(u=>u.id===account.id);if(idx!==-1){users[idx].name=nextName;_writeLocalUsers(users)}account.name=nextName}onboardPacks.forEach(addPack);save();page='today';enterWorkspace();return}if(!ready)return;switch(f.id){
case 'taskForm':{let r=getRepeat(f,v);if(!r)return;let t={id:id||uid(),title:v.title.trim(),category:v.category,minutes:Number(v.minutes)||0,time:v.time,start:v.start,...r};if(!t.title)return;state.tasks=state.tasks.filter(x=>x.id!==id);state.tasks.push(t);selected=t.start;toast('Quest saved.');break}
case 'bulkForm':{let r=getRepeat(f,v);if(!r)return;let titles=v.titles.split(/\n/).map(t=>t.trim()).filter(Boolean).slice(0,50);if(!titles.length){toast('Add at least one task.');return}for(let title of titles)state.tasks.push({id:uid(),title:title.slice(0,150),category:v.category,minutes:0,time:'',start:v.start,...r});selected=v.start;toast(titles.length+' tasks added.');break}
case 'systemForm':{if(!v.name.trim()||!/^#[a-fA-F0-9]{6}$/.test(v.color))return;let c={id:id||uid(),name:v.name.trim(),color:v.color,icon:v.icon};if(id){state.systems=state.systems.map(x=>x.id===id?c:x)}else{if(state.systems.length>=30){toast('You can have up to 30 systems.');return}state.systems.push(c)}CATS=state.systems;toast('Life system saved.');break}
case 'profileForm':{if(!v.name.trim())return;const nextName=v.name.trim();state.profile.name=nextName;if(mode==='cloud'){account.name=nextName;fetch('/api/auth/profile',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:nextName})}).catch(()=>{})}else if(mode==='local-account'&&account?.id){const users=_readLocalUsers();const idx=users.findIndex(u=>u.id===account.id);if(idx!==-1){users[idx].name=nextName;_writeLocalUsers(users)}account.name=nextName}toast('Profile updated.');break}
case 'noteForm':{let n={id:id||uid(),title:v.title.trim()||v.body.trim().slice(0,55).split('\n')[0],body:v.body.trim(),category:v.category,date:v.date};if(!n.title||!n.body)return;state.notes=state.notes.filter(x=>x.id!==id);state.notes.unshift(n);toast('Note saved.');break}
case 'goalForm':{let old=state.goals.find(g=>g.id===id),g={id:id||uid(),title:v.title.trim(),description:v.description.trim(),category:v.category,target:Number(v.target),unit:v.unit.trim(),deadline:v.deadline,current:old?.current||0,mode:v.mode||'manual',since:old?.since||today()};if(!g.title||!g.unit)return;state.goals=state.goals.filter(x=>x.id!==id);state.goals.unshift(g);toast('Goal saved.');break}
case 'goalUpdateForm':{let g=state.goals.find(g=>g.id===id);if(g)g.current=Number(v.current);toast(g&&g.current>=g.target?'Goal achieved! Keep building.':'Progress updated.');break}
case 'logForm':{let count=0,xpCount=0;state.activityLogs=Array.isArray(state.activityLogs)?state.activityLogs:[];pendingLogs.forEach((l,i)=>{if(!v['include'+i])return;let title=v['title'+i].trim().slice(0,150),category=v['category'+i],minutes=Number(v['minutes'+i])||0;if(!title)return;const existingMatch=l.matchedTaskId?state.tasks.find(t=>t.id===l.matchedTaskId):null;if(existingMatch&&!logs(selected)[existingMatch.id]){logTask(existingMatch,selected,minutes,title);xpCount++}else{makeWin(title,category,minutes,selected);if(!l.isDuplicate)xpCount++}state.activityLogs.unshift({id:uid(),date:selected,title,category,minutes,source:'braindump',createdAt:new Date().toISOString()});count++});if(!count){toast('Choose at least one win.');return}if($('#quickInput'))$('#quickInput').value='';toast(count+' win'+(count===1?'':'s')+' saved'+(xpCount?' · +'+(xpCount*20)+' XP ⚡':''));break}
default:return}
save();closeModal();render()});
document.addEventListener('input',e=>{if(e.target.id==='noteSearch'){noteQuery=e.target.value;let notes=state.notes.filter(n=>(noteFilter==='all'||n.category===noteFilter)&&(!noteQuery||(n.title+' '+n.body).toLowerCase().includes(noteQuery.toLowerCase())));$('#notesGrid').innerHTML=noteCards(notes)}if(e.target.id==='focusLabel'){state.timer.label=e.target.value;save()}});
document.addEventListener('change',async e=>{if(arenaMod&&arenaMod.handleArenaChange(e))return;if(e.target.matches('[data-repeat-select]')){e.target.closest('form').querySelector('.custom-days')?.classList.toggle('hidden',e.target.value!=='custom')}if(e.target.id==='focusCategory'){state.timer.category=e.target.value;save()}if(e.target.id==='importFile'){let file=e.target.files[0];if(!file)return;try{const mod=await getExportMod();let data=JSON.parse(await file.text());if(!mod.validateBackupSchema(data))throw Error();if(!confirm('Replace this workspace with the validated backup?'))return;setState(data);state.profile.onboarded=true;save();closeModal();render();toast('Backup restored safely.')}catch{toast('Invalid or unsafe backup file. No data was changed.')}}});
$('#quickButton').addEventListener('click',quickModal);$('#settingsButton').addEventListener('click',settings);$('#tourButton')?.addEventListener('click',()=>launchTour(true));$('#guestSignInSidebarBtn')?.addEventListener('click',()=>entryPage('','login'));$('#profileButton').addEventListener('click',()=>{if(!isAccountMode()){entryPage('','login');return}profileMsg='';profileErr='';emailMsg='';emailErr='';pwMsg='';pwErr='';refreshSessionMeta();goto('profile')});$('#topAvatarBtn').addEventListener('click',()=>{if(!isAccountMode()){entryPage('','login');return}profileMsg='';profileErr='';emailMsg='';emailErr='';pwMsg='';pwErr='';refreshSessionMeta();goto('profile')});$('#logoutSidebarBtn').addEventListener('click',signOut);$('#settingsMobile').addEventListener('click',settings);$('#signInTopBtn').addEventListener('click',()=>entryPage('','login'));$('#modalBackdrop').addEventListener('click',e=>{if(e.target===$('#modalBackdrop'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();if(ready&&e.key.toLowerCase()==='q'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();quickModal()}});
window.addEventListener('hashchange',()=>{let p=location.hash.slice(1).split('?')[0];if(names[p]&&p!==page){if(p==='profile'&&!isAccountMode()){entryPage('','login');return}page=p;filter='all';render()}});
if(names[(location.hash.slice(1).split('?')[0])])page=location.hash.slice(1).split('?')[0];
boot();setInterval(()=>{if(!ready||!state)return;let t=state.timer;if(t.end&&Date.now()>=t.end){finishTimer();return}let el=$('#timerDisplay');if(el)el.textContent=timerText()},500);

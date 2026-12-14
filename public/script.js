const I={
 dash:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
 notes:'<path d="M5 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5zM5 8H3M5 12H3M5 16H3M9 9h5M9 13h4"/>',
 cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M8 14h2M12 14h2M8 17h2"/>',
 plan:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
 flask:'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M7.5 15h9"/>',
 papers:'<rect x="8" y="3" width="12" height="14" rx="2"/><path d="M16 21H6a2 2 0 0 1-2-2V8"/>',
 mark:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 15l2 2 4-4"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
 login:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10" transform="scale(-1 1) translate(-24 0)"/>',
 file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6"/>',
 book:'<path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6zM12 6v13"/>',
 bm:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 arr:'<path d="M7 17L17 7M8 7h9v9"/>',
 arrR:'<path d="M5 12h14M13 6l6 6-6 6"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
 sprout:'<path d="M12 21v-8M12 13c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2-5-6-5 0 3 2 5 6 5z"/>',
 school:'<path d="M4 21V9l8-5 8 5v12M2 21h20M9 21v-5h6v5M9 11h.01M15 11h.01"/>',
 cap:'<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5"/>',
 user:'<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5"/>'
};
const ic=(n)=>`<svg class="ico" viewBox="0 0 24 24">${I[n]}</svg>`;

const NAV=[
 ['dashboard','Dashboard','dash'],['lesson-notes','Lesson Notes','notes'],['scheme-of-work','Scheme of Work','cal'],
 ['lesson-plans','Lesson Plans','plan'],['practical-guides','Practical Guides','flask'],['past-papers','Past Papers','papers'],['marking-schemes','Marking Schemes','mark'],
 null,['about','About Us','info'],['faqs','FAQs','help'],['feedback','Send Feedback','info'],['login','Login / My Account','login']
];
let CATS={};
let LEVELS=[],CONTENT={},me=null;const LV_ICONS=['sprout','school','cap'];
const levelOf=c=>/^Standard/.test(c)?'primary':/^Form [56]/.test(c)?'advanced':'secondary';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let BYID={},metaAt=0,booting=null;
async function jget(u){const r=await fetch(u);const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||'Request failed');e.status=r.status;throw e}return j}
async function loadMeta(){
 const [f,c]=await Promise.all([jget('/api/filters'),jget('/api/content').catch(()=>({}))]);
 CATS=Object.fromEntries(f.categories.map(x=>[x.slug,esc(x.name)]));
 LEVELS=f.levels.map((l,i)=>({id:esc(l.slug),name:esc(l.name),tag:esc(l.tagline||''),range:esc(l.class_range||''),icon:LV_ICONS[i%3]}));
 CONTENT=c;metaAt=Date.now()}
function boot(){return booting||(booting=Promise.all([loadMeta(),jget('/api/auth/me').then(r=>{me=r.user}).catch(()=>{})]).catch(()=>{booting=null;toast('Could not load the site. Please refresh.')}))}
async function fetchRes(p){const j=await jget('/api/resources?'+new URLSearchParams(p));j.data.forEach(r=>{BYID[r.id]=r});return j}
function takeReturn(){try{const v=sessionStorage.getItem('elimu-return');sessionStorage.removeItem('elimu-return');return v}catch(e){return null}}
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let saved=store.get('elimu-saved',[]);
let state={q:'',level:'all'};
const $=s=>document.querySelector(s);
const view=$('#view'),side=$('#side');

function nav(cur){
 const CI=['notes','cal','plan','flask','papers','mark'];
 $('#nav').innerHTML=[NAV[0],...Object.entries(CATS).map(([k,v],i)=>[k,v,CI[i%6]]),...NAV.slice(7)].map(n=>n?`<a href="#${n[0]}" class="${n[0]===cur?'on':''}">${ic(n[2])}${n[1]}</a>`:'<hr>').join('');
}
function card(r){
 const on=saved.includes(r.id);
 return `<article class="card">
  <div class="r1"><div class="fi">${ic('file')}</div><span class="pill">${CATS[r.cat]}</span>
   <button class="bm ${on?'on':''}" data-bm="${r.id}" aria-label="${on?'Remove bookmark':'Save resource'}" aria-pressed="${on}">${ic('bm')}</button></div>
  <div class="meta">${esc(r.subject)} • ${esc(r.cls)}</div>
  <h4>${esc(r.title)}</h4>
  <div class="ft"><span>${ic('book')}${r.pages?r.pages+' pages':'Resource'}</span><button data-open="${r.id}">View resource ${ic('arr')}</button></div>
 </article>`;
}
function foot(){return `<footer><span>ELIMUHURU &nbsp;·&nbsp; Knowledge for everyone.</span><span>Need a hand?</span></footer>`}

function dashboard(){
 const art=`<svg viewBox="0 0 420 240" preserveAspectRatio="xMaxYMid meet" aria-hidden="true">
  <g fill="none"><circle cx="150" cy="86" r="48" fill="#0a7a4d"/><ellipse cx="150" cy="86" rx="48" ry="16" stroke="#6fc79b" stroke-width="2"/><path d="M150 38v96M102 86h96" stroke="#6fc79b" stroke-width="2"/>
  <path d="M130 140h40l-6-14h-28z" fill="#075c3a"/><rect x="120" y="140" width="60" height="8" rx="3" fill="#075c3a"/></g>
  <g><rect x="250" y="60" width="150" height="30" rx="4" fill="#0a7a4d"/><rect x="258" y="92" width="150" height="34" rx="4" fill="#075c3a"/><rect x="248" y="128" width="160" height="34" rx="4" fill="#0a7a4d"/>
  <path d="M255 60l60-24 60 24-60 22z" fill="#075c3a"/><path d="M375 48v30" stroke="#0a7a4d" stroke-width="3"/><circle cx="375" cy="82" r="5" fill="#0a7a4d"/></g>
  <path d="M30 210c40-26 90-26 130-4 40-22 90-22 130 4v18c-40-26-90-26-130-4-40-22-90-22-130 4z" fill="#fff" stroke="#075c3a" stroke-width="3"/>
  <path d="M160 206v18" stroke="#075c3a" stroke-width="3"/></svg>`;
 view.innerHTML=`
 <div class="head"><div><div class="eyebrow">Let’s keep learning</div><h1>Welcome to ELIMUHURU<span class="dot">.</span></h1><p class="sub">A world of knowledge, all in one place. What will you learn today?</p></div>
  <div class="user"><span class="av">${ic('cap')}</span><div><b>Welcome, learner</b><span>Let’s explore together</span></div></div></div>
 ${(CONTENT.announcements||[]).map(a=>`<div class="empty" style="margin-top:16px;text-align:left;border-style:solid"><b>${a.is_notice?'Important notice: ':''}${esc(a.title)}</b>${a.body?`<br>${esc(a.body)}`:''}</div>`).join('')}
 <section class="hero"><div class="txt"><div class="eyebrow">Knowledge opens doors</div><h2>Great learning starts<br>with the right resources.</h2>
  <p>Discover lesson notes, teaching guides and past papers for every step of your educational journey.</p>
  <a class="btn" href="#lesson-notes">Explore resources ${ic('arr')}</a></div><div class="art">${art}</div></section>
 <form class="search" id="gsearch" role="search">${ic('search')}<input id="gq" type="search" placeholder="Search lesson notes, subjects, past papers and more…" aria-label="Search resources"><small>Your next discovery awaits</small><button class="btn" type="submit">Search ${ic('arrR')}</button></form>
 <section class="sec"><div class="sec-h"><div><h3>Learning for every level</h3><p>Choose your path. Find your resources.</p></div></div>
  <div class="grid">${LEVELS.map(l=>`<button class="lvl" data-level="${l.id}"><span class="ic">${ic(l.icon)}</span><span><b>${l.name}</b><span>${l.tag}</span><em>${l.range}</em></span><span class="ar">${ic('arr')}</span></button>`).join('')}</div></section>
 <section class="sec"><div class="sec-h"><div><h3>Recently uploaded resources</h3><p>Fresh inspiration for your next lesson or study session.</p></div><a class="link" href="#lesson-notes">View all resources ${ic('arrR')}</a></div>
  <div class="grid" id="recent"><div class="empty" style="grid-column:1/-1">Loading…</div></div></section>
 <section class="sec"><div class="sec-h"><div><h3>Featured resources</h3><p>Hand-picked by our team.</p></div><a class="link" href="#past-papers">Explore more ${ic('arrR')}</a></div>
  <div class="grid" id="feat"><div class="empty" style="grid-column:1/-1">Loading…</div></div></section>${foot()}`;
 $('#gsearch').onsubmit=e=>{e.preventDefault();state.q=$('#gq').value.trim();state.level='all';location.hash='#search'};
 view.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{state.level=b.dataset.level;state.q='';location.hash='#search'});
 const fill=async(id,p,hideIfEmpty)=>{const el=$('#'+id);try{const j=await fetchRes(p);if(!$('#'+id))return;if(!j.data.length&&hideIfEmpty)return el.closest('.sec').remove();el.innerHTML=j.data.length?j.data.map(card).join(''):'<div class="empty" style="grid-column:1/-1">Nothing here yet.</div>'}catch(e){if(el)el.innerHTML=`<div class="empty" style="grid-column:1/-1">${esc(e.message)}</div>`}};
 fill('recent',{limit:3});fill('feat',{limit:3,featured:1},true);
}
function list(route){
 const title=route==='search'?'Search results':CATS[route];
 view.innerHTML=`
 <div class="head"><div><div class="eyebrow">Your resource library</div><h1>${title}</h1><p class="sub">Find something to inspire your next lesson.</p></div><div class="badge-ico">${ic('book')}</div></div>
 <div class="filter"><label class="search">${ic('search')}<input id="q" type="search" placeholder="Search by subject, topic or class…" aria-label="Search by subject, topic or class" value="${esc(state.q)}"></label>
  <select id="lv" aria-label="Education level"><option value="all">All education levels</option>${LEVELS.map(l=>`<option value="${l.id}">${l.name}</option>`).join('')}</select></div>
 <div class="count"><span style="color:var(--ink);font-size:17px;font-weight:700" id="n"></span><span></span></div>
 <div class="grid" id="res"></div><div id="more" style="text-align:center;margin-top:16px"></div>
 <a class="link back" href="#dashboard">Back to dashboard ${ic('arr')}</a>${foot()}`;
 const lv=$('#lv');lv.value=state.level;
 let page=1,seq=0;
 const moreBtn=show=>{const m=$('#more');if(!m)return;m.innerHTML=show?'<button class="btn ghost" id="lm">Load more</button>':'';const b=$('#lm');if(b)b.onclick=()=>{page++;b.disabled=true;b.textContent='Loading…';run(false)}};
 const run=async reset=>{
  const my=++seq;
  if(reset){page=1;moreBtn(false);$('#res').innerHTML='<div class="empty" style="grid-column:1/-1">Loading…</div>'}
  try{
   const p={limit:12,page};if(route!=='search')p.category=route;if(state.level!=='all')p.level=state.level;if(state.q)p.q=state.q;
   const j=await fetchRes(p);if(my!==seq||!$('#res'))return;
   const html=j.data.map(card).join('');
   if(reset)$('#res').innerHTML=html||'<div class="empty" style="grid-column:1/-1">No resources match yet. Try a different subject or choose “All education levels”.</div>';
   else $('#res').insertAdjacentHTML('beforeend',html);
   $('#n').textContent=`${j.total} resource${j.total===1?'':'s'}`;
   moreBtn($('#res').querySelectorAll('.card').length<j.total);
  }catch(e){
   if(my!==seq||!$('#res'))return;
   if(reset)$('#res').innerHTML=`<div class="empty" style="grid-column:1/-1">${esc(e.message)}</div>`;else{page--;toast(e.message);moreBtn(true)}
  }};
 let t;$('#q').oninput=e=>{state.q=e.target.value.trim();clearTimeout(t);t=setTimeout(()=>run(true),300)};
 lv.onchange=e=>{state.level=e.target.value;run(true)};
 run(true);
}
const para=t=>String(t||'').split(/\n+/).filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join('');
function about(){const c=CONTENT.content||{},k=CONTENT.contact||{};
 view.innerHTML=`<div class="head"><div><div class="eyebrow">About us</div><h1>${esc(c.about?.title||'About ELIMUHURU')}</h1></div></div>
 <div class="prose">${para(c.about?.body)}${c.mission?`<h3>Our mission</h3>${para(c.mission.body)}`:''}${c.vision?`<h3>Our vision</h3>${para(c.vision.body)}`:''}
 ${k.email||k.phone||k.address?`<h3>Contact</h3><p>${[k.email,k.phone,k.address].filter(Boolean).map(esc).join('<br>')}</p>`:''}<a class="btn" href="#dashboard">Back to dashboard</a></div>${foot()}`}
function faqs(){const q=CONTENT.faqs||[];
 view.innerHTML=`<div class="head"><div><div class="eyebrow">Need a hand?</div><h1>Frequently asked questions</h1></div></div><div class="prose">${q.length?q.map(x=>`<details><summary>${esc(x.question)}</summary><p>${esc(x.answer)}</p></details>`).join(''):'<div class="empty">No questions yet.</div>'}</div>${foot()}`}
function feedback(){
 view.innerHTML=`<div class="head"><div><div class="eyebrow">We’d love to hear from you</div><h1>Send feedback</h1><p class="sub">Questions, suggestions or problems — tell us.</p></div></div>
 <form class="login" id="ff" style="max-width:480px"><label>Name<input name="name" maxlength="120" value="${esc(me?.full_name||'')}"></label><label>Email (optional)<input name="email" type="email" value="${esc(me?.email||'')}"></label><label>Subject<input name="subject" maxlength="200"></label><label>Message<textarea name="message" required minlength="5" maxlength="3000" rows="5" style="border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--surface)"></textarea></label><button class="btn" type="submit" style="justify-content:center">Send</button></form>${foot()}`;
 $('#ff').onsubmit=async e=>{e.preventDefault();try{const r=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});const j=await r.json();if(!r.ok)throw new Error(j.error);e.target.reset();toast('Thank you! Your message was sent.')}catch(er){toast(er.message)}}}
function login(mode='login'){
 if(me){view.innerHTML=`<div class="head"><div><div class="eyebrow">My account</div><h1>Hello, ${esc(me.full_name)}</h1><p class="sub">${esc(me.email)} · ${esc((me.roles||[]).join(', '))}</p></div></div><div class="prose">${me.roles?.includes('admin')?'<p><a class="btn" href="/admin">Open admin panel</a></p>':''}<button class="btn" id="lo">Log out</button></div>${foot()}`;
  $('#lo').onclick=async()=>{await fetch('/api/auth/logout',{method:'POST'});me=null;toast('Logged out');login()};return}
 const reg=mode==='register';
 view.innerHTML=`<div class="head"><div><div class="eyebrow">My account</div><h1>${reg?'Create account':'Log in'}</h1><p class="sub">${reg?'Join as a student or teacher.':'Access your account.'}</p></div></div>
 <form class="login" id="lf">${reg?'<label>Full name<input name="full_name" required minlength="2" autocomplete="name"></label><label>I am a<select name="role"><option value="student">Student</option><option value="teacher">Teacher</option></select></label>':''}<label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password${reg?' (8+ characters)':''}<input name="password" type="password" required ${reg?'minlength="8"':''} autocomplete="${reg?'new':'current'}-password"></label><button class="btn" type="submit" style="justify-content:center">${reg?'Register':'Log in'}</button><button class="link" type="button" id="sw">${reg?'Already have an account? Log in':'New here? Create an account'}</button></form>${foot()}`;
 $('#sw').onclick=()=>login(reg?'login':'register');
 $('#lf').onsubmit=async e=>{e.preventDefault();try{const r=await fetch('/api/auth/'+(reg?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});const j=await r.json();if(!r.ok)throw new Error(j.error);me=j.user;toast(reg?'Account created':'Welcome back');const rid=takeReturn();if(rid)location.hash='#resource/'+(parseInt(rid,10)||0);else login()}catch(er){toast(er.message)}}}

async function route(){
 let r=(location.hash||'#dashboard').slice(1);
 side.classList.remove('open');
 await boot();if(Date.now()-metaAt>30000)loadMeta().catch(()=>{});
 if(!/^(login|register|resource\/)/.test(r)){try{sessionStorage.removeItem('elimu-return')}catch(e){}}
 if(r==='dashboard'||r===''){nav('dashboard');dashboard()}
 else if(r.startsWith('resource/')){await openDeepLink(parseInt(r.slice(9),10));return}
 else if(r==='register'){nav('login');login('register')}
 else if(CATS[r]){nav(r);list(r)}
 else if(r==='search'){nav('');list('search')}
 else if(r==='about'){nav(r);about()}
 else if(r==='faqs'){nav(r);faqs()}
 else if(r==='login'){nav(r);login()}
 else if(r==='feedback'){nav(r);feedback()}
 else{location.hash='#dashboard';return}
 window.scrollTo(0,0);
}
let tt;function toast(m){document.querySelectorAll('.toast').forEach(t=>t.remove());const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=m;document.body.appendChild(t);clearTimeout(tt);tt=setTimeout(()=>t.remove(),2200)}

async function openDeepLink(id){
 try{const r=await jget('/api/resources/'+id);BYID[r.id]=r;nav(r.cat);list(r.cat);window.scrollTo(0,0);openResource(r)}
 catch(e){toast(e.status===404?'That resource is not available.':e.message);location.hash='#dashboard'}}
function openResource(r){
 document.querySelectorAll('.viewer').forEach(x=>x.remove());
 const v=document.createElement('div');v.className='viewer';const close=()=>v.remove();
 const detail=()=>{
  v.innerHTML=`<div role="dialog" aria-modal="true" aria-label="${esc(r.title)}"><h4>${esc(r.title)}</h4><p>${esc(r.subject)} • ${esc(r.cls)}${r.pages?' • '+r.pages+' pages':''}</p>${r.description?`<p>${esc(r.description)}</p>`:''}<div style="display:flex;gap:10px;flex-wrap:wrap">${r.hasFile?'<button class="btn" id="dl">Download '+ic('arr')+'</button>':'<span class="sub">No file attached yet.</span>'}<button class="btn ghost" id="cl">Close</button></div></div>`;
  v.querySelector('#cl').onclick=close;const d=v.querySelector('#dl');
  if(d)d.onclick=async()=>{d.disabled=true;try{me=(await jget('/api/auth/me')).user}catch(e){}d.disabled=false;if(me)location.href=`/api/resources/${r.id}/download`;else signIn()};
  (d||v.querySelector('#cl')).focus()};
 const signIn=()=>{
  v.innerHTML=`<div role="dialog" aria-modal="true" aria-labelledby="sp"><h4 id="sp">Sign in to download this resource.</h4><p>Create an account or sign in to access and download educational materials from ELIMUHURU.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" id="si">Sign In</button><button class="btn ghost" id="ca">Create Account</button><button class="link" id="nn">Not now</button></div></div>`;
  const go=h=>{try{sessionStorage.setItem('elimu-return',r.id)}catch(e){}close();location.hash=h};
  v.querySelector('#si').onclick=()=>go('#login');v.querySelector('#ca').onclick=()=>go('#register');v.querySelector('#nn').onclick=detail;v.querySelector('#si').focus()};
 v.onclick=ev=>{if(ev.target===v)close()};
 document.body.appendChild(v);detail();
 fetch(`/api/resources/${r.id}/view`,{method:'POST'}).catch(()=>{});
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-bm]');
 if(b){const id=+b.dataset.bm;const had=saved.includes(id);saved=had?saved.filter(x=>x!==id):[...saved,id];store.set('elimu-saved',saved);
  document.querySelectorAll(`[data-bm="${id}"]`).forEach(x=>{x.classList.toggle('on',!had);x.setAttribute('aria-pressed',!had)});toast(had?'Removed from your reading list':'Saved to your reading list');return}
 const o=e.target.closest('[data-open]');
 if(o){const r=BYID[o.dataset.open];if(r)openResource(r);return}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.viewer').forEach(v=>v.remove());side.classList.remove('open')}});
$('#menu').onclick=()=>side.classList.toggle('open');
window.addEventListener('hashchange',route);
route();

const $=s=>document.querySelector(s),V=$('#v');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(p,o={})=>{const h={};let b=o.body;if(b&&!(b instanceof FormData)){h['Content-Type']='application/json';b=JSON.stringify(b)}
 const r=await fetch('/api'+p,{method:o.method||'GET',headers:h,body:b});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Request failed');return j};
const qs=o=>Object.entries(o).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
let tt;const toast=(m,bad)=>{document.querySelectorAll('.toast').forEach(t=>t.remove());const t=document.createElement('div');t.className='toast';t.setAttribute('role','status');if(bad)t.style.background='#b3261e';t.textContent=m;document.body.appendChild(t);clearTimeout(tt);tt=setTimeout(()=>t.remove(),2800)};
const go=async f=>{try{return await f()}catch(e){toast(e.message,1)}};
const date=d=>d?String(d).slice(0,10):'—';
let me=null,META=null;const T={};
const meta=async(force)=>META&&!force&&Date.now()-META._t<20000?META:(META={...await api('/filters'),_t:Date.now()});
const opts=(a,v='id',l='name')=>a.map(x=>[x[v],x[l]]);

/* ---- modal form ---- */
function form(title,fields,vals,save,hook){
 const v=document.createElement('div');v.className='viewer';
 const inp=([k,l,t,o])=>{const x=vals?.[k]??'';
  if(t==='textarea')return`<label>${l}<textarea name="${k}">${esc(x)}</textarea></label>`;
  if(t==='select')return`<label>${l}<select name="${k}">${o.map(([a,b])=>`<option value="${esc(a)}"${String(a)===String(x)?' selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
  if(t==='check')return`<label class="ck"><input type="checkbox" name="${k}"${+x||x===true?' checked':''}>${l}</label>`;
  return`<label>${l}<input name="${k}" type="${t||'text'}"${t==='file'?'':` value="${esc(x)}"`}${o?.req?' required':''}></label>`};
 v.innerHTML=`<div role="dialog" aria-modal="true"><h4>${title}</h4><form class="f">${fields.map(inp).join('')}<div class="err"></div><div class="row" style="margin:0"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-x>Cancel</button></div></form></div>`;
 document.body.appendChild(v);const f=v.querySelector('form');
 v.onclick=e=>{if(e.target===v||e.target.dataset.x!==undefined)v.remove()};
 f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);f.querySelectorAll('input[type=checkbox]').forEach(c=>fd.set(c.name,c.checked?'1':'0'));
  try{await save(fd);v.remove();toast('Saved');render()}catch(er){f.querySelector('.err').textContent=er.message}};
 hook&&hook(f);return v};
const info=(t,h)=>{const v=document.createElement('div');v.className='viewer';v.innerHTML=`<div role="dialog" aria-modal="true"><h4>${esc(t)}</h4>${h}<button class="btn" data-x>Close</button></div>`;v.onclick=e=>{if(e.target===v||e.target.dataset.x!==undefined)v.remove()};document.body.appendChild(v)};
const J=fd=>Object.fromEntries(fd);

/* ---- table + pager ---- */
function tbl(id,cols,rows,acts){T[id]={rows,acts};
 if(!rows.length)return'<div class="empty" style="margin-top:14px">Nothing here yet.</div>';
 return`<div class="tw"><table class="tbl"><thead><tr>${cols.map(c=>`<th>${c[0]}</th>`).join('')}${acts?'<th></th>':''}</tr></thead><tbody>${rows.map((r,i)=>`<tr>${cols.map(c=>`<td>${c[1](r)}</td>`).join('')}${acts?`<td style="white-space:nowrap">${Object.entries(acts).filter(([,a])=>!a.if||a.if(r)).map(([k,a])=>`<button class="btn sm ${a.c||'ghost'}" data-t="${id}" data-a="${k}" data-i="${i}">${typeof a.l==='function'?a.l(r):a.l}</button>`).join(' ')}</td>`:''}</tr>`).join('')}</tbody></table></div>`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const t=T[b.dataset.t];go(()=>t.acts[b.dataset.a].f(t.rows[b.dataset.i]))});
const pager=(p)=>`<div class="row noprint"><span class="sub">${p.total} total</span><button class="btn sm ghost" data-pg="${p.page-1}" ${p.page<2?'disabled':''}>Prev</button><span>Page ${p.page}</span><button class="btn sm ghost" data-pg="${p.page+1}" ${p.page*p.limit>=p.total?'disabled':''}>Next</button></div>`;
const del=(path,label)=>async r=>{if(confirm(`Delete ${label(r)}? This cannot be undone.`)){await api(`${path}/${r.id}`,{method:'DELETE'});toast('Deleted');render()}};
const head=(e,t,extra='')=>`<div class="head"><div><div class="eyebrow">${e}</div><h1>${t}</h1></div>${extra}</div>`;
const bars=(t,d)=>{const m=Math.max(1,...d.map(x=>x[1])),w=300/d.length;return`<div class="chart"><h4>${t}</h4><svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label="${t}">${d.map((x,i)=>`<rect class="bar" x="${i*w+1}" y="${100-x[1]/m*96}" width="${w-2}" height="${x[1]/m*96}"><title>${esc(x[0])}: ${x[1]}</title></rect>`).join('')}</svg><div class="sub" style="font-size:11px">${d.length?esc(d[0][0])+' → '+esc(d[d.length-1][0]):''}</div></div>`};

/* ---- sections ---- */
const S={};
S.dashboard=async()=>{const s=await api('/admin/stats'),c=s.counts;
 const cards=[['Users',c.users],['Students',c.students],['Teachers',c.teachers],['Resources',c.resources],['Published',c.published],['Drafts',c.drafts],['Downloads',c.downloads],['Views',c.views],['Unread feedback',c.unread_feedback]];
 V.innerHTML=head('Overview','Dashboard')+`<div class="stats">${cards.map(x=>`<div class="stat"><b>${x[1]??0}</b><span>${x[0]}</span></div>`).join('')}</div>
 <div class="charts">${bars('User registrations (30 days)',s.trends.users)}${bars('Resource uploads (30 days)',s.trends.uploads)}${bars('Downloads (30 days)',s.trends.downloads)}${bars('Resources by category',s.byCat)}</div>
 <div class="two"><section class="sec"><h3>Recently uploaded</h3>${tbl('r1',[['Title',r=>esc(r.title)],['Status',r=>r.status],['Date',r=>date(r.created_at)]],s.recentRes)}</section>
 <section class="sec"><h3>Recently registered</h3>${tbl('r2',[['Name',r=>esc(r.full_name)],['Email',r=>esc(r.email)],['Date',r=>date(r.created_at)]],s.recentUsers)}</section></div>
 <section class="sec"><h3>Most downloaded</h3>${tbl('r3',[['Title',r=>esc(r.title)],['Downloads',r=>r.download_count]],s.top)}</section>`};

const R={q:'',status:'',page:1};
S.resources=async()=>{await meta();const d=await api('/admin/resources?'+qs({...R,limit:15}));
 V.innerHTML=head('Library','Resource Management','<button class="btn" id="new">+ New resource</button>')+
 `<div class="row noprint"><input id="fq" type="search" placeholder="Search title, topic, author" value="${esc(R.q)}"><select id="fs"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></div>`+
 tbl('res',[['Title',r=>esc(r.title)+(r.featured?' ★':'')],['Type',r=>esc(r.category_name)],['Level',r=>esc(r.level_name)],['Subject',r=>esc(r.subject_name)],['Class',r=>esc(r.class_label)],['Status',r=>`<span class="badge ${r.status==='draft'?'off':''}">${r.status}</span>`],['Views/Dl',r=>r.view_count+' / '+r.download_count]],d.data,{
  view:{l:'View',f:r=>info(r.title,`<p class="sub">${esc(r.category_name)} • ${esc(r.level_name)} • ${esc(r.subject_name)} • ${esc(r.class_label)}</p><p>${esc(r.description||'No description.')}</p><p class="sub">Topic: ${esc(r.topic||'—')} · Year: ${esc(r.academic_year||'—')} · Author: ${esc(r.author||'—')}<br>File: ${r.hasFile?esc(r.file_name):'none'} · Uploaded ${date(r.created_at)}</p>`)},
  edit:{l:'Edit',f:r=>resForm(r)},
  pub:{l:r=>r.status==='published'?'Unpublish':'Publish',f:async r=>{await api(`/admin/resources/${r.id}/status`,{method:'PATCH',body:{status:r.status==='published'?'draft':'published'}});render()}},
  del:{l:'Delete',c:'red',f:del('/admin/resources',r=>`"${r.title}"`)}})+pager(d);
 $('#fs').value=R.status;$('#new').onclick=()=>resForm();
 $('#fq').onchange=e=>{R.q=e.target.value;R.page=1;render()};$('#fs').onchange=e=>{R.status=e.target.value;R.page=1;render()};
 V.onclick=e=>{const g=e.target.closest('[data-pg]');if(g){R.page=+g.dataset.pg;render()}}};
function resForm(r){const M=META,lv=r?.level_id||M.levels[0]?.id,
 subs=l=>opts(M.subjects.filter(s=>s.level_id==l));
 form(r?'Edit resource':'New resource',[['title','Title','text',{req:1}],['description','Description','textarea'],['category_id','Resource type','select',opts(M.categories)],['level_id','Education level','select',opts(M.levels)],
  ['subject_id','Subject','select',subs(lv)],['class_label','Class / Form / Grade','text',{req:1}],['topic','Topic'],['academic_year','Academic year'],['author','Author / uploader'],['pages','Pages','number'],
  ['file','File (PDF, DOC, DOCX, PPT, PPTX, MP4, WEBM, MOV)','file'],['thumbnail','Cover image (JPG, PNG, WEBP)','file'],['status','Status','select',[['draft','Draft'],['published','Published']]],['featured','Featured on homepage','check']],r,
  fd=>api(r?`/admin/resources/${r.id}`:'/admin/resources',{method:r?'PUT':'POST',body:fd}),
  f=>{f.level_id.onchange=()=>{f.subject_id.innerHTML=subs(f.level_id.value).map(([a,b])=>`<option value="${a}">${esc(b)}</option>`).join('')}})}

S.taxonomy=async()=>{await meta(true);const[l,c,s]=await Promise.all([api('/admin/levels'),api('/admin/categories'),api('/admin/subjects')]);
 const lvName=id=>esc(META.levels.find(x=>x.id==id)?.name||'?');
 const sec=(t,id,path,cols,fields,rows,add)=>`<section class="sec"><div class="sec-h"><h3>${t}</h3><button class="btn sm" data-add="${id}">+ Add</button></div>${tbl(id,cols,rows,{edit:{l:'Edit',f:r=>form('Edit',fields,r,fd=>api(`${path}/${r.id}`,{method:'PUT',body:J(fd)}))},del:{l:'Delete',c:'red',f:del(path,r=>`"${r.name}"`)}})}</section>`;
 const LF=[['name','Name','text',{req:1}],['tagline','Tagline'],['class_range','Class range (e.g. Form 1 – 4)'],['sort_order','Order','number']],CF=[['name','Name','text',{req:1}],['sort_order','Order','number']],SF=[['name','Subject name','text',{req:1}],['level_id','Education level','select',opts(META.levels)]];
 V.innerHTML=head('Structure','Categories & Subjects')+sec('Education levels','lv','/admin/levels',[['Name',r=>esc(r.name)],['Range',r=>esc(r.class_range||'')]],LF,l.data)+sec('Resource types / categories','cat','/admin/categories',[['Name',r=>esc(r.name)],['Slug',r=>esc(r.slug)]],CF,c.data)+sec('Subjects','sub','/admin/subjects',[['Subject',r=>esc(r.name)],['Level',r=>lvName(r.level_id)]],SF,s.data);
 const A={lv:['Add level','/admin/levels',LF],cat:['Add category','/admin/categories',CF],sub:['Add subject','/admin/subjects',SF]};
 V.onclick=e=>{const b=e.target.closest('[data-add]');if(b){const[t,p,f]=A[b.dataset.add];form(t,f,null,fd=>api(p,{method:'POST',body:J(fd)}))}}};

const U={q:'',role:'',page:1};
S.users=async()=>{const d=await api('/admin/users?'+qs(U));
 const UF=[['full_name','Full name','text',{req:1}],['email','Email','email',{req:1}],['role','Role','select',[['student','Student'],['teacher','Teacher'],['admin','Administrator']]],['is_active','Account active','check']];
 V.innerHTML=head('People','User Management','<button class="btn" id="na">+ New user / admin</button>')+`<div class="row noprint"><input id="uq" type="search" placeholder="Name, email or ID" value="${esc(U.q)}"><select id="ur"><option value="">All roles</option><option value="admin">Administrators</option><option value="teacher">Teachers</option><option value="student">Students</option></select></div>`+
 tbl('usr',[['ID',r=>r.id],['Name',r=>esc(r.full_name)],['Email',r=>esc(r.email)],['Role',r=>r.role],['Status',r=>`<span class="badge ${r.is_active?'':'off'}">${r.is_active?'Active':'Inactive'}</span>`],['Joined',r=>date(r.created_at)],['Last login',r=>date(r.last_login_at)],['Uploads / Downloads',r=>r.uploads+' / '+r.downloads]],d.data,{
  edit:{l:'Edit',f:r=>form('Edit user',UF,r,fd=>api(`/admin/users/${r.id}`,{method:'PUT',body:J(fd)}))},
  tog:{l:r=>r.is_active?'Deactivate':'Activate',f:async r=>{await api(`/admin/users/${r.id}`,{method:'PUT',body:{is_active:!r.is_active}});render()}},
  del:{l:'Delete',c:'red',f:del('/admin/users',r=>r.email)}})+pager(d);
 $('#ur').value=U.role;$('#uq').onchange=e=>{U.q=e.target.value;U.page=1;render()};$('#ur').onchange=e=>{U.role=e.target.value;U.page=1;render()};
 $('#na').onclick=()=>form('New user',[['full_name','Full name','text',{req:1}],['email','Email','email',{req:1}],['password','Password (10+ characters)','password',{req:1}],UF[2]],{role:'admin'},fd=>api('/admin/users',{method:'POST',body:J(fd)}));
 V.onclick=e=>{const g=e.target.closest('[data-pg]');if(g){U.page=+g.dataset.pg;render()}}};

const F={q:'',state:'',page:1};
S.feedback=async()=>{const d=await api('/admin/feedback?'+qs(F));
 V.innerHTML=head('Inbox','Comments & Feedback')+`<div class="row noprint"><input id="fq" type="search" placeholder="Search messages" value="${esc(F.q)}"><select id="fs"><option value="">All</option><option value="unread">Unread</option><option value="unresolved">Unresolved</option></select></div>`+
 tbl('fb',[['From',r=>esc(r.name||'Anonymous')+(r.email?`<br><span class="sub">${esc(r.email)}</span>`:'')],['Subject',r=>(r.is_read?'':'<b>• </b>')+esc(r.subject||(r.message.slice(0,50)))],['Date',r=>date(r.created_at)],['State',r=>r.is_resolved?'<span class="badge">Resolved</span>':'<span class="badge off">Open</span>']],d.data,{
  read:{l:'Read',f:async r=>{info(r.subject||'Message',`<p class="sub">${esc(r.name||'Anonymous')} ${esc(r.email||'')} · ${date(r.created_at)}</p><p class="msg">${esc(r.message)}</p>`);if(!r.is_read){await api(`/admin/feedback/${r.id}`,{method:'PATCH',body:{is_read:true}});render()}}},
  unread:{l:'Mark unread',if:r=>r.is_read,f:async r=>{await api(`/admin/feedback/${r.id}`,{method:'PATCH',body:{is_read:false}});render()}},
  res:{l:r=>r.is_resolved?'Reopen':'Resolve',f:async r=>{await api(`/admin/feedback/${r.id}`,{method:'PATCH',body:{is_resolved:!r.is_resolved,is_read:true}});render()}},
  del:{l:'Delete',c:'red',f:del('/admin/feedback',()=>'this message')}})+pager(d);
 $('#fs').value=F.state;$('#fq').onchange=e=>{F.q=e.target.value;F.page=1;render()};$('#fs').onchange=e=>{F.state=e.target.value;F.page=1;render()};
 V.onclick=e=>{const g=e.target.closest('[data-pg]');if(g){F.page=+g.dataset.pg;render()}}};

const RP={from:'',to:'',level:'',category:'',subject:''};
S.reports=async()=>{await meta();const d=await api('/admin/reports?'+qs(RP));
 const sel=(k,l,a)=>`<select id="rp-${k}"><option value="">${l}</option>${a.map(([v,n])=>`<option value="${v}"${String(RP[k])===String(v)?' selected':''}>${esc(n)}</option>`).join('')}</select>`;
 V.innerHTML=head('Insights','Reports & Analytics')+`<div class="row noprint"><label>From <input type="date" id="rp-from" value="${RP.from}"></label><label>To <input type="date" id="rp-to" value="${RP.to}"></label>${sel('level','All levels',opts(META.levels))}${sel('category','All types',opts(META.categories))}${sel('subject','All subjects',opts(META.subjects))}
 <a class="btn sm" href="/api/admin/reports?${qs({...RP,format:'csv'})}">Export CSV</a><button class="btn sm ghost" id="pdf">Export PDF</button></div>
 <div class="stats">${[['New users',d.users.users],['Students',d.users.students],['Teachers',d.users.teachers],['Resources',d.totals.resources],['Downloads',d.totals.downloads],['Views',d.totals.views]].map(x=>`<div class="stat"><b>${x[1]}</b><span>${x[0]}</span></div>`).join('')}</div>
 <div class="charts">${bars('User registrations (30 days)',d.trends.users)}${bars('Resource uploads (30 days)',d.trends.uploads)}${bars('Downloads by subject (top 10)',d.subjects)}</div>
 <section class="sec"><h3>Resources</h3>${tbl('rp',[['Title',r=>esc(r.title)],['Type',r=>esc(r.category)],['Level',r=>esc(r.level)],['Subject',r=>esc(r.subject)],['Downloads',r=>r.downloads],['Views',r=>r.views]],d.resources.slice(0,100))}</section>`;
 for(const k of Object.keys(RP))$('#rp-'+k).onchange=e=>{RP[k]=e.target.value;render()};
 $('#pdf').onclick=()=>{toast('In the print dialog, choose “Save as PDF”.');setTimeout(()=>window.print(),400)}};

S.website=async()=>{const{content:c,settings:st}=await api('/admin/content');const[fq,an]=await Promise.all([api('/admin/faqs'),api('/admin/announcements')]);
 const blk=(k,t)=>`<form class="f" data-c="${k}"><h3>${t}</h3><label>Title<input name="title" value="${esc(c[k]?.title||'')}"></label><label>Text<textarea name="body">${esc(c[k]?.body||'')}</textarea></label><button class="btn sm" style="justify-self:start">Save ${t}</button></form>`;
 const FF=[['question','Question','text',{req:1}],['answer','Answer','textarea'],['sort_order','Order','number'],['is_published','Published','check']],AF=[['title','Title','text',{req:1}],['body','Message','textarea'],['is_notice','Important notice','check'],['is_published','Published','check']];
 V.innerHTML=head('Content','Website Management')+`<div class="two">${blk('about','About Us')}${blk('mission','Mission')}${blk('vision','Vision')}
 <form class="f" id="ct"><h3>Contact information</h3><label>Email<input name="contact_email" value="${esc(st.contact_email||'')}"></label><label>Phone<input name="contact_phone" value="${esc(st.contact_phone||'')}"></label><label>Address<input name="contact_address" value="${esc(st.contact_address||'')}"></label><button class="btn sm" style="justify-self:start">Save contact</button></form></div>
 <section class="sec"><div class="sec-h"><h3>FAQs</h3><button class="btn sm" data-add="faq">+ Add</button></div>${tbl('fq',[['Question',r=>esc(r.question)],['Shown',r=>r.is_published?'Yes':'No']],fq.data,{edit:{l:'Edit',f:r=>form('Edit FAQ',FF,r,fd=>api(`/admin/faqs/${r.id}`,{method:'PUT',body:J(fd)}))},del:{l:'Delete',c:'red',f:del('/admin/faqs',r=>'this FAQ')}})}</section>
 <section class="sec"><div class="sec-h"><h3>Announcements & notices</h3><button class="btn sm" data-add="an">+ Add</button></div>${tbl('an',[['Title',r=>esc(r.title)],['Type',r=>r.is_notice?'Notice':'Announcement'],['Shown',r=>r.is_published?'Yes':'No']],an.data,{edit:{l:'Edit',f:r=>form('Edit',AF,r,fd=>api(`/admin/announcements/${r.id}`,{method:'PUT',body:J(fd)}))},del:{l:'Delete',c:'red',f:del('/admin/announcements',r=>'this item')}})}</section>`;
 V.querySelectorAll('[data-c]').forEach(f=>f.onsubmit=e=>{e.preventDefault();go(async()=>{await api('/admin/content/'+f.dataset.c,{method:'PUT',body:J(new FormData(f))});toast('Saved')})});
 $('#ct').onsubmit=e=>{e.preventDefault();go(async()=>{await api('/admin/settings',{method:'PUT',body:J(new FormData(e.target))});toast('Saved')})};
 V.onclick=e=>{const b=e.target.closest('[data-add]');if(!b)return;b.dataset.add==='faq'?form('Add FAQ',FF,{is_published:1},fd=>api('/admin/faqs',{method:'POST',body:J(fd)})):form('Add',AF,{is_published:1},fd=>api('/admin/announcements',{method:'POST',body:J(fd)}))}};

S.settings=async()=>{const st=await api('/admin/settings');
 const fld=(n,l,v,t='text')=>`<label>${l}<input name="${n}" type="${t}" value="${esc(v)}"></label>`;
 V.innerHTML=head('Account & site','Settings')+`<div class="two">
 <form class="f" id="pf"><h3>My profile</h3>${fld('full_name','Full name',me.full_name)}${fld('email','Email',me.email,'email')}<button class="btn sm" style="justify-self:start">Save profile</button></form>
 <form class="f" id="pw"><h3>Change password</h3>${fld('current','Current password','','password')}${fld('next','New password (10+ characters)','','password')}<button class="btn sm" style="justify-self:start">Change password</button></form>
 <form class="f" id="ss"><h3>Website</h3>${fld('site_name','Website name',st.site_name||'')}${fld('site_description','Description',st.site_description||'')}<label class="ck"><input type="checkbox" name="maintenance_mode"${st.maintenance_mode==='1'?' checked':''}>Maintenance mode (hides public resources from visitors)</label><button class="btn sm" style="justify-self:start">Save website settings</button></form>
 <div class="f"><h3>Security & uploads</h3><p class="sub">Upload size limit and allowed file types are set on the server (<code>MAX_UPLOAD_MB</code> in .env). Passwords are hashed with bcrypt, logins are rate-limited, and sessions expire after 8 hours.</p></div></div>`;
 const sub=(id,fn)=>$(id).onsubmit=e=>{e.preventDefault();go(async()=>{await fn(new FormData(e.target),e.target);toast('Saved')})};
 sub('#pf',async fd=>{await api('/admin/profile',{method:'PUT',body:J(fd)});me={...me,...J(fd)}});
 sub('#pw',async(fd,f)=>{await api('/admin/password',{method:'POST',body:J(fd)});f.reset()});
 sub('#ss',async(fd,f)=>{await api('/admin/settings',{method:'PUT',body:{site_name:fd.get('site_name'),site_description:fd.get('site_description'),maintenance_mode:f.maintenance_mode.checked?'1':'0'}})})};

/* ---- shell ---- */
const NAV=[['dashboard','Dashboard'],['resources','Resource Management'],['taxonomy','Categories & Subjects'],['users','User Management'],['feedback','Comments & Feedback'],['reports','Reports & Analytics'],['website','Website Management'],['settings','Settings'],['logout','Logout']];
const cur=()=>(location.hash.slice(1)||'dashboard');
function render(){const k=cur();if(k==='logout'){api('/auth/logout',{method:'POST'}).finally(()=>{history.replaceState(null,'','/admin');location.reload()});return}
 if(!S[k]){location.hash='#dashboard';return}
 $('#nav').innerHTML=NAV.map(n=>`<a href="#${n[0]}" class="${n[0]===k?'on':''}">${n[1]}</a>`).join('');$('#side').classList.remove('open');
 V.onclick=null;V.innerHTML='<div class="empty" style="margin-top:20px">Loading…</div>';go(()=>S[k]())}
function loginView(msg){$('#app').hidden=true;$('#login-wrap').innerHTML=`<form class="login" id="lf" style="width:100%"><h1>Admin login</h1><p class="sub">ELIMUHURU administrators only.</p><label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><div class="err">${esc(msg||'')}</div><button class="btn" style="justify-content:center">Log in</button></form>`;
 $('#lf').onsubmit=async e=>{e.preventDefault();try{const r=await api('/auth/login',{method:'POST',body:J(new FormData(e.target))});if(!r.user.roles.includes('admin')){await api('/auth/logout',{method:'POST'});return loginView('This account is not an administrator.')}start(r.user)}catch(er){loginView(er.message)}}}
function start(u){me=u;$('#login-wrap').innerHTML='';$('#app').hidden=false;render()}
$('#menu').onclick=()=>$('#side').classList.toggle('open');
window.addEventListener('hashchange',()=>me&&render());
api('/auth/me').then(r=>r.user&&r.user.roles.includes('admin')?start(r.user):loginView()).catch(()=>loginView());

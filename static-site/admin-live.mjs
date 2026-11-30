import {appendReportMedia} from "./admin-media.mjs";
// Uses the existing single Supabase client; no privileged key in the browser.
import { getUser, onUserChange, signOut, stormwaterAdminClient } from './inspection-backend.mjs';
const db=stormwaterAdminClient();
const $=id=>document.getElementById(id);
const gate=$('admin-gate'),workspace=$('admin-workspace'),msg=$('admin-gate-message'),content=$('admin-content'),status=$('admin-status');
let authorized=false, epoch=0, request=0, loadedMap=false, tab='bmp';
const node=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=String(value);if(cls)e.className=cls;return e;};
const button=(label,fn)=>{const b=node('button',label,'btn btn-muted');b.type='button';b.onclick=fn;return b;};
const date=v=>v?new Date(v).toLocaleString():'—';
const say=v=>status.textContent=v;
async function isAdmin(){if(!db||!await getUser())return false;const {data,error}=await db.rpc('is_stormwater_admin');return !error&&data===true;}
function close(reason){authorized=false;request++;workspace.hidden=true;gate.hidden=false;msg.textContent=reason;content.replaceChildren();$('admin-account').textContent='';}
async function verify(){const ticket=++epoch;try{const u=await getUser();const ok=u&&await isAdmin();if(ticket!==epoch)return;if(!ok){close(u?'Access denied. Your UMBC account does not have administrator privileges.':'Sign in with your UMBC account.');return;}const was=authorized;authorized=true;workspace.hidden=false;gate.hidden=true;$('admin-account').textContent=u.email;if(!loadedMap){loadedMap=true;import('./admin-bmp-map.mjs').catch(()=>{$('bmp-map-status').textContent='Unable to initialize the map.';});}if(!was)render();}catch{if(ticket===epoch)close('Unable to verify administrator privileges. Check your connection.');}}
async function allRows(table,columns){const out=[];for(let start=0;;start+=200){const {data,error}=await db.from(table).select(columns).order('id').range(start,start+199);if(error)throw error;out.push(...data);if(data.length<200)return out;}}
const desc=(a,b)=>String(b.submitted_at||b.created_at||'').localeCompare(String(a.submitted_at||a.created_at||''));
function bmpName(row){const s=row.displayed_snapshot||{}, f=s.form||{}, a=s.arcgis||{};return f.facility_name||f.bmp_name||a.bmp_name||a.Facility_N||a.BMP_Name||s.Facility_N||'BMP '+row.asset_id;}
// Inspection details cards v3
function inlineDetail(fields){content.querySelector('.admin-detail')?.remove();const panel=node('div',null,'admin-detail');panel.append(button('Close details',()=>panel.remove()));for(const [k,v] of fields){panel.append(node('h3',k),node('p',v??'—'));}content.append(panel);void appendReportMedia(panel,fields,db);panel.scrollIntoView({block:'nearest'});}
function setupInspectionCards(){
  if(tab!=='inspections')return;
  const track=node('div',null,'inspection-card-track');
  const list=node('section',null,'inspection-list-card');
  list.setAttribute('aria-label','Inspection reports');
  list.append(...content.childNodes);
  const slot=node('div',null,'inspection-detail-slot');
  slot.inert=true;
  track.append(list,slot);content.append(track);
}
function detail(fields){
  if(tab!=='inspections')return inlineDetail(fields);
  const track=content.querySelector('.inspection-card-track');
  const slot=track?.querySelector('.inspection-detail-slot');
  if(!slot)return;
  const wasOpen=track.classList.contains('inspection-cards-open');
  const opener=document.activeElement;
  const panel=node('section',null,'admin-detail inspection-detail-card');
  panel.setAttribute('aria-labelledby','inspection-card-title');
  const heading=node('h2','Inspection details');heading.id='inspection-card-title';
  const header=node('header',null,'inspection-card-header');
  const closeCard=()=>{
    track.classList.remove('inspection-cards-open');slot.inert=true;
    slot.setAttribute('aria-hidden','true');
    if(opener?.isConnected)opener.focus({preventScroll:true});
    content.scrollTo({left:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  const closeButton=button('Close',closeCard);header.append(heading,closeButton);
  const body=node('div',null,'inspection-card-body');
  for(const [k,v] of fields)body.append(node('h3',k),node('p',v??'—'));
  panel.append(header,body);slot.replaceChildren(panel);void appendReportMedia(body,fields,db);
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeCard();}});
  const show=()=>{
    if(!track.isConnected||!slot.contains(panel))return;
    slot.inert=false;slot.removeAttribute('aria-hidden');track.classList.add('inspection-cards-open');
    closeButton.focus({preventScroll:true});
    // When the cards do not fit, reveal the right card by horizontal scrolling, never overlaying the list.
    setTimeout(()=>{if(!track.isConnected||!track.classList.contains('inspection-cards-open')||!slot.contains(panel))return;const overflow=slot.getBoundingClientRect().right-content.getBoundingClientRect().right;if(overflow>1)content.scrollBy({left:overflow,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});},320);
  };
  if(wasOpen)show();else requestAnimationFrame(()=>requestAnimationFrame(show));
}
function table(headers,rows){const search=node('input',null,'admin-search');search.type='search';search.placeholder='Search records…';search.setAttribute('aria-label','Search records');const wrap=node('div',null,'admin-table-wrap'),t=node('table',null,'admin-table'),head=node('thead'),hr=node('tr'),body=node('tbody');for(const h of headers){const th=node('th',h);th.scope='col';hr.append(th);}head.append(hr);t.append(head,body);wrap.append(t);const draw=()=>{body.replaceChildren();for(const r of rows.filter(r=>r.search.toLowerCase().includes(search.value.toLowerCase()))){const tr=node('tr');for(const v of r.cells){const td=node('td');td.append(v instanceof Node?v:document.createTextNode(String(v??'—')));tr.append(td);}body.append(tr);}if(!body.children.length){const tr=node('tr'),td=node('td','No matching records.');td.colSpan=headers.length;tr.append(td);body.append(tr);}};search.oninput=draw;content.append(search,wrap);draw();if(tab==='inspections')setupInspectionCards();}
function review(tableName,row,choices){const s=node('select');s.setAttribute('aria-label','Review status');for(const value of choices){const o=node('option',value);o.value=value;s.append(o);}s.value=row.review_status;s.onchange=async()=>{const old=row.review_status,next=s.value,ticket=request;s.disabled=true;try{if(!await isAdmin())throw Error('Denied');const {data,error}=await db.from(tableName).update({review_status:next}).eq('id',row.id).select('id,review_status').single();if(error||!data)throw Error('Save failed');row.review_status=data.review_status;if(ticket===request&&authorized){say('Review status saved.');await render();}}catch{s.value=old;if(ticket===request)say('Could not save review status. Refresh and check your permissions.');}finally{s.disabled=false;}};return s;}
async function render(){const ticket=++request;const current=tab;$('bmp-workspace').hidden=current!=='bmp';$('admin-report-workspace').hidden=current==='bmp';content.replaceChildren();say('');document.querySelectorAll('[data-admin-tab]').forEach(b=>{const active=b.dataset.adminTab===current;b.classList.toggle('nav-active',active);b.setAttribute('aria-pressed',String(active));});if(!authorized||current==='bmp')return;content.append(node('h3','Loading records…'));try{if(!await isAdmin()){close('Administrator access is no longer available.');return;}const users=await allRows('users','id,email,role,created_at,last_sign_in_at,email_confirmed_at');const emails=new Map(users.map(u=>[u.id,u.email]));let rows=[];if(current==='inspections')rows=await allRows('inspections','id,asset_id,inspector_id,submitted_at,inspection_type,outcome,notes,displayed_snapshot,review_status,reviewed_at,resolved_at');if(current==='feedback')rows=await allRows('feedback_submissions','id,submitter_id,submitted_at,category,message,review_status,reviewed_at');if(ticket!==request||!authorized)return;content.replaceChildren();const heading=current==='accounts'?'Accounts':current==='inspections'?'Inspection reports':'Feedback inbox';content.append(node('h3',heading),button('Refresh',render));if(current==='accounts'){content.append(node('p',`${users.length} registered accounts · ${users.filter(u=>u.role==='admin').length} administrators`));table(['Email','Role','Registered','Last sign-in','Verified'],users.sort(desc).map(u=>({search:[u.email,u.role].join(' '),cells:[u.email,u.role==='admin'?'Administrator':'Standard user',date(u.created_at),date(u.last_sign_in_at),u.email_confirmed_at?'Yes':'No']})));return;}content.append(node('p',`${rows.length} submitted records`));if(current==='inspections'){table(['BMP','Inspector','Submitted','Result','Review status','Details'],rows.sort(desc).map(r=>({search:[bmpName(r),emails.get(r.inspector_id),r.id,r.inspection_type,r.outcome,r.review_status,r.notes].join(' '),cells:[bmpName(r),emails.get(r.inspector_id)||r.inspector_id,date(r.submitted_at),r.outcome,review('inspections',r,['Submitted','Under Review','Resolved']),button('View',()=>detail([['BMP',bmpName(r)],['Report ID',r.id],['Inspector',emails.get(r.inspector_id)||r.inspector_id],['Inspection type',r.inspection_type],['Result',r.outcome],['Observations and comments',r.notes],['Submitted',date(r.submitted_at)],['Last reviewed',date(r.reviewed_at)],['Resolved',date(r.resolved_at)]]))]})));}else{table(['Submitted by','Category','Submitted','Status','Message'],rows.sort(desc).map(r=>({search:[emails.get(r.submitter_id),r.id,r.category,r.message,r.review_status].join(' '),cells:[emails.get(r.submitter_id)||r.submitter_id,r.category,date(r.submitted_at),review('feedback_submissions',r,['Unread','Reviewed']),button('View',()=>detail([['Feedback ID',r.id],['Submitted by',emails.get(r.submitter_id)||r.submitter_id],['Category',r.category],['Message',r.message],['Submitted',date(r.submitted_at)],['Last reviewed',date(r.reviewed_at)]]))]})));}}catch{if(ticket===request&&authorized){content.replaceChildren(node('h3','Unable to load records'),button('Retry',render));say('Check your database connection and permissions.');}}}
if(gate&&workspace){document.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.adminTab;render();});$('admin-sign-out').onclick=async()=>{close('Signed out.');await signOut();location.replace('login.html');};onUserChange(verify);window.addEventListener('focus',verify);verify();}

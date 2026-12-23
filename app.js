import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_ANON_KEY} from './config.js';
const $=id=>document.getElementById(id);const configured=SUPABASE_URL.startsWith('https://')&&!SUPABASE_URL.includes('HIER_')&&!SUPABASE_ANON_KEY.includes('HIER_');
let pledgeLikes=[];
let db=null,user=null,me=null,profiles=[],items=[],pledges=[],settings=null,partyLocation=null,channel=null,families=[],familyMembers=[],familyCompanions=[],costItems=[];

// Online-Status und dauerhafte letzte Aktivität; nur Admin darf lesen.
const presenceTab=crypto.randomUUID();
let presenceTask=null, presencePaused=false, statusBusy=false, accountStatus=new Map();
function statusMarkup(id){return `<span class="partyAccountStatus" data-account-status="${esc(id)}"></span>`;}
function paintAccountStatus(){
 if(!admin())return;
 document.querySelectorAll('[data-account-status]').forEach(el=>{
  const s=accountStatus.get(el.dataset.accountStatus);
  el.innerHTML=s?`<span class="partyStatusDot ${s.online?'online':'offline'}"></span> ${s.online?'Online':'Offline'}<br>Zuletzt aktiv: ${esc(s.last_seen?fmt(s.last_seen):'Noch nicht erfasst')}`:'Status nicht verfügbar';
 });
}
async function presencePing(){
 if(!user||!db||presencePaused||document.hidden)return;
 if(presenceTask)return presenceTask;
 presenceTask=(async()=>{try{const {error}=await db.rpc('party_presence_ping',{tab_id:presenceTab});if(error)throw error;}catch(e){console.warn(e)}})();
 try{await presenceTask}finally{presenceTask=null;}
}
async function updateAccountStatus(){
 if(!user||!db||!admin()||statusBusy||document.hidden||presencePaused)return;const uid=user.id;statusBusy=true;
 try{const {data,error}=await db.rpc('party_admin_account_activity');if(user?.id!==uid||!admin())return;if(error)throw error;accountStatus=new Map(data.map(s=>[s.user_id,s]));paintAccountStatus();}catch(e){if(user?.id===uid){accountStatus.clear();paintAccountStatus();}console.warn(e)}finally{statusBusy=false;}
}
async function presenceLeave(){
 presencePaused=true;
 if(presenceTask)await presenceTask;
 if(user&&db){try{const {error}=await db.rpc('party_presence_leave',{tab_id:presenceTab});if(error)throw error;}catch(e){console.warn(e)}}
}
async function refreshPresence(){if(document.hidden||presencePaused||!user)return;await presencePing();await updateAccountStatus();}
setInterval(refreshPresence,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPresence()});
window.addEventListener('pageshow',refreshPresence);
window.addEventListener('online',refreshPresence);

const fmt=d=>d?new Date(d).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'–';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=()=>me?.role==='admin';
function notify(msg,error=false){$('notice').hidden=false;$('notice').className=error?'error':'';$('notice').textContent=partyT(msg);clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('notice').hidden=true,8500)}
function fail(e){console.error(e);notify(e?.message||'Ein Fehler ist aufgetreten.',true)}
function zodiac(year){const animals=['🐒','🐓','🐕','🐖','🐀','🐂','🐅','🐇','🐉','🐍','🐎','🐐'];return animals[((year-2004)%12+12)%12]}
function applySettings(){const y=settings?.party_year??new Date().getFullYear();$('yearTop').textContent=`${y} / ${y+1}`;$('footerYear').textContent=`${y} / ${y+1}`;$('zodiac').textContent=zodiac(y+1);$('partySubtitle').textContent=settings?.description||'Gemeinsam planen, gemeinsam feiern';document.querySelector('.hero h1').textContent=settings?.title||'Wer bringt was?';if(settings?.image_path){const {data}=db.storage.from('party-images').getPublicUrl(settings.image_path);document.querySelector('.hero').style.backgroundImage=`linear-gradient(#ffffff33,#ffffff33),url("${data.publicUrl}")`;document.querySelector('.hero').style.backgroundSize='cover';document.querySelector('.hero').style.backgroundPosition='center'}else document.querySelector('.hero').style.backgroundImage='';}
async function load(){if(!user)return;if(await passwordGate())return;const [p,i,g,s,l,f,m,c,ci,pl]=await Promise.all([db.from('profiles').select('*').order('display_name'),db.from('items').select('*').order('name'),db.from('pledges').select('*'),db.from('party_settings').select('*').eq('id',1).single(),db.from('party_location').select('*').eq('id',1).maybeSingle(),db.from('families').select('*').order('name'),db.from('family_members').select('*'),db.from('family_companions').select('*').order('name'),db.from('party_cost_items').select('*'),db.from('pledge_likes').select('*')]);for(const r of [p,i,g,s,l,f,m,c,ci,pl])if(r.error)throw r.error;profiles=p.data;items=i.data;pledges=g.data;pledgeLikes=pl.data;settings=s.data;partyLocation=l.data;families=f.data;familyMembers=m.data;familyCompanions=c.data;costItems=ci.data;me=profiles.find(x=>x.id===user.id);if(!me)throw Error('Dein Profil fehlt. Bitte den Administrator kontaktieren.');$('app').hidden=false;$('authPanel').hidden=true;$('logout').hidden=false;$('admin').hidden=!admin();$('adminLink').hidden=!admin();$('myRole').textContent=admin()?'Administrator':'Gast';$('profileName').value=me.display_name;$('companions').value=me.companions;$('companionNames').value=me.companion_names;$('profileNote').value=me.note;$('profileAgeGroup').value=me.age_group||'adult';$('profileChild6').value=me.child_6_11||0;$('profileChildUnder6').value=me.child_under_6||0;applySettings();render();renderFamilies();renderCosts();renderPartyLocation();translateParty();await readExpenseSnapshot();}
function render(){const year=settings.party_year;const current=items.filter(x=>x.party_year===year);const allQty=current.reduce((a,x)=>a+Math.max(0,x.quantity-pledges.filter(p=>p.item_id===x.id).reduce((s,p)=>s+p.quantity,0)),0);$('statPeople').textContent=profiles.reduce((s,p)=>s+1+Math.max(Number(p.companions)||0,familyCompanions.filter(c=>c.owner_id===p.id).length),0);$('statItems').textContent=current.length;$('statOpen').textContent=allQty;$('guestCount').textContent=`${profiles.length} angemeldet`;
const q=$('search').value.toLocaleLowerCase('de');const cat=$('categoryFilter').value;$('itemsBody').innerHTML=current.filter(x=>(!cat||x.category===cat)&&(!q||[x.name,x.note,x.unit].join(' ').toLocaleLowerCase('de').includes(q))).sort((a,b)=>{const pledged=x=>pledges.some(p=>p.item_id===x.id&&Number(p.quantity)>0);return Number(pledged(b))-Number(pledged(a))||a.name.localeCompare(b.name,'de');}).map(x=>{const ps=pledges.filter(p=>p.item_id===x.id),total=ps.reduce((s,p)=>s+p.quantity,0),open=Math.max(0,x.quantity-total),own=ps.find(p=>p.user_id===user.id),can=admin()||x.created_by===user.id;const names=ps.map(p=>{const likes=pledgeLikes.filter(l=>l.pledge_id===p.id),liked=likes.some(l=>l.user_id===user.id);const who=likes.map(l=>profiles.find(u=>u.id===l.user_id)?.display_name||partyT('Gast')).join(', ');return `<div class="pledgeLikeRow"><span>${esc(profiles.find(u=>u.id===p.user_id)?.display_name||partyT('Gast'))}: ${p.quantity}</span><button type="button" class="pledgeHeart" data-pledge-like="${p.id}" aria-pressed="${liked}" aria-label="${liked?'Like zurücknehmen':'Gefällt mir'}" title="${liked?'Like zurücknehmen':'Gefällt mir'}" style="color:${likes.length?'#e53935':'inherit'}">${likes.length?'♥':'♡'} ${likes.length}</button>${liked?'<span class="pledgeOwnLike">✓</span>':''}<span class="pledgeLikeNames" hidden>${esc(who)}</span>${likes.length?`<button type="button" class="pledgeLikeInfo" aria-label="Wer hat gelikt?" title="Wer hat gelikt?">ⓘ</button>`:''}</div>`}).join('');return `<tr class="itemRow ${total>0?'itemPledged':'itemOpen'}"><td class="itemProgressCell"><div class="progress"><div style="width:${Math.min(100,100*total/x.quantity)}%"></div><span>${total||''}</span></div></td><td class="itemOpenCell">${open}</td><td class="itemInfoCell"><div class="itemName">${esc(x.name)}</div><div class="itemMeta">${esc(x.category)} · ${x.quantity} ${esc(x.unit)} ${x.note?' · '+esc(x.note):''}</div><div class="itemMeta">${names?`<div class="pledgeNames">${names}</div>`:'Noch keine Zusagen'} · Erstellt: ${fmt(x.created_at)}</div></td><td class="itemActionCell"><div class="rowActions"><button class="btn small" data-action="pledge" data-id="${x.id}">${own?'Ändern':'Zusagen'}</button>${can?`<button class="btn small secondary" data-action="edit" data-id="${x.id}">Bearbeiten</button><button class="btn small danger" data-action="delete" data-id="${x.id}">Löschen</button>`:''}${admin()?`<button class="btn small secondary" data-action="manage" data-id="${x.id}">Für Gast zusagen</button>`:''}</div></td></tr>`}).join('')||'<tr><td colspan="4">Keine Einträge gefunden.</td></tr>';
const guestCard=p=>`<article class="guest"><strong>${esc(p.display_name)}</strong>${p.id===user.id?' <span class="tag">Du</span>':''}<p>Personen: ${1+Math.max(Number(p.companions)||0,familyCompanions.filter(c=>c.owner_id===p.id).length)}</p>${p.companion_names?`<p>Begleitung (Profil): ${esc(p.companion_names)}</p>`:''}${p.note?`<p>Hinweis: ${esc(p.note)}</p>`:''}${admin()?statusMarkup(p.id)+`<div class="rowActions" style="margin-top:10px"><button type="button" class="btn small secondary" data-guest-companion="${esc(p.id)}">Begleitung bearbeiten</button></div>`:''}</article>`;
const accepted=familyMembers.filter(x=>x.status==='accepted');const assigned=new Set(accepted.map(x=>x.user_id));
$('guestList').innerHTML=families.map(f=>{const members=accepted.filter(x=>x.family_id===f.id).map(x=>profiles.find(p=>p.id===x.user_id)).filter(Boolean);const companions=familyCompanions.filter(c=>c.family_id===f.id);return members.length||companions.length?`<article class="guest" style="grid-column:1/-1"><h3>👨‍👩‍👧‍👦 ${esc(f.name)}</h3><div class="guestGrid">${members.map(guestCard).join('')}${companions.map(c=>`<article class="guest"><strong>${esc(c.name)}</strong><p class="muted small">${c.age_group==='under_6'?'👶 Kind unter 6 Jahren · kostenlos':c.age_group==='child_6_11'?'🧒 Kind 6–11 Jahre · 50 %':'🧑 Begleitperson ab 12 Jahren · 100 %'} · bei ${esc(profiles.find(p=>p.id===c.owner_id)?.display_name||'Gast')}</p>${admin()?`<a class="btn small secondary" href="#family-card-${esc(f.id)}">In Familien bearbeiten</a>`:''}</article>`).join('')}</div></article>`:''}).join('')+profiles.filter(p=>!assigned.has(p.id)).map(guestCard).join('');
if(admin()){$('partyYear').value=settings.party_year;$('partyTitle').value=settings.title;$('partyDescription').value=settings.description;$('adminGuests').innerHTML=profiles.map(p=>`<div class="adminRow"><div><strong>${esc(p.display_name)}</strong> (${esc(p.role)})<br><small>${1+p.companions} Personen · ${p.age_group==='under_6'?'unter 6':p.age_group==='child_6_11'?'6–11 Jahre':'ab 12 Jahre'}</small>${statusMarkup(p.id)}</div><div class="rowActions"><button class="btn small secondary" data-admin="edit" data-id="${p.id}">Bearbeiten</button>${p.id!==user.id?`<button class="btn small danger" data-admin="remove" data-id="${p.id}">Profil entfernen</button>`:''}</div></div>`).join('');paintAccountStatus()}}
function startRealtime(){if(channel)db.removeChannel(channel);channel=db.channel('party-live').on('postgres_changes',{event:'*',schema:'public',table:'items'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'pledges'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'pledge_likes'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'profiles'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'party_settings'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'party_location'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'families'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'family_members'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'family_companions'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'party_cost_items'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'party_cost_settings'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'party_cost_payments'},refresh).subscribe()}
let refreshPending=false;function refresh(){if(refreshPending)return;refreshPending=true;setTimeout(async()=>{refreshPending=false;try{await load()}catch(e){fail(e)}},350)}
async function passwordGate(){const uid=user?.id;if(!uid)return true;const {data,error}=await db.rpc('party_password_change_required');if(user?.id!==uid)return true;if(error){$('app').hidden=true;throw error} $('passwordChangePanel').hidden=!data;if(data){$('app').hidden=true;$('authPanel').hidden=true;$('logout').hidden=false;me=null;return true}return false}
$('passwordChangeForm').addEventListener('submit',async e=>{e.preventDefault();const b=$('passwordChangeSave'),old=$('temporaryPassword').value,pw=$('personalPassword').value;if(pw!==$('personalPasswordRepeat').value)return notify('Passwörter stimmen nicht überein.',true);if([...pw].length<6||new TextEncoder().encode(pw).length>72||pw===old)return notify('Bitte ein anderes Passwort mit mindestens 6 Zeichen und maximal 72 Bytes wählen.',true);b.disabled=true;try{const {error}=await db.rpc('party_finish_password_change',{old_password:old,new_password:pw});if(error)throw error;e.target.reset();await load();startRealtime();notify('Neues Passwort gespeichert.')}catch(err){fail(err)}finally{b.disabled=false}});
async function onSession(session){if(user?.id!==session?.user?.id){expenseSnapshot=null;expenseReadVersion++;expenseError=false;}user=session?.user??null;if(user)presencePaused=false;if(!user){if($('guestCompanionDialog').open)$('guestCompanionDialog').close();expenseSnapshot=null;expenseReadVersion++;expenseError=false;accountStatus.clear();$('adminCredentialsList').innerHTML='';$('adminCredentialsDialog').close();$('passwordChangePanel').hidden=true;$('passwordChangeForm').reset();me=null;profiles=[];items=[];pledges=[];pledgeLikes=[];$('app').hidden=true;$('authPanel').hidden=false;$('logout').hidden=true;if(channel){db.removeChannel(channel);channel=null}return}try{await presencePing();await load();startRealtime();await updateAccountStatus()}catch(e){fail(e)}}
// Admin: Begleitpersonen direkt in der Gästeliste bearbeiten.
let companionEdit=null,companionEditBusy=false;
function companionSnapshot(p){
 const named=familyCompanions.filter(c=>c.owner_id===p.id);
 const namedYoung=named.filter(c=>c.age_group==='under_6').length;
 const namedHalf=named.filter(c=>c.age_group==='child_6_11').length;
 const rest=Math.max(0,(Number(p.companions)||0)-named.length);
 const young=Math.min(rest,Math.max(0,(Number(p.child_under_6)||0)-namedYoung));
 const half=Math.min(rest-young,Math.max(0,(Number(p.child_6_11)||0)-namedHalf));
 return {named,namedYoung,namedHalf,rest,young,half,total:named.length+rest};
}
function companionSignature(p,s){
 return JSON.stringify([p.companions,p.companion_names,p.child_under_6,p.child_6_11,s.named.map(c=>[c.id,c.name,c.age_group,c.family_id]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);
}
function openGuestCompanions(id){
 if(!admin()||!user||companionEditBusy)return;
 const p=profiles.find(x=>x.id===id);if(!p)return;
 const s=companionSnapshot(p);
 companionEdit={uid:user.id,id:p.id,signature:companionSignature(p,s)};
 $('guestCompanionTitle').textContent='Begleitung – '+p.display_name;
 $('guestCompanionNamed').textContent=s.named.length?'Bereits einzeln erfasst: '+s.named.map(c=>c.name).join(', ')+' ('+s.named.length+'). Diese Personen sind in den Zahlen unten bereits enthalten. Namen und Alter einzelner Familienpersonen bitte im Reiter Familien ändern.':'Keine Begleitpersonen einzeln erfasst.';
 $('guestCompanionCount').min=String(s.named.length);
 $('guestCompanionCount').value=String(s.total);
 $('guestCompanionUnder6').min=String(s.namedYoung);
 $('guestCompanionUnder6').value=String(s.namedYoung+s.young);
 $('guestCompanionHalf').min=String(s.namedHalf);
 $('guestCompanionHalf').value=String(s.namedHalf+s.half);
 $('guestCompanionNames').value=p.companion_names||'';
 $('guestCompanionError').textContent='';
 $('guestCompanionDialog').showModal();
}
$('guestList').addEventListener('click',e=>{
 const b=e.target.closest('button[data-guest-companion]');if(b&&admin())openGuestCompanions(b.dataset.guestCompanion);
});
$('guestCompanionCancel').addEventListener('click',()=>{if(!companionEditBusy)$('guestCompanionDialog').close()});
$('guestCompanionDialog').addEventListener('cancel',e=>{if(companionEditBusy)e.preventDefault()});
$('guestCompanionDialog').addEventListener('close',()=>{companionEdit=null});
$('guestCompanionForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!admin()||!user||!companionEdit||companionEditBusy||companionEdit.uid!==user.id)return;
 const p=profiles.find(x=>x.id===companionEdit.id);if(!p)return;
 const s=companionSnapshot(p),err=$('guestCompanionError');
 if(companionEdit.signature!==companionSignature(p,s)){err.textContent='Die Begleitung wurde zwischenzeitlich geändert. Bitte Fenster schließen und erneut öffnen.';return}
 const fields=['guestCompanionCount','guestCompanionUnder6','guestCompanionHalf'];
 const vals=fields.map(id=>$(id).value.trim());
 const [total,young,half]=vals.map(Number);
 const names=$('guestCompanionNames').value.trim();
 if(vals.some(v=>!/^\d+$/.test(v))||[total,young,half].some(v=>!Number.isInteger(v)||v<0||v>50)||total<s.named.length||young<s.namedYoung||half<s.namedHalf||young+half>total||total-young-half<s.named.length-s.namedYoung-s.namedHalf){
  err.textContent='Bitte gültige Personenzahlen eingeben. Bereits einzeln erfasste Erwachsene und Kinder müssen enthalten sein.';return;
 }
 if(names.length>500){err.textContent='Die Begleitnamen dürfen höchstens 500 Zeichen enthalten.';return}
 const countChanged=total!==s.total||young!==s.namedYoung+s.young||half!==s.namedHalf+s.half;
 if(countChanged&&expenseSnapshot?.released&&!confirm('Die Kosten sind bereits freigegeben. Die Änderung kann die Beiträge aller Gäste neu berechnen. Fortfahren?'))return;
 // Das bestehende Datenmodell zählt namentliche Familienpersonen und Profilangaben
 // überlappend. Unveränderte Zahlen bleiben unverändert, damit keine Altdaten migrieren.
 const payload={companion_names:names};
 if(countChanged){payload.companions=total;payload.child_under_6=young;payload.child_6_11=half;}
 companionEditBusy=true;$('guestCompanionSave').disabled=true;$('guestCompanionCancel').disabled=true;
 try{
  const {error}=await db.from('profiles').update(payload).eq('id',p.id).select('id').single();
  if(error)throw error;
  $('guestCompanionDialog').close();notify('Begleitpersonen aktualisiert.');await load();
 }catch(e){err.textContent=e?.message||'Speichern fehlgeschlagen.';fail(e)}
 finally{companionEditBusy=false;$('guestCompanionSave').disabled=false;$('guestCompanionCancel').disabled=false}
});
// Familienverwaltung: Gast kann gründen/einladen, Beitritt nur nach Bestätigung; Admin darf alles.
function renderFamilies(){
 const accepted=familyMembers.filter(m=>m.status==='accepted');
 const mine=accepted.find(m=>m.user_id===user.id);
 const pending=familyMembers.filter(m=>m.user_id===user.id&&m.status==='pending');
 $('familyInvitations').innerHTML=pending.map(m=>{const f=families.find(f=>f.id===m.family_id);return f?`<div class="adminRow"><strong>Einladung: ${esc(f.name)}</strong><div class="rowActions"><button class="btn small" data-family-action="accept" data-member-id="${m.id}">Beitreten</button><button class="btn small secondary" data-family-action="decline" data-member-id="${m.id}">Ablehnen</button></div></div>`:''}).join('');
 $('familyManagement').innerHTML=families.map(f=>{
  const members=familyMembers.filter(m=>m.family_id===f.id);
  const canManage=admin()||f.created_by===user.id;
  const canAdd=canManage;
  const options=profiles.filter(p=>!members.some(m=>m.user_id===p.id)&&!accepted.some(m=>m.user_id===p.id)).map(p=>`<option value="${p.id}">${esc(p.display_name)}</option>`).join('');
  const companions=familyCompanions.filter(c=>c.family_id===f.id);
  const mayAddCompanion=admin()||accepted.some(m=>m.family_id===f.id&&m.user_id===user.id);
  const ownerOptions=admin()?profiles.map(p=>`<option value="${p.id}">${esc(p.display_name)}</option>`).join(''):`<option value="${user.id}">${esc(me.display_name)}</option>`;
  const ageText=c=>c.age_group==='under_6'?'Unter 6 · kostenlos':c.age_group==='child_6_11'?'6–11 · halber Beitrag':'Ab 12 · voller Beitrag';
  const companionRow=c=>`<div class="adminRow"><span><strong>${esc(c.name)}</strong><br><small class="muted">${ageText(c)} · zugeordnet: ${esc(profiles.find(p=>p.id===c.owner_id)?.display_name||'Gast')}</small></span>${admin()||c.owner_id===user.id?`<span class="rowActions"><button class="btn small secondary" data-companion-action="rename" data-companion-id="${c.id}">Bearbeiten</button>${admin()?`<button class="btn small secondary" data-companion-action="move" data-companion-id="${c.id}">Verschieben</button>`:''}<button class="btn small danger" data-companion-action="remove" data-companion-id="${c.id}">Entfernen</button></span>`:''}</div>`;
  const adults=companions.filter(c=>!['under_6','child_6_11'].includes(c.age_group));
  const children=companions.filter(c=>['under_6','child_6_11'].includes(c.age_group));
  const form=(type)=>`<form class="actions" data-companion-form="${f.id}" data-person-type="${type}"><input aria-label="Name" name="companionName" maxlength="80" required placeholder="${type==='child'?'Name des Kindes':'Name des Familienangehörigen / der Begleitperson'}"><select name="companionAge" aria-label="Altersgruppe">${type==='child'?'<option value="child_6_11">6–11 Jahre (50 %)</option><option value="under_6">Unter 6 Jahren (kostenlos)</option>':'<option value="adult">Ab 12 Jahren (100 %)</option>'}</select>${admin()?`<select name="companionOwner" aria-label="Gehört zu Gast">${ownerOptions}</select>`:''}<button class="btn small" type="submit">${type==='child'?'Kind hinzufügen':'Person hinzufügen'}</button></form>`;
  return `<article id="family-card-${esc(f.id)}" class="guest" style="margin-top:14px;grid-column:1/-1;scroll-margin-top:85px"><h3>👨‍👩‍👧‍👦 ${esc(f.name)}</h3><h4>👤 Angemeldete Mitglieder (${members.filter(m=>m.status==='accepted').length})</h4><div>${members.map(m=>{const p=profiles.find(p=>p.id===m.user_id);const canRemove=admin()||m.user_id===user.id||(canManage&&m.status==='pending');return `<div class="adminRow"><span>${esc(p?.display_name||'Gast')} <small class="muted">${m.status==='pending'?'(eingeladen)':p?.age_group==='under_6'?'· unter 6':p?.age_group==='child_6_11'?'· 6–11 Jahre':'· ab 12 Jahren'}</small></span>${canRemove?`<button class="btn small secondary" data-family-action="remove" data-member-id="${m.id}">${m.user_id===user.id?'Verlassen':'Entfernen'}</button>`:''}</div>`}).join('')}</div><h4>🧑 Familienangehörige & Begleitpersonen ab 12 Jahren (${adults.length})</h4>${adults.map(companionRow).join('')||'<p class="muted small">Noch keine eingetragen.</p>'}${mayAddCompanion?form('adult'):''}<h4>🧒 Kinder (${children.length})</h4>${children.map(companionRow).join('')||'<p class="muted small">Noch keine eingetragen.</p>'}${mayAddCompanion?form('child'):''}${canAdd?`<div class="actions"><select data-family-select="${f.id}" aria-label="Gast auswählen"><option value="">Person auswählen</option>${options}</select><button class="btn small" data-family-action="invite" data-family-id="${f.id}">${admin()?'Zuordnen':'Einladen'}</button><button class="btn small secondary" data-family-action="rename" data-family-id="${f.id}">Umbenennen</button><button class="btn small danger" data-family-action="delete" data-family-id="${f.id}">Familie löschen</button></div>`:''}</article>`;
 }).join('')||'<p class="muted">Noch keine Familien angelegt.</p>';
 $('familyCreateForm').hidden=!!mine&&!admin();
}
// Begleitpersonen: normale Gäste verwalten nur ihre eigenen Einträge in ihrer Familie.
$('familien').addEventListener('submit',async e=>{
 const form=e.target.closest('form[data-companion-form]');if(!form)return;
 e.preventDefault();if(!user)return;
 const fid=form.dataset.companionForm;
 if(!admin()&&!familyMembers.some(m=>m.family_id===fid&&m.user_id===user.id&&m.status==='accepted'))return notify('Du musst Mitglied dieser Familie sein.',true);
 const name=form.elements.companionName.value.trim();if(!name||name.length>80)return notify('Bitte einen Namen mit höchstens 80 Zeichen eingeben.',true);
 const owner_id=admin()?form.elements.companionOwner.value:user.id;
 if(!profiles.some(p=>p.id===owner_id))return notify('Gast nicht gefunden.',true);if(!['adult','child_6_11','under_6'].includes(form.elements.companionAge.value))return notify('Ungültige Altersgruppe.',true);
 const {error}=await db.from('family_companions').insert({family_id:fid,owner_id,name,age_group:form.elements.companionAge.value});
 if(error)return fail(error);notify('Begleitperson hinzugefügt.');refresh();
});
$('familien').addEventListener('click',async e=>{
 const b=e.target.closest('button[data-companion-action]');if(!b||!user)return;
 const c=familyCompanions.find(c=>c.id===b.dataset.companionId);if(!c||(!admin()&&c.owner_id!==user.id))return;
 const action=b.dataset.companionAction;let result;
 if(action==='rename'){
  const name=prompt('Name der Begleitperson:',c.name)?.trim();if(!name)return;
  if(name.length>80)return notify('Name zu lang.',true);
  const age=prompt('Altersgruppe ändern: 1 = ab 12 Jahren, 2 = Kind 6–11 Jahre, 3 = Kind unter 6 Jahren',c.age_group==='child_6_11'?'2':c.age_group==='under_6'?'3':'1');if(age===null)return;const age_group={'1':'adult','2':'child_6_11','3':'under_6'}[age];if(!age_group)return notify('Ungültige Altersgruppe.',true);result=await db.from('family_companions').update({name,age_group}).eq('id',c.id);
 }else if(action==='remove'){
  if(!confirm(`Begleitperson „${c.name}“ aus der Familie entfernen?`))return;
  result=await db.from('family_companions').delete().eq('id',c.id);
 }else if(action==='move'&&admin()){
  const names=families.map((f,i)=>`${i+1}: ${f.name}`).join('\n');
  const n=prompt(`In welche Familie soll „${c.name}“ verschoben werden?\n${names}\nNummer eingeben:`);
  if(n===null)return;const target=families[Number(n)-1];if(!target)return notify('Ungültige Familie.',true);
  result=await db.from('family_companions').update({family_id:target.id}).eq('id',c.id);
 }else return;
 if(result.error)return fail(result.error);notify('Begleitperson aktualisiert.');refresh();
});

$('familyCreateForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!user)return;
 const name=$('familyName').value.trim();if(!name)return;
 if(!admin()&&familyMembers.some(m=>m.user_id===user.id&&m.status==='accepted'))return notify('Du bist bereits Mitglied einer Familie.',true);
 const {data,error}=await db.from('families').insert({name,created_by:user.id}).select('id').single();
 if(error)return fail(error);
 const r=await db.from('family_members').insert({family_id:data.id,user_id:user.id,status:'accepted',invited_by:user.id});
 if(r.error)return fail(r.error);
 $('familyName').value='';notify('Familie erstellt.');refresh();
});
$('familien').addEventListener('click',async e=>{
 const b=e.target.closest('button[data-family-action]');if(!b||!user)return;
 const action=b.dataset.familyAction,id=b.dataset.memberId,fid=b.dataset.familyId;
 const membership=familyMembers.find(m=>m.id===id),family=families.find(f=>f.id===fid);
 let result;
 if(action==='accept'){
  if(!membership||membership.user_id!==user.id)return;
  if(familyMembers.some(m=>m.user_id===user.id&&m.status==='accepted'))return notify('Bitte verlasse zuerst deine bisherige Familie.',true);
  result=await db.from('family_members').update({status:'accepted'}).eq('id',id).eq('user_id',user.id);
 }else if(action==='decline'||action==='remove'){
  if(!membership)return;
  if(!admin()&&membership.user_id!==user.id&&!(families.find(f=>f.id===membership.family_id)?.created_by===user.id&&membership.status==='pending'))return;
  result=await db.from('family_members').delete().eq('id',id);
 }else if(action==='invite'){
  if(!family||(family.created_by!==user.id&&!admin()))return;
  const target=document.querySelector(`select[data-family-select="${fid}"]`)?.value;
  if(!target)return notify('Bitte eine Person auswählen.',true);
  if(familyMembers.some(m=>m.user_id===target&&m.status==='accepted'))return notify('Diese Person gehört bereits zu einer Familie.',true);
  result=await db.from('family_members').insert({family_id:fid,user_id:target,status:admin()?'accepted':'pending',invited_by:user.id});
 }else if(action==='rename'){
  if(!family||(family.created_by!==user.id&&!admin()))return;
  const name=prompt('Neuer Familienname:',family.name)?.trim();if(!name)return;
  result=await db.from('families').update({name}).eq('id',fid);
 }else if(action==='delete'){
  if(!family||(family.created_by!==user.id&&!admin()))return;
  if(!confirm(`Familie „${family.name}“ wirklich löschen? Die Benutzerkonten und Zusagen bleiben erhalten.`))return;
  result=await db.from('families').delete().eq('id',fid);
 }else return;
 if(result.error)return fail(result.error);
 notify('Familienverwaltung aktualisiert.');refresh();
});


// Auslagen und Abrechnung: serverseitige, rollenabhängige Momentaufnahme.
const euro=n=>(Number(n)||0).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
const money=c=>euro(Number(c)/100);
let expenseSnapshot=null,expenseBusy=false,expenseReadVersion=0,expenseError=false;
const expenseStatuses={pending:'Wartet auf Genehmigung',approved:'Genehmigt',rejected:'Abgelehnt / widerrufen',withdrawn:'Zurückgezogen'};
function costCents(input){
 const v=String(input??'').trim().replace(',','.');
 if(!/^\d{1,7}(\.\d{1,2})?$/.test(v))return null;
 const [whole,fraction='']=v.split('.'), cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return cents>=1&&cents<=100000000?cents:null;
}
async function readExpenseSnapshot(){
 if(!user||!settings||!me)return;
 const uid=user.id,year=settings.party_year,seq=++expenseReadVersion;
 try{
  const {data,error}=await db.rpc('party_expense_snapshot');
  if(seq!==expenseReadVersion||user?.id!==uid||settings?.party_year!==year)return;
  if(error)throw error;
  if(!data||Number(data.year)!==Number(year))throw Error('Abrechnung gehört zu einem anderen Partyjahr.');
  expenseSnapshot=data;expenseError=false;renderCosts();
 }catch(e){if(seq!==expenseReadVersion||user?.id!==uid)return;expenseSnapshot=null;expenseError=true;renderCosts();console.warn(e)}
}
function saldoText(g){
 const n=Number(g.net_cents);
 return n>0?'Noch zu zahlen: '+money(n):n<0?'Erstattung offen: '+money(-n):'Ausgeglichen: '+money(0);
}
function accountDetails(g){
 return `<p>${Number(g.units)/2} Kostenanteile · Beitrag: <strong>${money(g.share_cents)}</strong></p><p>Genehmigte Auslagen: ${money(g.credit_cents)}<br>Bereits bezahlt: ${money(g.paid_cents)}<br>Bereits erstattet: ${money(g.refund_cents)}</p><p><strong>${esc(saldoText(g))}</strong></p>`;
}
function renderCosts(){
 if(!$('kosten')||!settings)return;
 const s=expenseSnapshot,ready=!!s&&Number(s.year)===Number(settings.party_year),released=ready&&s.released;
 $('costAdmin').hidden=!admin()||!ready;$('costGuest').hidden=admin();
 $('expenseForm').hidden=!ready;$('expenseList').innerHTML='';
 $('costStatus').textContent=ready?(released?'Freigegeben':'Entwurf'):'Nicht verfügbar';
 $('expenseUnavailable').hidden=ready;
 $('expenseUnavailable').textContent=expenseError?'Abrechnung derzeit nicht verfügbar. Bitte den Administrator kontaktieren (SQL-Migration 03 prüfen).':'Abrechnung wird geladen …';
 if(!ready){$('costGuest').innerHTML='';return}
 const claims=s.claims||[],groups=s.accounts||[];
 $('expenseList').innerHTML=claims.map(c=>{
  const buttons=[];
  if(c.status==='pending'&&c.owner_id===user.id)buttons.push(`<button class="btn small secondary" data-expense-action="withdraw" data-id="${esc(c.id)}">Zurückziehen</button>`);
  if(admin()&&c.status==='pending')buttons.push(`<button class="btn small" data-expense-action="approve" data-id="${esc(c.id)}">Genehmigen</button><button class="btn small danger" data-expense-action="reject" data-id="${esc(c.id)}">Ablehnen</button>`);
  if(admin()&&c.status==='approved')buttons.push(`<button class="btn small danger" data-expense-action="reverse" data-id="${esc(c.id)}">Genehmigung widerrufen</button>`);
  return `<article class="guest"><strong>${esc(c.title)} · ${money(c.cents)}</strong><p class="muted small">${admin()?esc(c.owner_name)+' · ':''}${fmt(c.created_at)} · ${esc(expenseStatuses[c.status]||c.status)}</p>${c.note?`<p>${esc(c.note)}</p>`:''}${c.status==='approved'?`<p class="small">Verrechnet auf: ${esc(c.group_label)}</p>`:''}<div class="rowActions">${buttons.join('')}</div></article>`;
 }).join('')||'<p class="muted">Noch keine Auslagen eingereicht.</p>';
 $('expenseHeading').textContent=admin()?`Auslagen zur Prüfung (${claims.filter(c=>c.status==='pending').length} offen)`:'Meine eingereichten Auslagen';
 if(admin()){
  const total=Number(s.base_cents)+Number(s.approved_cents),units=groups.reduce((n,g)=>n+Number(g.units),0);
  $('costTotal').textContent=money(total);$('costBase').textContent=money(s.base_cents);$('costApproved').textContent=money(s.approved_cents);
  $('costPerAdult').textContent=units?money(total*2/units):'–';
  $('costRefundOpen').textContent=money(groups.reduce((n,g)=>n+Math.max(0,-Number(g.net_cents)),0));
  $('costReceiveOpen').textContent=money(groups.reduce((n,g)=>n+Math.max(0,Number(g.net_cents)),0));
  $('costRelease').textContent=released?'🔒 Freigabe zurücknehmen':'🔓 Kosten freigeben';
  $('costRelease').disabled=!released&&units===0;
  $('costWarning').hidden=!released;
  $('costEntries').innerHTML=costItems.filter(x=>x.party_year===settings.party_year).map(x=>`<div class="adminRow"><span>${esc(x.title)} · <strong>${euro(x.amount)}</strong></span><div class="rowActions"><button class="btn small secondary" data-cost-action="edit" data-id="${esc(x.id)}">Bearbeiten</button><button class="btn small danger" data-cost-action="delete" data-id="${esc(x.id)}">Löschen</button></div></div>`).join('')||'<p class="muted">Noch keine direkten Ausgaben eingetragen.</p>';
  $('costAccounts').innerHTML=[...groups].sort((a,b)=>Number(a.net_cents)-Number(b.net_cents)).map(g=>{
   const net=Number(g.net_cents),k=esc(g.group_key),disabled=!released?'disabled':'';
   return `<article class="guest"><strong>${esc(g.label)}</strong>${g.active?'':'<p class="muted small">Ehemaliges Konto – Buchungen bleiben hier erhalten.</p>'}${accountDetails(g)}<div class="rowActions">${net>0?`<button class="btn small" data-cost-action="pay-full" data-group="${k}" ${disabled}>Rest erhalten</button><button class="btn small secondary" data-cost-action="payment" data-group="${k}" ${disabled}>Teilzahlung</button>`:net<0?`<button class="btn small" data-cost-action="refund-full" data-group="${k}" ${disabled}>Rest erstatten</button><button class="btn small secondary" data-cost-action="refund" data-group="${k}" ${disabled}>Teilerstattung</button>`:''}<button class="btn small secondary" data-cost-action="history" data-group="${k}">Buchungen anzeigen</button></div></article>`;
  }).join('')||'<p class="muted">Keine Konten vorhanden.</p>';
 }else{
  const mine=groups[0];
  $('costGuest').innerHTML=released&&mine?`<h3>${esc(mine.label)}</h3>${accountDetails(mine)}<p class="muted small">Kinder unter 6: kostenlos · 6–11 Jahre: halber Beitrag · ab 12: voller Beitrag. Bei Familien gilt der gemeinsame Saldo.</p>`:released?'<p>Kein Abrechnungskonto gefunden. Bitte den Administrator kontaktieren.</p>':'<p class="muted">Dein Nettosaldo erscheint nach der Kostenfreigabe. Auslagen kannst du jetzt schon einreichen.</p>';
 }
}
async function expenseAction(action,extra={},success='Gespeichert.'){
 if(expenseBusy||!expenseSnapshot)return false;
 expenseBusy=true;
 try{
  const {error}=await db.rpc('party_expense_action',{action,request_id:crypto.randomUUID(),expected_year:expenseSnapshot.year,...extra});
  if(error)throw error;
  await readExpenseSnapshot();notify(success);return true;
 }catch(e){fail(e);await readExpenseSnapshot();return false}
 finally{expenseBusy=false}
}
$('expenseForm').addEventListener('submit',async e=>{
 e.preventDefault();const title=$('expenseTitle').value.trim(),cents=costCents($('expenseAmount').value),note=$('expenseNote').value.trim();
 if(!title||!cents)return notify('Bitte Bezeichnung und gültigen Centbetrag eingeben.',true);
 const button=$('expenseSubmit');button.disabled=true;
 try{if(await expenseAction('submit',{p_title:title,p_note:note,amount_cents:cents},'Auslage eingereicht.'))e.target.reset()}finally{button.disabled=false}
});
$('expenseList').addEventListener('click',async e=>{
 const b=e.target.closest('button[data-expense-action]');if(!b||expenseBusy)return;
 const action=b.dataset.expenseAction,c=expenseSnapshot?.claims.find(x=>x.id===b.dataset.id);if(!c)return;
 if(action==='approve'&&!confirm(`„${c.title}“ (${money(c.cents)}) genehmigen? Bitte prüfen, dass der Beleg nicht bereits bei den direkten Ausgaben erfasst wurde. Der Betrag wird automatisch zu den Gesamtkosten addiert.`))return;
 if(action==='reverse'&&!confirm('Genehmigung widerrufen? Gesamtkosten und Nettosalden ändern sich; bereits gebuchte Zahlungen und Erstattungen bleiben bestehen.'))return;
 if(['reject','withdraw'].includes(action)&&!confirm('Auslage wirklich '+(action==='reject'?'ablehnen':'zurückziehen')+'?'))return;
 await expenseAction(action,{target_id:c.id},'Auslage aktualisiert.');
});
$('costForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!admin())return;
 const selected=$('costCategory').value,title=selected==='Eigener Text'?$('costCustom').value.trim():selected,cents=costCents($('costAmount').value);
 if(!title||!cents)return notify('Bitte Bezeichnung und gültigen Betrag eingeben.',true);
 if(!confirm('Direkte Ausgabe speichern? Gast-Auslagen bitte ausschließlich über ihre Genehmigung verbuchen.'))return;
 const button=e.target.querySelector('button[type=submit]');button.disabled=true;
 try{const {error}=await db.from('party_cost_items').insert({party_year:settings.party_year,title,amount:cents/100,created_by:user.id});if(error)throw error;
 $('costAmount').value='';$('costCustom').value='';notify('Kostenposition gespeichert.');await load()}catch(e){fail(e)}finally{button.disabled=false}
});
$('costCategory').addEventListener('change',()=>{$('costCustomWrap').hidden=$('costCategory').value!=='Eigener Text'});
$('costRelease').addEventListener('click',async()=>{
 if(!admin()||!expenseSnapshot)return;
 const release=!expenseSnapshot.released;
 if(!confirm(release?'Kosten jetzt freigeben? Gäste sehen dann ihren eigenen Nettosaldo.':'Freigabe zurücknehmen? Gäste sehen dann ihren Nettosaldo nicht mehr.'))return;
 await expenseAction(release?'release':'unrelease',{},release?'Kosten freigegeben.':'Kosten wieder gesperrt.');
});
$('costEntries').addEventListener('click',async e=>{
 const b=e.target.closest('button[data-cost-action]');if(!b||!admin()||b.disabled)return;
 const x=costItems.find(x=>String(x.id)===b.dataset.id);if(!x)return;
 let r;b.disabled=true;
 try{
  if(b.dataset.costAction==='delete'){if(!confirm(`„${x.title}“ wirklich löschen?`))return;r=await db.from('party_cost_items').delete().eq('id',x.id)}
  else{const title=prompt('Kostenposition:',x.title)?.trim();if(!title)return;const val=prompt('Betrag in Euro:',x.amount);if(val===null)return;const cents=costCents(val);if(!cents)return notify('Ungültiger Betrag.',true);r=await db.from('party_cost_items').update({title,amount:cents/100}).eq('id',x.id)}
  if(r.error)throw r.error;notify('Kosten aktualisiert.');await load();
 }catch(e){fail(e)}finally{b.disabled=false}
});
$('costAccounts').addEventListener('click',async e=>{
 const b=e.target.closest('button[data-cost-action]');if(!b||!admin()||expenseBusy||!expenseSnapshot)return;
 const key=b.dataset.group,action=b.dataset.costAction,g=expenseSnapshot.accounts.find(x=>x.group_key===key);if(!g)return;
 if(action==='history'){
  const list=expenseSnapshot.history.filter(p=>p.group_key===key);
  const lines=list.map((p,i)=>`${i+1}. ${p.kind==='refund'?'Erstattung':'Zahlung'}: ${money(p.cents)} · ${fmt(p.created_at)}${p.voided?' · STORNIERT':''}${p.legacy?' · Altbuchung':''}`).join('\n');
  const choice=prompt(`${lines||'Noch keine Buchungen.'}\n\nZum Stornieren Nummer eingeben; sonst Abbrechen.`);
  if(choice===null||!choice.trim())return;const p=list[Number(choice)-1];if(!p||p.voided)return notify('Ungültige oder bereits stornierte Buchung.',true);
  if(!confirm('Buchung wirklich '+(p.legacy?'löschen':'stornieren')+'? Nur bei einer fehlerhaften Buchung, nicht für tatsächlich geflossenes Geld.'))return;
  await expenseAction(p.legacy?'delete_legacy':'void',{target_id:p.id},'Buchung korrigiert.');return;
 }
 const refund=action.startsWith('refund'),max=refund?-Number(g.net_cents):Number(g.net_cents);
 if(max<=0||!expenseSnapshot.released)return;
 let cents=max;
 if(!action.endsWith('-full')){
  const val=prompt(`${refund?'Ausgezahlten':'Erhaltenen'} Betrag in Euro (max. ${money(max)}):`);if(val===null)return;
  cents=costCents(val);if(!cents||cents>max)return notify('Ungültiger Betrag oder größer als der offene Saldo.',true);
 }
 if(!confirm(`${g.label}: ${money(cents)} ${refund?'bereits ausgezahlt':'bereits erhalten'} und jetzt verbuchen?`))return;
 await expenseAction(refund?'refund':'payment',{target_id:key,amount_cents:cents,expected_net:Number(g.net_cents)},refund?'Erstattung verbucht.':'Zahlung verbucht.');
});
// Private Tabellen werden nicht per Realtime veröffentlicht. Nur Abrechnungsdaten nachladen.
setInterval(()=>{if(!document.hidden&&!expenseBusy&&user&&me)readExpenseSnapshot()},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!expenseBusy&&user&&me)readExpenseSnapshot()});

async function boot(){if(!configured){notify('Einrichtung fehlt: Bitte config.js mit Supabase-Projekt-URL und Publishable/Anon-Key ausfüllen.',true);return}db=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});const {data,error}=await db.auth.getSession();if(error)fail(error);await onSession(data?.session);db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='USER_UPDATED')setTimeout(()=>onSession(session),0)});if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn)}
async function partyCredentials(){
 const first=$('authName').value.trim().replace(/\s+/g,' '), last=$('authLastName').value.trim().replace(/\s+/g,' ');
 if(!first||!last||first.length+last.length>79)throw Error('Bitte Vor- und Nachnamen eingeben (zusammen höchstens 79 Zeichen).');
 const key=first.toLowerCase()+'|'+last.toLowerCase().replace(/\.$/,'');
 if(!last.replace(/\.$/,'')||first.includes('|')||last.includes('|'))throw Error('Ungültiger Name.');
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 const email=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')+'@party-login.example.com';
 return {email,name:first+' '+last,password:$('authPassword').value};
}
$('authForm').addEventListener('submit',async e=>{e.preventDefault();if(!db){notify('Keine Supabase-Verbindung. Bitte config.js und Internetverbindung prüfen.',true);return}const btn=$('loginBtn');btn.disabled=true;btn.textContent='Anmeldung läuft …';notify('Verbindung zu Supabase wird geprüft …');try{const {email,password}=await partyCredentials();const result=await Promise.race([db.auth.signInWithPassword({email,password}),new Promise((_,reject)=>setTimeout(()=>reject(Error('Zeitüberschreitung nach 20 Sekunden. Bitte Internetverbindung, Supabase-URL und API-Key prüfen.')),20000))]);if(result.error)fail(result.error);else{notify('Anmeldung erfolgreich. Daten werden geladen …');await onSession(result.data.session)}}catch(err){fail(err)}finally{btn.disabled=false;btn.textContent='Anmelden'}});
$('registerBtn').addEventListener('click',async()=>{if(!db)return;const b=$('registerBtn');b.disabled=true;try{const {name,email,password}=await partyCredentials();if(password.length<8)throw Error('Bitte ein Passwort mit mindestens 8 Zeichen wählen.');const {data,error}=await db.auth.signUp({email,password,options:{data:{display_name:name}}});if(error)throw error;if(!data.session)throw Error('Keine Anmeldung möglich. Bitte Administrator kontaktieren.');notify('Konto erstellt und angemeldet.');await onSession(data.session)}catch(e){fail(e)}finally{b.disabled=false}});
$('resetBtn').addEventListener('click',()=>notify('Bitte wende dich an den Administrator, wenn du dein Passwort vergessen hast.'));
$('logout').addEventListener('click',async()=>{await presenceLeave();const {error}=await db.auth.signOut();if(error){presencePaused=false;refreshPresence();fail(error)}});
$('profileForm').addEventListener('submit',async e=>{e.preventDefault();const payload={display_name:$('profileName').value.trim(),companions:Number($('companions').value),companion_names:$('companionNames').value.trim(),note:$('profileNote').value.trim(),age_group:$('profileAgeGroup').value,child_6_11:Number($('profileChild6').value),child_under_6:Number($('profileChildUnder6').value)};if(!payload.display_name)return notify('Name fehlt.',true);if(payload.child_6_11<0||payload.child_under_6<0||payload.child_6_11+payload.child_under_6>payload.companions)return notify('Die Anzahl der Kinder darf nicht größer als die Begleitpersonen-Zahl sein.',true);const {error}=await db.from('profiles').update(payload).eq('id',user.id);if(error)fail(error);else{notify('Dein Profil wurde gespeichert.');refresh()}});
$('search').addEventListener('input',()=>{if(settings){render();translateParty()}});$('categoryFilter').addEventListener('change',()=>{if(settings){render();translateParty()}});
function openItem(item){$('itemId').value=item?.id||'';$('dialogTitle').textContent=item?'Wunsch bearbeiten':'Wunsch hinzufügen';$('itemName').value=item?.name||'';$('itemCategory').value=item?.category||'Speisen';$('itemQuantity').value=item?.quantity||1;$('itemUnit').value=item?.unit||'';$('itemNote').value=item?.note||'';$('editDialog').showModal()}
$('newItem').onclick=()=>openItem(null);$('closeDialog').onclick=()=>$('editDialog').close();$('closePledge').onclick=()=>$('pledgeDialog').close();
$('itemForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('itemId').value;const payload={name:$('itemName').value.trim(),category:$('itemCategory').value,quantity:Number($('itemQuantity').value),unit:$('itemUnit').value.trim(),note:$('itemNote').value.trim()};const r=id?await db.from('items').update(payload).eq('id',id):await db.from('items').insert({...payload,party_year:settings.party_year,created_by:user.id});if(r.error)return fail(r.error);$('editDialog').close();notify('Wunsch gespeichert.');refresh()});
$('itemsBody').addEventListener('click',async e=>{const b=e.target.closest('button[data-action]');if(!b)return;const x=items.find(i=>i.id===b.dataset.id);if(!x)return;const act=b.dataset.action;if(act==='edit'){if(admin()||x.created_by===user.id)openItem(x);return}if(act==='delete'){if(!confirm(`„${x.name}“ wirklich löschen? Auch alle Zusagen dazu werden gelöscht.`))return;const {error}=await db.from('items').delete().eq('id',x.id);if(error)fail(error);else{notify('Wunsch gelöscht.');refresh()}return}if(act==='pledge'){const p=pledges.find(p=>p.item_id===x.id&&p.user_id===user.id);$('pledgeItemId').value=x.id;$('pledgeItemName').textContent=x.name;$('pledgeQty').value=p?.quantity??1;$('pledgeDialog').showModal();return}if(act==='manage'&&admin()){
 $('adminPledgeItem').value=x.id;$('adminPledgeTitle').textContent=x.name;
 $('adminPledgeGuest').innerHTML=profiles.map(p=>`<option value="${esc(p.id)}">${esc(p.display_name)}</option>`).join('');
 updateAdminPledgeQty();$('adminPledgeDialog').showModal();}});
function updateAdminPledgeQty(){const p=pledges.find(p=>p.item_id===$('adminPledgeItem').value&&p.user_id===$('adminPledgeGuest').value);$('adminPledgeQty').value=p?.quantity??1;}
$('adminPledgeGuest').addEventListener('change',updateAdminPledgeQty);
$('adminPledgeCancel').addEventListener('click',()=>$('adminPledgeDialog').close());
$('adminPledgeForm').addEventListener('submit',async e=>{e.preventDefault();if(!admin())return;const item_id=$('adminPledgeItem').value,user_id=$('adminPledgeGuest').value,quantity=Number($('adminPledgeQty').value);if(!profiles.some(p=>p.id===user_id)||!Number.isInteger(quantity)||quantity<0||quantity>999)return notify('Ungültige Menge.',true);const b=$('adminPledgeSave');b.disabled=true;try{const r=quantity===0?await db.from('pledges').delete().eq('item_id',item_id).eq('user_id',user_id):await db.from('pledges').upsert({item_id,user_id,quantity},{onConflict:'item_id,user_id'});if(r.error)throw r.error;$('adminPledgeDialog').close();notify('Zusage gespeichert.');refresh();}catch(e){fail(e)}finally{b.disabled=false}});
$('adminCredentialsOpen').addEventListener('click',async()=>{if(!admin())return;try{const {data,error}=await db.rpc('party_admin_login_names');if(error)throw error;$('adminCredentialsList').innerHTML=data.map(p=>`<div class="adminRow"><span>Profilname: <strong>${esc(p.display_name)}</strong><br><small>Anmeldename: ${esc(p.login_name||'Anmeldename nicht eindeutig ermittelbar')}</small>${statusMarkup(p.user_id)}</span>${p.can_reset?`<button type="button" class="btn small secondary" data-reset-user="${esc(p.user_id)}">Neues Passwort</button>`:''}</div>`).join('');$('adminCredentialsDialog').showModal();paintAccountStatus();await updateAccountStatus()}catch(e){fail(e)}});
$('adminCredentialsClose').addEventListener('click',()=>$('adminCredentialsDialog').close());
$('adminCredentialsList').addEventListener('click',async e=>{const b=e.target.closest('[data-reset-user]');if(!b||!admin())return;const password=prompt('Vorläufiges Passwort für diesen Gast (mindestens 6 Zeichen):');if(password===null)return;if([...password].length<6||new TextEncoder().encode(password).length>72)return alert('Bitte mindestens 6 Zeichen und maximal 72 UTF-8-Bytes verwenden.');if(!confirm('Das bisherige Passwort wird ersetzt. Fortfahren?'))return;b.disabled=true;try{const {error}=await db.rpc('party_admin_reset_password',{target_user:b.dataset.resetUser,new_password:password});if(error)throw error;alert('Vorläufiges Passwort gespeichert. Der Gast muss beim nächsten Anmelden ein eigenes Passwort festlegen.')}catch(e){alert(e.message||'Fehler beim Zurücksetzen.')}finally{b.disabled=false}});

$('pledgeForm').addEventListener('submit',async e=>{e.preventDefault();const item_id=$('pledgeItemId').value,quantity=Number($('pledgeQty').value),p=pledges.find(p=>p.item_id===item_id&&p.user_id===user.id);if(quantity<0||quantity>999)return notify('Ungültige Menge.',true);let r;if(quantity===0){r=p?await db.from('pledges').delete().eq('id',p.id):{error:null}}else if(p){r=await db.from('pledges').update({quantity}).eq('id',p.id)}else{r=await db.from('pledges').insert({item_id,user_id:user.id,quantity})}if(r.error)return fail(r.error);$('pledgeDialog').close();notify('Zusage gespeichert.');refresh()});
$('settingsForm').addEventListener('submit',async e=>{e.preventDefault();if(!admin())return;let image_path=settings.image_path;const file=$('yearImage').files[0];if(file){if(file.size>3145728||!['image/jpeg','image/png','image/webp'].includes(file.type))return notify('Bitte JPG, PNG oder WebP bis 3 MB auswählen.',true);const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];image_path=`jahresbild-${Date.now()}.${ext}`;const {error}=await db.storage.from('party-images').upload(image_path,file,{contentType:file.type,upsert:false});if(error)return fail(error)}const {error}=await db.from('party_settings').update({party_year:Number($('partyYear').value),title:$('partyTitle').value.trim(),description:$('partyDescription').value.trim(),image_path}).eq('id',1);if(error)fail(error);else{notify('Party-Einstellungen gespeichert.');refresh()}});
$('adminGuests').addEventListener('click',async e=>{const b=e.target.closest('button[data-admin]');if(!b||!admin())return;const p=profiles.find(x=>x.id===b.dataset.id);if(!p)return;if(b.dataset.admin==='edit'){const name=prompt('Name bearbeiten:',p.display_name);if(name===null||!name.trim())return;const count=prompt('Begleitpersonen (0–50):',p.companions);if(count===null)return;const n=Number(count);if(!Number.isInteger(n)||n<0||n>50)return notify('Ungültige Personenzahl.',true);const ageChoice=prompt('Altersgruppe der angemeldeten Person: 1 = ab 12 Jahren, 2 = 6–11 Jahre, 3 = unter 6 Jahren',p.age_group==='child_6_11'?'2':p.age_group==='under_6'?'3':'1');if(ageChoice===null)return;const age_group={'1':'adult','2':'child_6_11','3':'under_6'}[ageChoice.trim()];if(!age_group)return notify('Ungültige Altersgruppe.',true);
const six=prompt('Wie viele der nicht einzeln erfassten Begleitpersonen sind 6–11 Jahre alt?',p.child_6_11||0);if(six===null)return;
const young=prompt('Wie viele der nicht einzeln erfassten Begleitpersonen sind unter 6 Jahre alt?',p.child_under_6||0);if(young===null)return;
const child_6_11=Number(six),child_under_6=Number(young);
if(!Number.isInteger(child_6_11)||!Number.isInteger(child_under_6)||child_6_11<0||child_under_6<0||child_6_11+child_under_6>n)return notify('Die Kinderzahlen passen nicht zur Begleitpersonen-Zahl.',true);
const {error}=await db.from('profiles').update({display_name:name.trim(),companions:n,age_group,child_6_11,child_under_6}).eq('id',p.id);if(error)fail(error);else{notify('Gast aktualisiert.');refresh()}}else if(b.dataset.admin==='remove'){if(!confirm(`Konto „${p.display_name}“ wirklich vollständig löschen? Alle zugehörigen Wünsche und Zusagen werden ebenfalls gelöscht. Dieser Schritt kann nicht rückgängig gemacht werden.`))return;const {error}=await db.rpc('admin_delete_party_user',{target_user:p.id});if(error)fail(error);else{notify('Konto und zugehörige Einträge gelöscht.');refresh()}}});
window.__silvesterStarted=true;boot().catch(fail);

// Passwort-Sichtbarkeit nur auf ausdrücklichen Klick ändern.
const passwordToggle=$('togglePassword');
passwordToggle?.addEventListener('click',()=>{const input=$('authPassword');const visible=input.type==='password';input.type=visible?'text':'password';passwordToggle.setAttribute('aria-pressed',String(visible));passwordToggle.setAttribute('aria-label',visible?'Passwort verbergen':'Passwort anzeigen');passwordToggle.title=visible?'Passwort verbergen':'Passwort anzeigen';});


// Sprache: DE / RU / EN. Kategorien und Artikelnamen bleiben in der Datenbank unverändert.
const partyTranslations = {"Vorname":{"ru":"Имя","en":"First name"},"Nachname":{"ru":"Фамилия","en":"Last name"},"Keine E-Mail-Adresse erforderlich. Bei vergessenem Passwort bitte den Administrator kontaktieren.":{"ru":"Электронная почта не требуется. Если вы забыли пароль, обратитесь к администратору.","en":"No email required. Contact the administrator if you forget your password."},"Party-Adresse":{"ru":"Адрес праздника","en":"Party address"},"📍 Party-Adresse & Anfahrt":{"ru":"📍 Адрес и маршрут","en":"📍 Party address & directions"},"Die Adresse wurde noch nicht eingetragen.":{"ru":"Адрес пока не указан.","en":"The address has not been added yet."},"Veranstaltungsadresse":{"ru":"Адрес проведения","en":"Venue address"},"🗺️ Route mit Google Maps":{"ru":"🗺️ Маршрут в Google Maps","en":"🗺️ Directions in Google Maps"},"Adresse ändern":{"ru":"Изменить адрес","en":"Edit address"},"Adresse löschen":{"ru":"Удалить адрес","en":"Delete address"},"Adresse speichern":{"ru":"Сохранить адрес","en":"Save address"},"Abbrechen":{"ru":"Отмена","en":"Cancel"},"Jeder angemeldete Gast darf eine noch fehlende Adresse eintragen. Danach kann sie nur der Administrator ändern oder löschen.":{"ru":"Любой вошедший гость может указать адрес, если его ещё нет. После этого изменить или удалить его может только администратор.","en":"Any signed-in guest may add a missing address. Afterward, only the administrator can edit or delete it."},"Sprache": {"ru": "Язык", "en": "Language"}, "Abmelden": {"ru": "Выйти", "en": "Log out"}, "Gemeinsam planen · Gemeinsam feiern": {"ru": "Планируем вместе · Празднуем вместе", "en": "Plan together · Celebrate together"}, "Wer bringt was?": {"ru": "Кто что принесёт?", "en": "Who brings what?"}, "Unsere Silvesterparty": {"ru": "Наш новогодний праздник", "en": "Our New Year’s party"}, "Zur Mitbringliste": {"ru": "К списку", "en": "Go to list"}, "Gäste ansehen": {"ru": "Список гостей", "en": "View guests"}, "Willkommen zur Silvesterparty": {"ru": "Добро пожаловать на новогодний праздник", "en": "Welcome to the New Year’s party"}, "Bitte melde dich an oder erstelle ein Konto. Damit kann jeder nur seine eigenen Einträge bearbeiten.": {"ru": "Войдите или создайте учётную запись. Каждый может изменять только свои записи.", "en": "Sign in or create an account. Everyone can edit only their own entries."}, "Name": {"ru": "Имя", "en": "Name"}, "E-Mail": {"ru": "Эл. почта", "en": "Email"}, "Passwort": {"ru": "Пароль", "en": "Password"}, "Anmelden": {"ru": "Войти", "en": "Sign in"}, "Neu registrieren": {"ru": "Регистрация", "en": "Register"}, "Passwort vergessen?": {"ru": "Забыли пароль?", "en": "Forgot password?"}, "Nach der Registrierung kann je nach Supabase-Einstellung eine E-Mail-Bestätigung erforderlich sein.": {"ru": "После регистрации может потребоваться подтверждение электронной почты.", "en": "Email confirmation may be required after registration."}, "Mein Profil": {"ru": "Мой профиль", "en": "My profile"}, "Mitbringliste": {"ru": "Список угощений", "en": "Potluck list"}, "Gäste": {"ru": "Гости", "en": "Guests"}, "Admin": {"ru": "Админ", "en": "Admin"}, "Personen insgesamt": {"ru": "Всего человек", "en": "Total people"}, "Wünsche": {"ru": "Позиции", "en": "Items"}, "Noch offene Mengen": {"ru": "Осталось принести", "en": "Still needed"}, "Dein Name": {"ru": "Ваше имя", "en": "Your name"}, "Begleitpersonen (ohne dich)": {"ru": "Гости с вами (кроме вас)", "en": "Additional guests (excluding you)"}, "Namen der Begleitpersonen (optional)": {"ru": "Имена сопровождающих (необязательно)", "en": "Companion names (optional)"}, "Hinweis (optional)": {"ru": "Примечание (необязательно)", "en": "Note (optional)"}, "Mein Profil speichern": {"ru": "Сохранить профиль", "en": "Save profile"}, "Dein Konto bleibt mit deinen Einträgen verknüpft, auch wenn du deinen Namen änderst.": {"ru": "Ваши записи сохранятся, даже если вы измените имя.", "en": "Your entries remain linked to your account even if you change your name."}, "Grün = zugesagt · Grau = noch offen": {"ru": "Зелёный = обещано · Серый = ещё нужно", "en": "Green = pledged · Gray = still needed"}, "+ Wunsch hinzufügen": {"ru": "+ Добавить позицию", "en": "+ Add item"}, "Alle Kategorien": {"ru": "Все категории", "en": "All categories"}, "Speisen": {"ru": "Еда", "en": "Food"}, "Getränke": {"ru": "Напитки", "en": "Drinks"}, "Geschirr & Zubehör": {"ru": "Посуда и принадлежности", "en": "Tableware & supplies"}, "Dekoration": {"ru": "Украшения", "en": "Decorations"}, "Sonstiges": {"ru": "Другое", "en": "Other"}, "Zusagen": {"ru": "Обещать принести", "en": "I’ll bring it"}, "Offen": {"ru": "Осталось", "en": "Remaining"}, "Was wird gebraucht?": {"ru": "Что нужно принести?", "en": "What is needed?"}, "Aktion": {"ru": "Действие", "en": "Action"}, "Gäste & Begleitpersonen": {"ru": "Гости и сопровождающие", "en": "Guests & companions"}, "Administration": {"ru": "Администрирование", "en": "Administration"}, "Nur Administratoren können hier sämtliche Profile, Wünsche und Zusagen bearbeiten oder löschen.": {"ru": "Только администраторы могут изменять или удалять все профили, позиции и обещания.", "en": "Only admins can edit or delete all profiles, items and pledges."}, "Party-Jahr (Jahreswechsel)": {"ru": "Год праздника", "en": "Party year"}, "Titel": {"ru": "Название", "en": "Title"}, "Untertitel": {"ru": "Подзаголовок", "en": "Subtitle"}, "Jahresbild (JPG, PNG oder WebP, max. 3 MB)": {"ru": "Картинка года (JPG, PNG или WebP, до 3 МБ)", "en": "Year image (JPG, PNG or WebP, max. 3 MB)"}, "Einstellungen speichern": {"ru": "Сохранить настройки", "en": "Save settings"}, "Gäste verwalten": {"ru": "Управление гостями", "en": "Manage guests"}, "Wunsch hinzufügen": {"ru": "Добавить позицию", "en": "Add item"}, "Wunsch bearbeiten": {"ru": "Изменить позицию", "en": "Edit item"}, "Kategorie": {"ru": "Категория", "en": "Category"}, "Benötigte Menge": {"ru": "Необходимое количество", "en": "Required quantity"}, "Einheit": {"ru": "Единица", "en": "Unit"}, "Bemerkung": {"ru": "Примечание", "en": "Note"}, "Speichern": {"ru": "Сохранить", "en": "Save"}, "Meine Zusage": {"ru": "Моё обещание", "en": "My pledge"}, "Ich bringe mit (Menge)": {"ru": "Я принесу (количество)", "en": "I will bring (quantity)"}, "0 entfernt deine Zusage. Du kannst nur deine eigene Zusage bearbeiten.": {"ru": "0 удаляет ваше обещание. Вы можете изменять только свои обещания.", "en": "0 removes your pledge. You can only edit your own pledge."}, "Zusage speichern": {"ru": "Подтвердить", "en": "Save pledge"}, "Gast": {"ru": "Гость", "en": "Guest"}, "Administrator": {"ru": "Администратор", "en": "Administrator"}, "Ändern": {"ru": "Изменить", "en": "Change"}, "Bearbeiten": {"ru": "Редактировать", "en": "Edit"}, "Löschen": {"ru": "Удалить", "en": "Delete"}, "Zusagen verwalten": {"ru": "Управлять обещаниями", "en": "Manage pledges"}, "Keine Einträge gefunden.": {"ru": "Ничего не найдено.", "en": "No items found."}, "Noch keine Zusagen": {"ru": "Пока никто не обещал", "en": "No pledges yet"}, "Profil entfernen": {"ru": "Удалить профиль", "en": "Remove profile"}};
let partyLanguage=localStorage.getItem('silvester-language')||'de';
if(!['de','ru','en'].includes(partyLanguage))partyLanguage='de';
const partyOriginalText=new WeakMap();
const partyOriginalPlaceholders=new WeakMap();
function partyT(s){return partyLanguage==='de'?s:(partyTranslations[s]?.[partyLanguage]||s)}
function translateParty(){
 document.documentElement.lang=partyLanguage;
 const sel=document.getElementById('languageSelect');if(sel)sel.value=partyLanguage;
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;
 while((node=walker.nextNode())){const el=node.parentElement;if(!el||['SCRIPT','STYLE','OPTION','TEXTAREA'].includes(el.tagName)||el.closest('#itemsBody,#guestList,#adminGuests'))continue;
 const original=partyOriginalText.get(node)??node.nodeValue;partyOriginalText.set(node,original);
 const trimmed=original.trim();if(partyTranslations[trimmed])node.nodeValue=original.replace(trimmed,partyT(trimmed));
 }
 for(const el of document.querySelectorAll('input[placeholder],textarea[placeholder]')){let p=partyOriginalPlaceholders.get(el);if(p===undefined){p=el.placeholder;partyOriginalPlaceholders.set(el,p)}el.placeholder=partyT(p)}
 // Die Einträge aus der Datenbank werden nur an den Bedienelementen übersetzt.
 for(const el of document.querySelectorAll('#itemsBody button,#adminGuests button')){const base=el.dataset.originalLabel||el.textContent;el.dataset.originalLabel=base;el.textContent=partyT(base)}
}
document.getElementById('languageSelect')?.addEventListener('change',e=>{partyLanguage=e.target.value;localStorage.setItem('silvester-language',partyLanguage);translateParty();if(settings)render()});

translateParty();

// Veranstaltungsort: Adresse, Google-Maps-Link und Foto.
let locationPreviewUrl=null;
const locationImageBucket='party-images';
function validMapsUrl(value){
 if(!value)return true;
 try{const u=new URL(value);return u.protocol==='https:' && (u.hostname==='google.com'||u.hostname.endsWith('.google.com')||u.hostname==='maps.app.goo.gl'||u.hostname==='goo.gl');}catch{return false}
}
function clearLocationPreview(){if(locationPreviewUrl){URL.revokeObjectURL(locationPreviewUrl);locationPreviewUrl=null}$('locationPhotoPreview').hidden=true;$('locationPhotoPreview').removeAttribute('src')}
function renderPartyLocation(){
 const has=!!partyLocation?.address;
 $('locationEmpty').hidden=has;$('locationDisplay').hidden=!has;
 $('locationText').textContent=has?partyLocation.address:'';
 const maps=partyLocation?.maps_url;
 $('locationMaps').href=has&&validMapsUrl(maps)&&maps?maps:'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(partyLocation?.address||'');
 const photo=$('locationPhoto');
 if(has&&partyLocation?.photo_path){photo.src=db.storage.from(locationImageBucket).getPublicUrl(partyLocation.photo_path).data.publicUrl;photo.hidden=false;photo.style.display='block'}else{photo.hidden=true;photo.style.display='none';photo.removeAttribute('src')}
 $('locationEdit').hidden=!has||!admin();$('locationDelete').hidden=!has||!admin();$('locationForm').hidden=has||!admin();
 if(!has){$('locationAddress').value='';$('locationMapsUrl').value='';$('locationPhotoFile').value='';clearLocationPreview()}
}
$('locationPhotoFile').addEventListener('change',()=>{
 clearLocationPreview();const file=$('locationPhotoFile').files[0];if(!file)return;
 if(file.size>3145728||!['image/jpeg','image/png','image/webp'].includes(file.type)){notify('Bitte JPG, PNG oder WebP bis 3 MB auswählen.',true);$('locationPhotoFile').value='';return}
 locationPreviewUrl=URL.createObjectURL(file);$('locationPhotoPreview').src=locationPreviewUrl;$('locationPhotoPreview').hidden=false;
});
$('locationForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!db||!user||!admin())return notify('Nur der Administrator darf die Party-Adresse bearbeiten.',true);
 const address=$('locationAddress').value.trim(),maps_url=$('locationMapsUrl').value.trim();
 if(!address)return notify('Bitte eine Adresse eingeben.',true);
 if(!validMapsUrl(maps_url))return notify('Bitte einen gültigen HTTPS-Link von Google Maps eingeben.',true);
 const file=$('locationPhotoFile').files[0];let photo_path=partyLocation?.photo_path||null;
 if(file){
  if(file.size>3145728||!['image/jpeg','image/png','image/webp'].includes(file.type))return notify('Bitte JPG, PNG oder WebP bis 3 MB auswählen.',true);
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  photo_path=`location/${crypto.randomUUID()}.${ext}`;
  const {error}=await db.storage.from(locationImageBucket).upload(photo_path,file,{contentType:file.type,upsert:false});if(error)return fail(error);
 }
 const payload={address,maps_url:maps_url||null,photo_path};
 const result=partyLocation?await db.from('party_location').update(payload).eq('id',1):await db.from('party_location').insert({id:1,...payload,created_by:user.id});
 if(result.error)return fail(result.error);
 $('locationPhotoFile').value='';clearLocationPreview();notify('Party-Adresse und Location-Daten gespeichert.');refresh();
});
$('locationEdit').addEventListener('click',()=>{if(!admin())return;$('locationAddress').value=partyLocation?.address||'';$('locationMapsUrl').value=partyLocation?.maps_url||'';$('locationPhotoFile').value='';clearLocationPreview();$('locationForm').hidden=false;$('locationAddress').focus()});
$('locationCancel').addEventListener('click',()=>{clearLocationPreview();$('locationPhotoFile').value='';if(partyLocation)$('locationForm').hidden=true;else{$('locationAddress').value='';$('locationMapsUrl').value=''}});
$('locationDelete').addEventListener('click',async()=>{if(!admin()||!confirm('Party-Adresse samt Location-Foto und Maps-Link wirklich löschen?'))return;const {error}=await db.from('party_location').delete().eq('id',1);if(error)fail(error);else{notify('Party-Adresse gelöscht.');refresh()}});

$('itemsBody').addEventListener('click',async e=>{const b=e.target.closest('button[data-pledge-like]');if(!b||!user||b.disabled||e.defaultPrevented)return;const pledge_id=b.dataset.pledgeLike,user_id=user.id;b.disabled=true;try{const liked=pledgeLikes.some(l=>l.pledge_id===pledge_id&&l.user_id===user_id);const r=liked?await db.from('pledge_likes').delete().eq('pledge_id',pledge_id).eq('user_id',user_id):await db.from('pledge_likes').upsert({pledge_id,user_id},{onConflict:'pledge_id,user_id',ignoreDuplicates:true});if(r.error)throw r.error;const q=await db.from('pledge_likes').select('*');if(q.error)throw q.error;pledgeLikes=q.data;if(user?.id===user_id){render();translateParty()}}catch(err){fail(err)}finally{b.disabled=false}});

// Like-Namen: langer Druck, Maus-Hover oder Info-Taste.
{
 const body=$('itemsBody'); let hold=null, active=null, startX=0,startY=0,suppress=null;
 const heart=e=>e.target.closest('button[data-pledge-like]');
 const close=()=>{document.getElementById('pledgeLikePopup')?.remove()};
 const show=b=>{close();const row=b.closest('.pledgeLikeRow'),names=row?.querySelector('.pledgeLikeNames')?.textContent;if(!names)return;const pop=document.createElement('div');pop.id='pledgeLikePopup';pop.setAttribute('role','status');pop.textContent=names;document.body.append(pop);const r=b.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(r.left,innerWidth-pop.offsetWidth-8))+'px';pop.style.top=Math.max(8,Math.min(r.bottom+5,innerHeight-pop.offsetHeight-8))+'px';};
 const cancel=()=>{clearTimeout(hold);hold=null;active=null};
 body.addEventListener('pointerdown',e=>{const b=heart(e);if(!b||e.button!==0)return;cancel();suppress=null;active=b;startX=e.clientX;startY=e.clientY;hold=setTimeout(()=>{if(active===b&&b.isConnected){suppress=b;show(b)}},550)});
 body.addEventListener('pointermove',e=>{if(active&&Math.hypot(e.clientX-startX,e.clientY-startY)>10)cancel()});
 window.addEventListener('pointerup',cancel);window.addEventListener('pointercancel',cancel);
 body.addEventListener('contextmenu',e=>{if(heart(e)){e.preventDefault();suppress=heart(e);show(suppress);cancel()}});
 body.addEventListener('click',e=>{const b=heart(e);if(b&&suppress===b){e.preventDefault();e.stopImmediatePropagation();suppress=null;return}const info=e.target.closest('.pledgeLikeInfo');if(info){e.preventDefault();show(info)}},true);
 body.addEventListener('pointerover',e=>{const b=heart(e);if(b&&e.pointerType==='mouse')show(b)});
 body.addEventListener('pointerout',e=>{if(heart(e)&&e.pointerType==='mouse'&&!active)close()});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.pledgeLikeRow'))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});window.addEventListener('scroll',close,true);window.addEventListener('resize',close);
}

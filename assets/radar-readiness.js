/* Readiness score and "what we know" list on the selected property. Unknowns stay visibly unknown. */
(() => {
 'use strict';const $=id=>document.getElementById(id),B=()=>window.PublicRadarBridge,C=()=>window.RadarReadinessCore;
 const node=(t,x,c)=>{const e=document.createElement(t);if(x)e.textContent=x;if(c)e.className=c;return e;};
 const phone=v=>/^\+?\d{10,15}$/.test(String(v).replace(/[^\d+]/g,'')),email=v=>/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(String(v||''));
 const restricted=r=>!!window.RadarOwnerAuto?.getResearch(r.key)?.protectedName||[r.publishedOwner,r.ownership].some(o=>o?.protectedName||/protected|confidential/i.test(o?.message||''));
 /* Contacts attach by exact parcel ID only. A phone or email counts only when its source link is on file. */
 function contactOf(r){
  if(!r||restricted(r))return {kind:'none'};
  const https=window.RadarExecutiveCardCore.https,v=window.RadarExecutiveVault?.getExecutiveRecordForParcel?.(r.id);
  if(v){const fs=v.fieldSources||{},src=x=>https(fs[x]||Object.entries(fs).find(([k])=>k.toLowerCase()===String(x).toLowerCase())?.[1]);
   const p=(v.phones||[]).find(x=>phone(x)&&src(x)),m=(v.emails||[]).find(x=>email(x)&&src(x));
   if(p||m)return {kind:C().contactRole(v.evidenceRole),name:v.company||v.assessmentOwner?.name||'Contact record',role:v.evidenceRole||'Saved research lead',phone:p||null,email:m||null,source:src(p||m)};}
  const reviewed=window.RadarOwnership?.reviewedContacts?.(r)?.find(c=>phone(c.phone)||email(c.email));
  if(reviewed)return {kind:C().contactRole(reviewed.role),name:reviewed.name,role:reviewed.role||'Reviewed contact',phone:phone(reviewed.phone)?reviewed.phone:null,email:email(reviewed.email)?reviewed.email:null,source:https(reviewed.sourceURL)};
  const owner=r.publishedOwner?.entityName||r.ownership?.entityName;return owner?{kind:'company-name',name:owner}:{kind:'none'};
 }
 const sourced=r=>{const c=contactOf(r);return !!(c.phone||c.email);};
 const offerOf=r=>{const b=window.RadarAcquisitionEvidence?.();return b?.records?.length?window.RadarAcquisitionCore.observation(r,'public-offer','warehouse',{evidence:b.records,sources:b.sources}):null;};
 const assessRecord=r=>C().assess(r,{contact:contactOf(r).kind,offer:offerOf(r),designations:window.RadarOZ2Designations,screenings:window.RadarResearchScreenings?.(r.key)||[],limit:window.RadarNJSnapshot?.constraint(r)||''});
 function scoreBox(a,{compact=false}={}){
  const box=node('div',null,'readiness-score'),top=node('div',null,'readiness-top');
  const s=node('div');s.append(node('strong',a.score+' / 100'),node('span','Acquisition readiness'));const e=node('div');e.append(node('strong',a.completeness+'%'),node('span','Evidence found ('+a.known+' of '+a.of+' checks)'));top.append(s,e);box.append(top);
  if(a.blockers.length){box.append(node('h4','What stands in the way'));const ul=node('ul');for(const b of a.blockers.slice(0,compact?3:9))ul.append(node('li',b));box.append(ul);}
  const d=node('details',null,'readiness-why');d.append(node('summary','Why this score'));const dl=node('dl');for(const c of a.checks){const dt=node('dt',c.label);dt.append(node('span',Math.round(c.points)+' of '+c.weight));dl.append(dt,node('dd',c.text));}
  d.append(dl,node('p',a.policy.label+'. The score shows how much is known and how clear the path is. It is not the chance of buying the property.'));box.append(d);return box;}
 function facts(r,a){
  const dl=node('dl',null,'readiness-facts'),unk='unknown',row=(k,v,cls)=>{dl.append(node('dt',k),node('dd',v,cls));};
  const offer=offerOf(r),scr=a.checks.find(c=>c.id==='constraints');
  row('Parcel ID',String(r.parcelNumber||r.id));
  row('Recorded acres',r.acres==null?'Unknown':Number(r.acres).toLocaleString('en-US',{maximumFractionDigits:2}),r.acres==null?unk:'');
  row('Usable acres','Unknown. Needs a survey or site plan.',unk);
  row('For sale',offer?.answer==='yes'&&offer.offerType!=='lease'?'Yes, per '+offer.agencyName:'Unknown. No listing source connected.',offer?.answer==='yes'?'':unk);
  row('For lease',offer?.answer==='yes'&&offer.offerType==='lease'?'Yes, per '+offer.agencyName:'Unknown. No leasing source connected.',unk);
  row('Last recorded sale',r.recordedSaleDate?r.recordedSaleDate+(r.recordedSalePrice?' · $'+Math.round(r.recordedSalePrice).toLocaleString('en-US'):' · price not published'):'Unknown. Not published.',r.recordedSaleDate?'':unk);
  /* A code printed on the county tax list is a lead, not a zoning confirmation. */
  const zone=r.state==='NJ'&&window.RadarCountyTaxFacts?.zone?.(r.id);row('Zoning',zone?zone+', per the county tax list. Confirm with the municipal zoning office.':'Unknown. Ask the municipal zoning office.',zone?'':unk);
  const c=contactOf(r);row('Owner on tax record',a.ownerName||(r.publishedOwner?.status==='unavailable'?'Source unavailable right now. No owner was inferred.':'Not loaded or not published'),a.ownerName?'':unk);
  /* The mailing address comes from its own county request. When that fails, say so and offer a retry; never guess one. */
  const m=window.RadarOwnerAuto?.getResearch(r.key);
  if(m?.status==='unavailable'||!m&&r.publishedOwner?.status==='unavailable'){const d=node('dd','Source unavailable right now. No address was inferred. ',unk),again=node('button','Try again','field-pack-button');again.type='button';again.addEventListener('click',()=>window.RadarOwnerAuto.fill(r,true));d.append(again);dl.append(node('dt','Owner mailing address'),d);}
  else row('Owner mailing address',m?.status==='observed'?(m.protectedName?'Withheld by the source':m.mailing?.street?(m.entityName?[m.mailing.street,m.mailing.cityState,m.mailing.zip].filter(Boolean).join(', '):'Published in the official record'):'Unknown. Not published.'):m?.status==='checking'?'Checking the county record…':'Unknown. Not checked.',m?.mailing?.street?'':unk);
  row('Public ownership',a.publicOwner===null?'Unknown. No owner name yet.':a.publicOwner?'The name looks public. Any sale would follow a public process; disposition status is unknown.':'The name does not look public',a.publicOwner===false?'':unk);
  const dd=node('dd');if(c.phone||c.email){dd.append(node('strong',c.name),node('span',' · '+c.role));if(c.kind==='site-business')dd.append(node('p','A tenant or operator is not the seller.'));const acts=node('div',null,'readiness-actions');if(c.phone){const x=node('a','Call '+c.phone);x.href='tel:'+c.phone.replace(/[^\d+]/g,'');acts.append(x);}if(c.email){const x=node('a','Email '+c.email);x.href='mailto:'+c.email;acts.append(x);}if(c.source){const x=node('a','See the source ↗');x.href=c.source;x.target='_blank';x.rel='noopener noreferrer';acts.append(x);}dd.append(acts);}else{dd.textContent='Unknown. No sourced phone or email for this exact parcel.';dd.className=unk;}
  dl.append(node('dt','Business contact'),dd);
  row('Water, sewer, electric, gas','Unknown. Ask each provider about service and capacity.',unk);
  row('Flood and wetlands',scr.text,scr.known?'':unk);row('OZ 2.0',a.ozText,['not-checked','unavailable','not-connected'].includes(a.oz)?unk:'');return dl;}
 let timer=0;
 function paint(){clearTimeout(timer);timer=setTimeout(()=>{const card=$('details'),r=card&&!card.hidden&&B()?.getRecord(card.dataset.parcelKey);if(!r)return;
  const a=assessRecord(r),old=card.querySelector('.readiness'),open=[...(old?.querySelectorAll('details')||[])].map(d=>d.open),box=node('section',null,'readiness');box.setAttribute('aria-label','Acquisition readiness');
  box.append(scoreBox(a));const d=node('details',null,'readiness-known');d.append(node('summary','What we know and don’t know'),facts(r,a));box.append(d);[...box.querySelectorAll('details')].forEach((x,i)=>{x.open=!!open[i];});
  box.append(packButton(r));
  /* Sits right under the main contact, not below the long record list. The card redraws itself, so it is put back each time. */
  const host=card.querySelector(':scope > .executive-facts'),kids=host?[...host.children]:[],spot=kids.find(x=>x.matches('.executive-contact-actions'));
  if(old&&old.innerHTML===box.innerHTML&&(!spot||old.previousElementSibling===spot))return;old?.remove();if(spot)spot.after(box);else (host||card.firstElementChild).after(box);
  if(host&&host!==watched){watched=host;watch.disconnect();watch.observe(host,{childList:true});}},60);}
 let watched=null;const watch=new MutationObserver(()=>paint());
 /* One button that first adds the property, then downloads the pack. */
 const packed=new Set();
 function packButton(r,after){const b=node('button',packed.has(r.key)?'Download field pack':'Add to field pack','field-pack-button');b.type='button';b.addEventListener('click',()=>{if(packed.has(r.key)){document.getElementById('generateFieldPack')?.click();b.textContent='Preparing field pack…';setTimeout(()=>{b.textContent='Download field pack';},6000);return;}window.RadarFieldPack?.add(r);packed.add(r.key);after?.();for(const x of document.querySelectorAll('.field-pack-button'))if(x===b)x.textContent='Download field pack';paint();});return b;}
 for(const e of ['radar:parcel-selected','radar:ownership-updated','radar:oz-updated','radar:vault-state','radar:screening-updated','radar:oz2-designations-ready','radar:owner-research','radar:county-facts'])document.addEventListener(e,paint);
 window.RadarReadiness={contactOf,sourced,assessRecord,scoreBox,offerOf,packButton,refresh:paint};
})();

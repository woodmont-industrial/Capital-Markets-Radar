/* Executive bar and "Best Opportunities Today". Runs only when a person presses the button. No background scans. */
(() => {
 'use strict';const $=id=>document.getElementById(id),B=()=>window.PublicRadarBridge,C=()=>window.RadarReadinessCore,R=()=>window.RadarReadiness;
 const node=(t,x,c)=>{const e=document.createElement(t);if(x)e.textContent=x;if(c)e.className=c;return e;};
 const btn=(x,f,c)=>{const b=node('button',x,c);b.type='button';b.addEventListener('click',f);return b;};
 const MARKETS=[{id:'njcentral',name:'Central New Jersey',at:[40.5068,-74.2654]},{id:'njnorth',name:'Northern New Jersey'},{id:'northampton',name:'Easton, Pennsylvania'},{id:'palm',name:'West Palm Beach, Florida'}];
 const RADIUS=3,KEEP=10,HOLD=15000;
 const body=document.body,locked=()=>document.documentElement.hasAttribute('data-radar-locked');
 let bar,panel,live,sources,card,list,controls,pauseB,prevB,nextB,stopB,startB,modeB,onlyBox,stamp;
 let run=null,rows=[],all=[],pick=0,scanId=null,playing=false,tick=0,view='one',finished=null;
 const fullButton=()=>$('execFullMap');
 function full(on){const m=B()?.getMap(),small=(m?.getSize().y||0)<320;if(on===body.classList.contains('radar-fullmap'))return;body.classList.toggle('radar-fullmap',on);if(on!==body.classList.contains('map-expanded'))$('expandMap')?.click();
  const b=fullButton(),x=$('execFullExit');b?.setAttribute('aria-pressed',String(on));if(x)x.hidden=!on;for(const t of [0,120,400,900])setTimeout(()=>m?.invalidateSize({pan:false,animate:false}),t);
  /* A parcel framed in a small phone map would be a speck in the full one, so frame it again. */if(on&&small){const k=B().getSelected();if(k)setTimeout(()=>{if(body.classList.contains('radar-fullmap'))B().focusParcel(k);},450);}
  if(on)x?.focus();else b?.focus();}
 function buildBar(){
  bar=node('div',null,'exec-bar');bar.id='execBar';bar.setAttribute('role','group');bar.setAttribute('aria-label','Main actions');
  const find=btn('Find a Property',()=>{close();window.RadarPanels?.set('left',false);window.RadarV34?.show('scan');const p=$('agentPrompt');p.scrollIntoView({block:'center'});p.focus();},'exec-action');
  const best=btn('Best Opportunities Today',()=>{open();if(!rows.length&&!run)start();},'exec-action');best.id='execBest';best.setAttribute('aria-controls','opportunities');best.setAttribute('aria-expanded','false');
  const map=btn('Full Map',()=>full(true),'exec-action');map.id='execFullMap';map.setAttribute('aria-pressed','false');
  const side=node('div',null,'exec-panels');
  for(const [k,label] of [['left','search'],['right','property']]){const b=btn('',()=>window.RadarPanels?.set(k,!window.RadarPanels.isCollapsed(k)),'exec-panel');b.dataset.side=k;b.dataset.label=label;side.append(b);}
  bar.append(find,best,map,side);document.querySelector('header.top').append(bar);
  const sync=()=>{for(const b of side.children){const shut=window.RadarPanels?.isCollapsed(b.dataset.side);const t=(shut?'Show ':'Hide ')+b.dataset.label+' panel';if(b.textContent!==t)b.textContent=t;b.setAttribute('aria-expanded',String(!shut));}
   /* Closing the map from its own button or with Escape also ends Full Map. */if(body.classList.contains('radar-fullmap')&&!body.classList.contains('map-expanded'))full(false);};
  new MutationObserver(sync).observe(body,{attributes:true,attributeFilter:['class']});sync();
  const exit=btn('Restore panels',()=>full(false),'exec-full-exit');exit.id='execFullExit';exit.hidden=true;$('mapPanel').append(exit);}
 function buildPanel(){
  panel=node('section',null,'opportunities');panel.id='opportunities';panel.hidden=true;panel.setAttribute('aria-labelledby','opportunitiesTitle');
  const h=node('h2','Best Opportunities Today');h.id='opportunitiesTitle';const x=btn('Close',close,'opp-close');const head=node('div',null,'opp-head');head.append(h,x);
  const p=C().POLICY;live=node('p','Searches industrial sites of '+p.minAcres+'+ acres in New Jersey, Pennsylvania and Florida, '+RADIUS+' miles around each market.','opp-live');live.setAttribute('role','status');
  stamp=node('p',null,'opp-stamp');
  startB=btn('Search now',start,'opp-main');stopB=btn('Stop',stop);pauseB=btn('Pause',()=>{playing=!playing;schedule();paintControls();});prevB=btn('Previous',()=>{playing=false;show(pick-1);});nextB=btn('Next',()=>{playing=false;show(pick+1);});modeB=btn('Show as a list',()=>{view=view==='one'?'list':'one';playing=false;schedule();paint();});
  controls=node('div',null,'opp-controls');controls.append(startB,prevB,nextB,pauseB,stopB,modeB);
  const l=node('label',null,'opp-only');onlyBox=node('input');onlyBox.type='checkbox';onlyBox.id='oppOnly';l.append(onlyBox,document.createTextNode(' Has a sourced contact'));onlyBox.addEventListener('change',()=>{select();pick=0;paint();if(rows.length&&view==='one')show(0);});
  card=node('article',null,'opp-card');list=node('ol',null,'opp-list');sources=node('details',null,'opp-sources');
  panel.append(head,live,controls,l,card,list,sources,stamp);const s=$('scanner');s.prepend(panel);paintControls();}
 function open(){panel.hidden=false;$('execBest').setAttribute('aria-expanded','true');window.RadarPanels?.set('left',false);window.RadarV34?.show('scan');if(body.dataset.radarMode==='simple')body.classList.add('opp-open');panel.scrollIntoView({block:'start'});}
 function close(){playing=false;schedule();panel.hidden=true;body.classList.remove('opp-open');$('execBest').setAttribute('aria-expanded','false');}
 function stop(){if(run){run.abort();return;}playing=false;schedule();paintControls();live.textContent='Stopped on property '+(pick+1)+' of '+rows.length+'.';}
 function paintControls(){const has=rows.length>0,one=view==='one';startB.hidden=!!run;startB.textContent=finished?'Search again':'Search now';stopB.hidden=!run&&!playing;for(const b of [prevB,nextB,pauseB])b.hidden=!has||!one||!!run;prevB.disabled=pick===0;nextB.disabled=pick>=rows.length-1;pauseB.textContent=playing?'Pause':'Resume';modeB.hidden=!has||!!run;modeB.textContent=one?'Show as a list':'Show one at a time';onlyBox.parentElement.hidden=!all.length||!!run;}
 function schedule(){clearTimeout(tick);if(playing&&rows.length&&pick<rows.length-1&&view==='one')tick=setTimeout(()=>show(pick+1),HOLD);else if(pick>=rows.length-1)playing=false;}
 const lead=a=>a.credible?'Research lead with an owner-side contact':'Weak lead: '+(a.blockers[0]||'little evidence').toLowerCase();
 /* One owner fills one place, and every market that returned sites keeps its best one, still in rank order. */
 function select(){const pool=onlyBox.checked?all.filter(x=>R().sourced(x.record)):all,byName=new Map(),single=[];for(const x of pool){x.more=0;const c=R().contactOf(x.record),n=(c.phone||c.email)?String(c.name).toLowerCase():null;if(n&&byName.has(n)){byName.get(n).more++;continue;}if(n)byName.set(n,x);single.push(x);}
  const best=[...new Set(single.map(x=>x.market))].map(m=>single.find(x=>x.market===m)),keep=new Set(best);for(const x of single){if(keep.size>=KEEP)break;keep.add(x);}rows=single.filter(x=>keep.has(x));}
 function why(x){const c=R().contactOf(x.record),out=[];if(c.phone||c.email)out.push((c.kind==='owner-side'?'Owner-side contact: ':'Site business, not the seller: ')+c.name+(x.more?'. '+x.more+' more of these sites share this contact':''));out.push(Number(x.record.acres).toLocaleString('en-US',{maximumFractionDigits:2})+' recorded acres');out.push(x.result.ozText);out.push('Sale or lease availability unknown');return out;}
 function paintCard(){card.replaceChildren();const x=rows[pick];card.hidden=view!=='one'||!x;if(!x)return;const r=x.record,a=x.result=R().assessRecord(r);
  card.append(node('p','Property '+(pick+1)+' of '+rows.length+' · '+x.market,'opp-count'),node('h3',r.address||'Parcel '+r.id),node('p',lead(a),'opp-lead'));const ul=node('ul');for(const w of why(x))ul.append(node('li',w));card.append(ul,R().scoreBox(a,{compact:true}),R().packButton(r));}
 function paintList(){list.replaceChildren();list.hidden=view!=='list';if(view!=='list')return;rows.forEach((x,i)=>{const li=node('li'),b=btn('',()=>{view='one';playing=false;show(i);});b.append(node('strong',x.record.address||'Parcel '+x.record.id),node('span',x.result.score+' / 100 · '+x.market+' · '+Number(x.record.acres).toFixed(1)+' ac · '+({'owner-side':'Owner-side contact','site-business':'Site business only'}[R().sourced(x.record)?R().contactOf(x.record).kind:'']||'No contact')));li.append(b);list.append(li);});}
 function paint(){paintCard();paintList();paintControls();}
 function show(i){if(!rows[i]||locked())return;if(B().getMeta().scanId!==scanId){playing=false;live.textContent='The map moved on to another search. Press “Search again” to bring these back.';rows=[];all=[];paint();return;}
  pick=i;B().focusParcel(rows[i].record.key,{satellite:true});paint();schedule();enrich(rows[i]);}
 async function enrich(x){if(x.checked)return;x.checked=true;const r=x.record;if(!r.publishedOwner){const o=await window.RadarPublicData.lookupOwner(r,{signal:AbortSignal.timeout(20000)}).catch(()=>null);if(o&&!r.publishedOwner)r.publishedOwner=o;}if(rows[pick]===x)paintCard();}
 function paintSources(reports){sources.replaceChildren(node('summary','Sources checked ('+reports.filter(x=>x.state==='done').length+' of '+MARKETS.length+' complete)'));for(const x of reports)sources.append(node('p',x.name+': '+({wait:'waiting',run:'searching…',done:x.count+' parcels',part:x.count+' parcels, source stopped early',fail:'source unavailable',stop:'not searched'}[x.state])));}
 async function start(){
  if(run||locked()||!B()?.getMap())return;if(B().isScanning()||$('agentForm').querySelector('[type=submit]').disabled){live.textContent='A search is already running. Try again when it finishes.';return;}
  const ctrl=new AbortController();run=ctrl;rows=[];all=[];pick=0;playing=false;view='one';finished=null;stamp.textContent='';paint();const reports=MARKETS.map(m=>({...m,state:'wait',count:0})),found=[],merged=[];let primary=null,mine=null;paintSources(reports);sources.open=true;
  try{
   for(const x of reports){if(ctrl.signal.aborted)break;x.state='run';paintSources(reports);live.textContent='Searching '+x.name+' ('+(reports.indexOf(x)+1)+' of '+reports.length+')…';
    const sel=$('market');sel.value=x.id;sel.dispatchEvent(new Event('change'));if(x.at)B().setCenter(x.at[0],x.at[1],13);$('typeSelect').value='industrial';B().setRadius(RADIUS);B().setAcreageFilter(C().POLICY.minAcres,'>=');
    const job=B().scan({signal:ctrl.signal});mine=B().getMeta().scanId;await job;if(ctrl.signal.aborted)break;const meta=B().getMeta();
    if(meta.scanId!==mine){ctrl.abort('replaced');break;}
    const got=B().getResults();if(!primary&&B().getSearch())primary=B().getSearch();x.count=got.length;x.state=meta.complete?'done':got.length?'part':'fail';x.url=meta.sourceURL;x.source=meta.source;for(const r of got)found.push({record:r,market:x.name});merged.push({name:meta.source,url:meta.sourceURL,complete:meta.complete,count:got.length,state:primary?.state});paintSources(reports);}
   for(const x of reports)if(['wait','run'].includes(x.state))x.state='stop';paintSources(reports);const stopped=ctrl.signal.aborted;
   if(ctrl.signal.reason==='replaced'){live.textContent='Another search replaced this one.';return;}
   if(!found.length){live.textContent=stopped?'Stopped. No properties were found before you stopped.':reports.every(x=>x.state==='fail')?'The parcel sources did not answer. Try again shortly. This does not mean there are no properties.':'No industrial sites of this size were returned.';return;}
   /* Contacts attach by exact parcel ID, so every candidate is ranked before any is cut. */
   const seen=new Set(),pool=found.filter(x=>x.record.acreageQuality!=='suspect'&&!seen.has(x.record.key)&&seen.add(x.record.key));for(const x of pool)x.result=R().assessRecord(x.record);
   all=C().rank(pool);const lead60=all.slice(0,60),top=[...lead60,...reports.map(m=>all.find(x=>x.market===m.name)).filter(x=>x&&!lead60.includes(x))];
   B().mergeNearby(top.map(x=>x.record),merged,primary);scanId=B().getMeta().scanId;
   live.textContent='Checking Opportunity Zone status for the leading sites…';const fl=top.map(x=>x.record).filter(r=>r.state==='FL'),nj=top.map(x=>x.record).filter(r=>r.state==='NJ');
   await Promise.race([Promise.allSettled([fl.length?window.RadarFLOZ?.check(fl):null,nj.length?window.RadarOZObservations?.check(nj):null]),new Promise(z=>setTimeout(z,25000))]);
   if(B().getMeta().scanId!==scanId){live.textContent='Another search replaced this one.';all=[];return;}
   for(const x of pool)x.result=R().assessRecord(x.record);all=C().rank(top);select();
   /* Share of checked sites only. Pennsylvania has no designation list connected, so it is counted as not checked. */
   const zones=top.map(x=>C().ozState(x.record,window.RadarOZ2Designations)),known=zones.filter(z=>!['not-checked','unavailable','not-connected'].includes(z)).length,inside=zones.filter(z=>z==='designated').length;
   const share=known?inside+' of the '+known+' leading sites checked ('+Math.round(100*inside/known)+'%) are in designated OZ 2.0 tracts.'+(zones.length>known?' '+(zones.length-known)+' could not be checked.':'')+' ':'Opportunity Zone status could not be checked. ';
   const strong=pool.filter(x=>x.result.credible).length,contact=pool.filter(x=>R().sourced(x.record)).length,partial=reports.some(x=>x.state!=='done');
   live.textContent=(stopped?'Stopped early. ':'')+pool.length+' sites found, ranked by contact and evidence. '+(strong?strong+' have a sourced owner-side contact.':'No credible lead was found: none has a sourced owner-side contact or a confirmed offer. These are starting points for research only.')+(contact>strong?' '+(contact-strong)+' more have a site business contact only.':'')+(partial?' Some sources were incomplete, so more sites may exist.':'');
   finished=new Date();stamp.textContent=share+'Last refreshed '+window.RadarTime.plain(finished.toISOString())+'. '+C().POLICY.label+'. None of these is a purchase recommendation.';sources.open=false;
  }catch{if(!locked())live.textContent='The search did not finish. Press “Search again”.';}
  finally{run=null;paint();if(rows.length&&!locked()){playing=true;show(0);}paintControls();}}
 function gate(){if(locked()){run?.abort();rows=[];all=[];finished=null;scanId=null;if(body.classList.contains('radar-fullmap'))full(false);close();card.replaceChildren();list.replaceChildren();sources.replaceChildren();stamp.textContent='';paintControls();}}
 function mount(){if(!body.classList.contains('radar-v34')||!window.RadarPanels||!$('scanner'))return false;buildBar();buildPanel();new MutationObserver(gate).observe(document.documentElement,{attributes:true,attributeFilter:['data-radar-locked']});
  window.RadarOpportunities={start,stop,open,close,full,getRows:()=>rows.slice(),getAll:()=>all.slice(),isPlaying:()=>playing};return true;}
 (function wait(n){if(mount()||n<=0)return;setTimeout(()=>wait(n-1),120);})(120);
})();

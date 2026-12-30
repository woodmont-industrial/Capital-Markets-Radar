/* Acquisition readiness: how much is known and how clear the path is. Not a probability of buying a property.
   The weights are a draft until Finance / Capital Markets approves them. Anything unknown earns zero and lowers evidence completeness. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarReadinessCore=api;})(globalThis,root=>{
 'use strict';
 const POLICY={approved:false,label:'Draft weights, awaiting Finance / Capital Markets approval',
  weights:{contact:25,availability:25,size:10,use:10,oz:10,constraints:10,sale:5,ownership:5},minAcres:4};
 const LABELS={contact:'Contact route',availability:'Sale or lease availability',size:'Size',use:'Recorded use',oz:'OZ 2.0 designation',constraints:'Flood and wetlands',sale:'Recorded sale',ownership:'Owner name'};
 const OZ={designated:'Designated OZ 2.0',partial:'Partly in a designated tract: boundary review needed',eligible:'Meets the criteria but is not designated','not-designated':'Not designated','not-checked':'Not checked yet',unavailable:'Source unavailable','not-connected':'No designation list connected for this state'};
 const PUBLIC=/\b(?:STATE OF|CITY OF|TOWN(?:SHIP)? OF|BOROUGH OF|VILLAGE OF|COUNTY OF|\w+ COUNTY$|AUTHORITY|UNITED STATES|U\.? ?S\.? ?A\b|BOARD OF EDUCATION|SCHOOL (?:BOARD|DISTRICT)|DEPARTMENT OF|HOUSING AUTH|REDEVELOPMENT AGENCY|PORT DISTRICT|WATER MANAGEMENT|TURNPIKE|NJDOT|MUNICIPAL)/i;
 function ozState(r,designations){
  if(r.state==='NJ'){const o=r.ozObservations?.ozNJ||(r.ozObservation?.kind==='ozNJ'?r.ozObservation:null);if(!o||o.status==='checking'||o.status==='expired')return 'not-checked';if(o.status==='unavailable')return 'unavailable';
   if(o.status==='reference-intersection'&&o.nominationVerified)return 'designated';if(['partial-overlap','boundary-contact','reference-point-intersection','reference-intersection'].includes(o.status))return 'partial';return 'not-designated';}
  if(r.state==='FL'){const o=r.ozObservations?.ozFL||(r.ozObservation?.kind==='ozFL'?r.ozObservation:null);if(!o||o.status==='checking')return 'not-checked';if(o.status==='unavailable')return 'unavailable';
   if(!designations?.isLoaded?.())return 'unavailable';const t=o.tractDetails||[],n=t.filter(x=>designations.get(x.geoid)?.state==='FL').length;
   // A point source cannot show how much of the parcel is inside, so a point match is never a confirmed whole-parcel match.
   if(n&&n===t.length)return o.status==='reference-point-intersection'?'partial':'designated';if(n)return 'partial';return o.eligibilityStatus==='met'||o.eligibilityStatus==='mixed'?'eligible':'not-designated';}
  return 'not-connected';
 }
 function useState(r){const vacantIndustrial=r.type==='Vacant'&&/INDUS/i.test(String(r.use||''));
  if(r.source?.noUseClass)return {level:0,known:false,text:'The county file has no land-use class'};
  if(r.type==='Industrial')return {level:1,known:true,text:'Industrial in the county record (not zoning)'};
  if(vacantIndustrial)return {level:1,known:true,text:'Vacant industrial land in the county record (not zoning)'};
  if(r.type==='Vacant')return {level:.4,known:true,text:'Vacant land; industrial use not shown'};
  return {level:0,known:!!r.type&&r.type!=='Other',text:(r.type||'Unclassified')+' in the county record'};}
 /* contact: 'owner-side' (sourced phone or email whose role ties it to the tax bill or owner), 'site-business' (tenant, operator or carrier), 'company-name' (owner company, no phone) or 'none'. */
 /* A carrier, tenant or operator is never the seller, even when its address matches the tax bill. */
 function contactRole(role){/* “(verify deed owner)” is a reminder, not evidence, so it is removed before reading the role. */const s=String(role||'').replace(/\([^)]*verify[^)]*\)/gi,'');if(/not (?:the |an? )?owner|carrier|occupant|tenant|operator|on-?site|business at (?:the )?site|registry match/i.test(s))return 'site-business';if(/tax-?bill|mailing|assess(?:ment|ed) owner|deed owner|owner['’]?s? (?:office|contact)|property manager|landlord|leasing/i.test(s))return 'owner-side';return 'site-business';}
 function assess(r,{contact='none',offer=null,designations=null,screenings=[],policy=POLICY,ownerName=null,limit=''}={}){
  const checks=[],add=(id,level,known,text,blocker)=>checks.push({id,label:LABELS[id],weight:policy.weights[id],level,known,points:policy.weights[id]*level,text,blocker});
  add('contact',{'owner-side':1,'site-business':.4,'company-name':.3}[contact]||0,contact!=='none',
   {'owner-side':'Phone or email on file with a source, tied to the tax bill. Not a confirmed deed owner.','site-business':'Phone or email for a business at the site. A tenant or operator is not the seller.','company-name':'Owner company named in the tax record. No phone or email yet.'}[contact]||'No sourced contact',contact==='owner-side'?null:contact==='none'?'No contact route':contact==='site-business'?'Only a site business is on file, not an owner':'No phone or email for the owner');
  const open=offer?.answer==='yes';add('availability',open?1:0,!!offer&&offer.answer!=='conflict',open?'An official source shows a current offer':offer?.answer==='no'?'An official source shows no current offer':'Unknown. No listing source is connected.',open?null:offer?.answer==='no'?'Not currently offered':'Not known to be for sale or lease');
  const a=Number(r.acres),sized=r.acres!=null&&Number.isFinite(a)&&r.acreageQuality!=='suspect';add('size',sized?Math.min(1,a/policy.minAcres):0,sized,sized?a.toLocaleString('en-US',{maximumFractionDigits:2})+' recorded acres against a '+policy.minAcres+'-acre target. Usable acres not confirmed.':'Acreage missing or conflicting',sized&&a<policy.minAcres?'Below the '+policy.minAcres+'-acre target':sized?null:'Acreage not confirmed');
  const u=useState(r);add('use',u.level,u.known,u.text,u.known&&u.level>=1?null:u.known?'Not shown as industrial':'Land use not published');
  const z=ozState(r,designations);add('oz',z==='designated'?1:z==='partial'?.3:0,!['not-checked','unavailable','not-connected'].includes(z),OZ[z],null);
  const done=['flood','wetlands'].map(k=>screenings.filter(s=>s.kind===k&&['mapped-intersection','no-mapped-intersection'].includes(s.status)).at(-1)).filter(Boolean),hit=done.filter(s=>s.status==='mapped-intersection'&&(s.overlapPercent==null||s.overlapPercent>0));
  add('constraints',done.length===2&&!hit.length?1:done.length===2?.3:0,done.length===2,done.length<2?'Not checked. Use “Screen selected parcel”.':hit.length?hit.map(s=>s.kind+(s.overlapPercent==null?'':' on about '+Math.round(s.overlapPercent)+'% of the parcel')).join('; '):'No mapped flood zone or wetland found. This is not a clearance.',hit.length?'Mapped '+hit.map(s=>s.kind).join(' and '):null);
  add('sale',r.recordedSaleDate?1:0,!!r.recordedSaleDate,r.recordedSaleDate?'Last recorded sale '+r.recordedSaleDate:'No usable sale date published',null);
  const name=ownerName||r.publishedOwner?.publishedName||r.publishedOwner?.entityName||r.ownership?.entityName||null,pub=!!name&&PUBLIC.test(name);add('ownership',name?1:0,!!name,name?'Tax record names '+name+'. Title not verified.':'Owner name not loaded or not published',pub?'Publicly owned: needs a public disposition process':null);
  const total=Object.values(policy.weights).reduce((x,y)=>x+y,0);
  return {score:Math.round(100*checks.reduce((n,c)=>n+c.points,0)/total),completeness:Math.round(100*checks.filter(c=>c.known).length/checks.length),known:checks.filter(c=>c.known).length,of:checks.length,checks,limited:!!limit,blockers:[limit,...checks.map(c=>c.blocker)].filter(Boolean),oz:z,ozText:OZ[z],publicOwner:name?pub:null,ownerName:name,credible:contact==='owner-side'||open,policy};
 }
 /* Sites that are mostly landfill or wetland go last. Then sourced owner-side contacts and verified offers, then the score. Every candidate is ranked, not only the first page. */
 function rank(items){return items.slice().sort((a,b)=>Number(!!a.result.limited)-Number(!!b.result.limited)||Number(b.result.credible)-Number(a.result.credible)||b.result.score-a.result.score||(b.record.acres??0)-(a.record.acres??0)||String(a.record.key).localeCompare(String(b.record.key)));}
 return {POLICY,LABELS,OZ,ozState,useState,contactRole,assess,rank,isPublicName:n=>PUBLIC.test(String(n||''))};
});

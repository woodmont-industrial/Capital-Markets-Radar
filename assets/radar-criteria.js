/* Every condition a person asks for gets one plain answer: Applied, Unverified or Unsupported. Nothing is dropped silently. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarCriteria=api;})(globalThis,root=>{
 'use strict';
 const AP='Applied',UV='Unverified',US='Unsupported';
 const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2}),plural=(n,w)=>n+' '+w+(n===1?'':'s');
 const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
 function read(text){const l=String(text||'').toLowerCase().replace(/[’]/g,"'");
  const trade=l.match(/\b(?:no|not|hasn't|haven't|without|never)\b[^,.;]{0,40}?\b(?:trad(?:e|es|ed|ing)|sold|sales?|transact\w*|changed hands)\b[^,.;]{0,24}?\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:-|\s)?(?:years?|yrs?)\b/);
  return {tradeYears:trade?Number(words[trade[1]]||trade[1]):null,
   contacts:/\b(?:contacts?|phones?|phone numbers?|emails?|seller info)\b/.test(l),verifiedContacts:/\b(?:verified|confirmed|seller|owner)\b[^,.;]{0,20}\bcontacts?\b/.test(l),
   leaseExpiry:/\blease[sd]?\b[^,.;]{0,30}\b(?:expir\w*|renew\w*|end(?:s|ing)?|roll\w*|up)\b|\bexpiring leases?\b/.test(l),
   leaseAvailable:/\b(?:for lease|available (?:for|to) (?:lease|rent)|lease availab\w*|for rent)\b/.test(l),
   forSale:/\b(?:for sale|on the market|sale availab\w*|available for (?:sale|purchase))\b/.test(l)||/\bavailab\w*\b/.test(l)&&!/\b(?:lease|rent)\w*\b[^,.;]{0,12}\bavailab|\bavailab\w*\b[^,.;]{0,12}\b(?:lease|rent)/.test(l)&&!/\b(?:utilit|sewer|water|power|electric|gas)\w*\b[^,.;]{0,20}\bavailab/.test(l),
   publicOwned:/\b(?:public(?:ly)?[- ]own\w*|public ownership|government[- ]owned|municipal(?:ly)?[- ]owned|city[- ]owned|county[- ]owned|state[- ]owned)\b/.test(l),
   utilities:[['water',/\bwater\b(?!\s*(?:front|way))/],['sewer',/\bsewers?\b/],['electric',/\b(?:electric\w*|power|megawatts?|mw)\b/],['gas',/\b(?:natural )?gas\b(?!\s*station)/]].filter(([,rx])=>rx.test(l)).map(x=>x[0]),
   anyUtility:/\butilit(?:y|ies)\b/.test(l),zoning:/\b(?:zoned|zoning)\b/.test(l),environment:/\b(?:flood|wetlands?|environmental)\b/.test(l),
   designatedOnly:/\bdesignated\b/.test(l)&&/\b(?:oz|opportunity zones?|tracts?|zones?)\b/.test(l),anyOZ:/\b(?:q?oz(?:\s*[12](?:\.0)?)?|opportunity zones?)\b/.test(l),
   strictIndustrial:/\b(?:strict(?:ly)?|only)\s+industrial\b|\bindustrial\s+(?:class(?:ification)?\s+)?only\b|\bindustrial class\b|\bno vacant\b|\bexclud\w* vacant\b/.test(l)};}
 function table({text,search,rows=[],classUnavailable=false,sourceName='',requestedType=null,ozCounts=null,sourced=null,now=Date.now(),complete=true}){
  const q=read(text),out=[],add=(condition,status,note)=>out.push({condition,status,note});
  if(search){
   if(search.scope==='county')add('In '+(search.countyLabel||search.county)+' County',AP,'Whole county searched.');
   else add('Within '+num(search.radius)+' miles',AP,'Parcels touching the search circle count.');
   const a=search.acreage;if(a&&(a.value>0||a.op!=='>='))add('Size '+(a.op==='between'?num(a.value)+' to '+num(a.max):({'>':'over','>=':'at least','<':'under','<=':'up to','=':'exactly'}[a.op]||'at least')+' '+num(a.value))+' acres',AP,'Recorded acreage. Usable acres are not confirmed.');
   if(search.year)add('Built '+(search.year.op==='<'?'before ':'after ')+search.year.value,AP,'Parcels with no published year are listed separately.');
  }
  const type=requestedType||search?.type;
  if(type&&type!=='all'){
   const name=type[0].toUpperCase()+type.slice(1);
   if(classUnavailable)add(name+' property',US,sourceName+' has no land-use class. These '+num(rows.length)+' parcels match on size and place only. They are not confirmed '+type+' sites.');
   else{const vacant=type==='industrial'?rows.filter(r=>r.type==='Vacant').length:0;add(name+' property',AP,'County assessor class, not zoning.'+(vacant?' Includes '+plural(vacant,'parcel')+' the assessor lists as vacant industrial land. Add “strictly industrial” to leave '+(vacant===1?'it':'them')+' out.':''));}
  }
  if(q.forSale)add('For sale',UV,'No listing source is connected. Nothing here is known to be on the market.');
  if(q.leaseAvailable)add('Available for lease',UV,'No leasing source is connected. This is separate from when an existing lease ends.');
  if(q.leaseExpiry)add('Lease ending or renewing',US,'Public parcel records do not publish lease dates. You can import lease evidence for exact parcels.');
  if(q.tradeYears){const cut=new Date(now);cut.setUTCFullYear(cut.getUTCFullYear()-q.tradeYears);const day=cut.toISOString().slice(0,10),recent=rows.filter(r=>r.recordedSaleDate&&r.recordedSaleDate>=day).length,none=rows.filter(r=>!r.recordedSaleDate).length;
   add('No trade in '+plural(q.tradeYears,'year'),UV,rows.length?num(recent)+' of '+num(rows.length)+' show a recorded sale since '+day+', and '+num(none)+' have no usable sale date. The list was not filtered on this. Check each property’s last recorded sale.':'Checked against recorded sale dates once parcels are found.');}
  if(q.contacts)add(q.verifiedContacts?'Verified seller contacts':'Contacts',q.verifiedContacts?US:UV,(sourced==null?'':num(sourced)+' of '+num(rows.length)+' parcels have a saved phone or email with a source. ')+'No source here confirms who has authority to sell.');
  if(q.publicOwned)add('Publicly owned',UV,'Owner names load one parcel at a time and are not a filter. Open a property to see its owner and whether the name looks public.');
  if(q.anyUtility&&!q.utilities.length)add('Utilities',US,'No water, sewer, electric or gas source is connected. Ask each local provider about service and capacity.');
  for(const u of q.utilities)add(u[0].toUpperCase()+u.slice(1)+' service',US,'No utility source is connected. Ask the local provider about service and capacity.');
  if(q.zoning)add('Zoning',US,'No zoning source is connected. Assessor class is not zoning.');
  if(q.environment)add('Flood and wetlands',UV,'Checked one property at a time with “Screen selected parcel”.');
  if(q.anyOZ||q.designatedOnly){const c=ozCounts;
   if(!c)add(q.designatedOnly?'Designated OZ 2.0 only':'Opportunity Zone',UV,'The tract check has not finished.');
   else if(c.unsupported)add(q.designatedOnly?'Designated OZ 2.0 only':'Opportunity Zone',US,'No designation list is connected for this state.');
   else add(q.designatedOnly?'Designated OZ 2.0 only':'Opportunity Zone',AP,num(c.designated)+' of '+num(c.checked)+' searched parcels ('+(c.checked?Math.round(100*c.designated/c.checked):0)+'%) are in designated tracts. '+num(c.partial)+' partly overlap one and are listed apart. '+(c.eligible?num(c.eligible)+' meet the criteria but were not designated.':''));}
  if(!complete)add('Whole area searched',UV,'The source stopped early, so more parcels may exist.');
  return out;
 }
 function render(host,rows){const doc=root.document,make=(t,x,c)=>{const e=doc.createElement(t);if(x)e.textContent=x;if(c)e.className=c;return e;};
  const box=make('section',null,'agent-message bot criteria-check');box.setAttribute('aria-label','What you asked for');box.append(make('strong','What you asked for'));const list=make('dl');
  for(const r of rows){const dt=make('dt');dt.append(make('span',r.status,'criteria-tag '+r.status.toLowerCase()),make('span',r.condition));list.append(dt,make('dd',r.note));}
  box.append(list);host.append(box);return box;}
 return {read,table,render,AP,UV,US};
});

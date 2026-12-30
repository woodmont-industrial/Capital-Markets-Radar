/* Saved copy of New Jersey's industrial parcels, so a search never waits on a slow state server.
   The state changes this file a few times a year. Each session reads the state's own "last edited" stamp and says
   plainly whether this copy is current, older, or could not be compared. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.RadarNJSnapshot=api;})(globalThis,root=>{
 'use strict';
 const BASE='assets/data/nj-industrial/';let index=null,stamp=null;const shards=new Map();
 const read=async(file,signal)=>{const r=await root.fetch(BASE+file,{credentials:'same-origin',signal});if(!r.ok)throw Error('Saved copy unavailable');return r.json();};
 const loadIndex=async signal=>{if(index)return index;const d=await read('index.json',signal);if(d.format!=='RadarNJIndustrialSnapshot'||d.version!==1)throw Error('Saved copy format changed');return index=d;};
 function decode(row,fields,scale){
  const p={};fields.forEach((f,i)=>{if(f!=='rings')p[f]=row[i];});
  const parts=row[fields.indexOf('rings')].map(part=>part.map(r=>{const out=[];let x=0,y=0;for(let i=0;i<r.length;i+=2){x+=r[i];y+=r[i+1];out.push([x/scale,y/scale]);}return out;}));
  return {type:'Feature',id:p.OBJECTID,properties:p,geometry:parts.length===1?{type:'Polygon',coordinates:parts[0]}:{type:'MultiPolygon',coordinates:parts}};}
 const touches=(f,e)=>{let a=1/0,b=1/0,c=-1/0,d=-1/0;for(const part of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)for(const [x,y] of part[0]){if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y;}return a<=e.xmax&&c>=e.xmin&&b<=e.ymax&&d>=e.ymin;};
 /* Every saved parcel in an area or a whole county. Null when the saved copy cannot be read, so the caller asks the state instead. */
 async function find({envelope=null,county='',signal}={}){
  try{
   const idx=await loadIndex(signal),want=Object.entries(idx.counties).filter(([name,c])=>envelope?c.bounds[0]<=envelope.xmax&&c.bounds[2]>=envelope.xmin&&c.bounds[1]<=envelope.ymax&&c.bounds[3]>=envelope.ymin:name.toUpperCase()===county.toUpperCase());
   if(!envelope&&!want.length)return null;
   const rows=(await Promise.all(want.map(async([name,c])=>{if(!shards.has(name)){const d=await read(c.file,signal);if(d.rows.length!==c.count)throw Error('Saved copy incomplete');shards.set(name,d.rows.map(r=>decode(r,idx.fields,idx.scale)));}return shards.get(name);}))).flat();
   const list=(envelope?rows.filter(f=>touches(f,envelope)):rows).slice().sort((a,b)=>a.id-b.id);
   /* Callers may edit a feature, so hand out copies of the properties. */
   return {features:list.map(f=>({...f,properties:{...f.properties}})),savedAt:idx.savedAt,edited:idx.stateDataEdited,source:idx.source};
  }catch(e){if(signal?.aborted)throw e;return null;}}
 /* 'current', 'older' or 'unknown'. Never blocks for more than a few seconds and never throws. */
 async function freshness({timeoutMs=4000}={}){
  if(stamp)return stamp;
  try{const idx=await loadIndex(),r=await root.fetch(idx.source+'?f=json',{credentials:'omit',signal:AbortSignal.timeout(timeoutMs)}),edited=(await r.json())?.editingInfo?.dataLastEditDate;if(!Number.isFinite(edited))return 'unknown';return stamp=edited<=idx.stateDataEdited?'current':'older';}catch{return 'unknown';}}
 const day=v=>new Date(v).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
 const note=(saved,state)=>state==='current'?'State records, last updated by New Jersey on '+day(saved.edited)+'. Checked just now: nothing newer.':state==='older'?'New Jersey has published newer records. This is the copy saved '+day(saved.savedAt)+'.':'Copy of state records saved '+day(saved.savedAt)+'. The state server did not answer, so newer records could exist.';
 /* Land that is mostly landfill or wetland is real, but it should not lead a size ranking without saying so. */
 function constraint(r){const o=r?.original||{},wet=Number(o.WETLAND_PCT);if(o.LANDFILL_NAME)return 'State-mapped landfill: '+o.LANDFILL_NAME;return o.WETLAND_PCT!=null&&wet>=50?wet+'% wetlands or water on the state’s 2015 map':'';}
 const bySize=(a,b)=>!!constraint(a)-!!constraint(b)||(b.acres??-1)-(a.acres??-1);
 return {find,freshness,note,constraint,bySize,decode};
});

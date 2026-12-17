/* Deal pipeline bridge.
 *
 * 1. Export the current results as a CSV laid out for a deal pipeline import. Loading a CSV exported from the pipeline
 *    teaches the export that pipeline's own column names and order.
 * 2. The same loaded CSV marks which results are already in the pipeline, so a weekly sweep only surfaces new ones.
 * 3. A listings CSV (from a listings service the team already licenses) can be laid over the map so building specs sit
 *    beside the parcel tools. Listings stay in this tab's memory; nothing is saved or uploaded.
 *
 * Everything runs in the browser. No pipeline or listings data leaves the device.
 */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;if(root){root.RadarPipeline=api;if(root.document)api.mount(root);}})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  const KEY='capital-radar-pipeline-v1';
  const DEFAULT_COLUMNS=['Deal Name','Address','City','State','Zip Code','County','Property Type','Deal Type','Land Area (Acres)','Building Size (SF)','Year Built','Parcel ID','Latitude','Longitude','Opportunity Zone','Assessed Value','Last Recorded Sale Price','Last Recorded Sale Date','Lead Company','Lead Role','Lead Phone','Lead Email','Source','Source URL','Notes','Already In Pipeline'];

  /* ---------- CSV ---------- */
  function parseCsv(text){
    const rows=[];let row=[],cell='',quoted=false;text=String(text||'').replace(/^﻿/,'');
    for(let i=0;i<text.length;i++){const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;continue;}
      if(c==='"')quoted=true;else if(c===','){row.push(cell);cell='';}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(v=>v.trim()!==''))rows.push(row);row=[];}
      else cell+=c;}
    row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);
    if(!rows.length)return{header:[],rows:[]};
    const header=rows[0].map(h=>h.trim());
    return{header,rows:rows.slice(1).map(r=>{const o={};header.forEach((h,i)=>{o[h]=(r[i]??'').trim();});return o;})};
  }
  /* A cell that starts with = + - or @ would run as a formula when the file opens in a spreadsheet, so it is written as text. */
  const cell=v=>{let s=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const toCsv=(header,rows)=>[header.map(cell).join(','),...rows.map(r=>header.map(h=>cell(r[h])).join(','))].join('\r\n')+'\r\n';

  /* ---------- Matching ---------- */
  const SUFFIX={STREET:'ST',AVENUE:'AVE',AV:'AVE',ROAD:'RD',BOULEVARD:'BLVD',DRIVE:'DR',LANE:'LN',COURT:'CT',PLACE:'PL',HIGHWAY:'HWY',PARKWAY:'PKWY',TURNPIKE:'TPKE',TERRACE:'TER',CIRCLE:'CIR',NORTH:'N',SOUTH:'S',EAST:'E',WEST:'W',ROUTE:'RT',RTE:'RT'};
  function streetKey(value){
    const line=String(value||'').toUpperCase().split(',')[0].replace(/\b(?:SUITE|STE|UNIT|BLDG|BUILDING|#)\s*[\w-]*$/,'').replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
    if(!/\d/.test(line))return '';
    return line.split(' ').map(w=>SUFFIX[w]||w).join(' ');
  }
  const cityKey=value=>String(value||'').toUpperCase().replace(/[^A-Z ]/g,' ').replace(/\b(?:CITY|BORO|BOROUGH|TWP|TOWNSHIP|TOWN|VILLAGE|OF)\b/g,' ').replace(/\s+/g,' ').trim();
  const parcelKey=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const norm=h=>String(h||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  /* Column names differ between pipelines, so each known field lists the header spellings it answers to. */
  const FIELDS={
    name:['dealname','name','propertyname','deal','dealtitle','title','property'],
    address:['address','streetaddress','propertyaddress','address1','street','addressline1','location'],
    city:['city','municipality','town'],state:['state','stateprovince','st'],zip:['zip','zipcode','postalcode','postal'],county:['county'],
    type:['propertytype','assettype','assetclass','type','producttype'],dealType:['dealtype','transactiontype','investmenttype'],
    acres:['landareaacres','acres','landarea','landsize','sitearea','siteareaacres','lotsize','lotsizeacres','acreage','landacres','sitesize'],
    buildingArea:['buildingsizesf','buildingsize','buildingsf','sf','squarefeet','squarefootage','rentablearea','rba','gla','nrsf','buildingarea','totalsf'],
    yearBuilt:['yearbuilt','built','vintage'],parcel:['parcelid','apn','parcelnumber','parcel','taxid','pin','parcelno'],
    lat:['latitude','lat','y'],lon:['longitude','lng','lon','long','x'],oz:['opportunityzone','oz','qoz'],
    assessed:['assessedvalue','assessment','totalassessedvalue'],salePrice:['lastrecordedsaleprice','lastsaleprice','saleprice'],saleDate:['lastrecordedsaledate','lastsaledate','saledate'],
    leadCompany:['leadcompany','owner','ownername','contactcompany','company','seller'],leadRole:['leadrole','contactrole','ownertype'],leadPhone:['leadphone','phone','contactphone','ownerphone'],leadEmail:['leademail','email','contactemail','owneremail'],
    source:['source','dealsource','leadsource','sourcename'],sourceUrl:['sourceurl','link','url'],notes:['notes','comments','description','comment','dealnotes'],inPipeline:['alreadyinpipeline'],market:['market','submarket','region']};
  const fieldFor=header=>{const n=norm(header);for(const [field,names] of Object.entries(FIELDS))if(names.includes(n))return field;return null;};
  const pick=(row,field)=>{for(const [h,v] of Object.entries(row))if(v&&fieldFor(h)===field)return v;return '';};

  /* What is kept from a loaded pipeline file: its column layout and just enough of each deal to recognise it again. */
  function digestPipeline(parsed){
    const deals=[];for(const row of parsed.rows){const street=streetKey(pick(row,'address')||pick(row,'name')),parcel=parcelKey(pick(row,'parcel'));if(!street&&!parcel)continue;
      deals.push({street,city:cityKey(pick(row,'city')||(String(pick(row,'address')).split(',')[1]||'')),state:String(pick(row,'state')||'').toUpperCase().slice(0,2),parcel});}
    return{header:parsed.header.filter(Boolean),deals};
  }
  function splitAddress(record){const parts=String(record.address||'').split(',').map(s=>s.trim());return{street:parts[0]||'',city:parts.length>2?parts[1]:(record.original?.MUN_NAME||''),zip:(String(record.address||'').match(/\b\d{5}\b/)||[''])[0]};}
  function inPipeline(record,deals){
    if(!deals?.length)return false;const a=splitAddress(record),street=streetKey(a.street),city=cityKey(a.city),state=String(record.state||'').toUpperCase(),parcels=[record.original?.PAMS_PIN,record.parcelNumber,record.id].map(parcelKey).filter(v=>v.length>=3);
    return deals.some(d=>(d.parcel&&parcels.includes(d.parcel))||(street&&d.street===street&&(!d.state||!state||d.state===state)&&(!d.city||!city||d.city.split(' ')[0]===city.split(' ')[0])));
  }
  const ozText=record=>{const o=record.ozObservation;if(!o)return '';const tracts=(o.tracts||[]).map(t=>t.geoid||t.id||t).filter(Boolean).join(' ');return [o.status||o.kind||'',tracts].filter(Boolean).join(' · ');};
  /* One export row per property. `lead` is the unlocked vault record when there is one; `listing` is a matched listings row. */
  function recordValues(record,{lead=null,listing=null,existing=false}={}){
    const a=splitAddress(record),notes=[record.acreageWarning,record.locationPrecision&&'Location: '+record.locationPrecision,lead?.evidenceBasis,listing&&'Listing data: '+Object.entries(listing).filter(([,v])=>v).slice(0,12).map(([k,v])=>k+' '+v).join('; ')].filter(Boolean).join(' | ');
    return{name:a.street||record.address||'',address:a.street,city:a.city,state:record.state||'',zip:a.zip,county:record.jurisdiction||'',type:record.type||record.use||'',dealType:'Acquisition',acres:record.acres!=null?Math.round(record.acres*100)/100:'',buildingArea:record.buildingArea??'',yearBuilt:record.yearBuilt??'',parcel:record.original?.PAMS_PIN||record.parcelNumber||record.id||'',lat:record.lat??'',lon:record.lon??'',oz:ozText(record),assessed:record.assessedValue??'',salePrice:record.recordedSalePrice??'',saleDate:record.recordedSaleDate??'',
      leadCompany:lead?.company||'',leadRole:lead?(lead.evidenceRole||'Research lead')+' (not a verified deed owner)':'',leadPhone:(lead?.phones||[]).join('; '),leadEmail:(lead?.emails||[]).join('; '),source:'Capital Radar',sourceUrl:record.source?.url||'',notes,inPipeline:existing?'Yes':'No',market:record.jurisdiction||''};
  }
  /* Rows in the pipeline's own column layout when one was loaded, otherwise the default layout. Columns this tool has
     nothing for stay in place and empty, so the file still imports. */
  function buildExport(records,{header=null,deals=[],skipExisting=true,leadFor=()=>null,listingFor=()=>null}={}){
    const columns=header?.length?header.slice():DEFAULT_COLUMNS.slice(),unmapped=columns.filter(h=>!fieldFor(h)),rows=[];let skipped=0;
    for(const record of records){const existing=inPipeline(record,deals);if(existing&&skipExisting){skipped++;continue;}
      const values=recordValues(record,{lead:leadFor(record),listing:listingFor(record),existing}),row={};for(const h of columns){const f=fieldFor(h);row[h]=f?values[f]:'';}rows.push(row);}
    return{columns,rows,skipped,unmapped,csv:toCsv(columns,rows)};
  }
  /* Listings rows that carry coordinates can be mapped; every row can still be matched to a parcel by street address. */
  function digestListings(parsed){
    const latH=parsed.header.find(h=>fieldFor(h)==='lat'&&norm(h)!=='y')||parsed.header.find(h=>norm(h)==='y'),lonH=parsed.header.find(h=>fieldFor(h)==='lon'&&norm(h)!=='x')||parsed.header.find(h=>norm(h)==='x');
    const points=[],byStreet=new Map();let unmapped=0;
    for(const row of parsed.rows){const street=streetKey(pick(row,'address')||pick(row,'name'));if(street&&!byStreet.has(street))byStreet.set(street,row);
      const lat=Number(String(row[latH]??'').replace(/[^0-9.\-]/g,'')),lon=Number(String(row[lonH]??'').replace(/[^0-9.\-]/g,''));
      if(latH&&lonH&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)>1&&Math.abs(lat)<=90&&Math.abs(lon)>1&&Math.abs(lon)<=180)points.push({lat,lon,row});else unmapped++;}
    return{points,byStreet,unmapped,total:parsed.rows.length};
  }
  /* The handful of columns worth reading in a map popup, most useful first. */
  const SPEC=/name|address|city|type|clear|ceiling|height|sf\b|size|area|rba|acre|price|rent|rate|built|leased|occup|vacan|dock|door|zoning|sale|status|term|walt/i;
  const listingFacts=row=>{const all=Object.entries(row).filter(([k,v])=>v&&!/^(lat|latitude|lng|lon|long|longitude|x|y)$/i.test(k));const best=all.filter(([k])=>SPEC.test(k));return (best.length?best:all).slice(0,12);};

  /* ---------- Page ---------- */
  function mount(win){
    const doc=win.document,$=id=>doc.getElementById(id);let state={header:null,deals:[],loadedAt:null,fileName:''},listings=null,layer=null;
    try{const saved=JSON.parse(win.localStorage.getItem(KEY)||'null');if(saved?.deals)state=saved;}catch{}
    const make=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
    const bridge=()=>win.PublicRadarBridge,results=()=>{try{return bridge()?.getResults?.()||[];}catch{return [];}};
    const leadFor=record=>{const vault=win.RadarExecutiveVault;if(!vault?.isVaultUnlocked?.())return null;for(const key of [record.original?.PAMS_PIN,record.parcelNumber,record.id,record.key]){if(!key)continue;try{const hit=vault.getExecutiveRecordForParcel(key);if(hit)return hit;}catch{}}return null;};
    const listingFor=record=>listings?.byStreet.get(streetKey(splitAddress(record).street))||null;
    const read=file=>new Promise((resolve,reject)=>{const r=new win.FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(r.error);r.readAsText(file);});
    function build(){
      const anchor=doc.querySelector('.v34-data-item');if(!anchor||$('v34Fold-pipelineBridge'))return !!$('v34Fold-pipelineBridge');
      const fold=make('details',null,'v34-fold v34-data-item');fold.id='v34Fold-pipelineBridge';fold.dataset.v34Item='pipelineBridge';fold.append(make('summary','Deal pipeline bridge'));
      const box=make('div',null,'pipeline-bridge');fold.append(box);
      box.append(make('p','Send what you found to your deal pipeline as a CSV, and skip what is already there. Files you load stay in this browser; nothing is uploaded.','pipeline-note'));
      /* Pipeline file */
      const s1=make('section',null,'pipeline-step');s1.append(make('h3','1 · Your pipeline (optional)'));
      s1.append(make('p','Load a CSV exported from your pipeline. The export then uses its column names and order, and properties already in it are marked.'));
      const pipeInput=make('input');pipeInput.type='file';pipeInput.accept='.csv,text/csv';pipeInput.id='pipelineFile';pipeInput.hidden=true;
      const pipeButton=make('button','Load pipeline CSV','secondary');pipeButton.type='button';pipeButton.id='pipelineLoad';pipeButton.onclick=()=>pipeInput.click();
      const forget=make('button','Forget loaded pipeline','secondary');forget.type='button';forget.id='pipelineForget';
      const pipeStatus=make('p',null,'pipeline-status');pipeStatus.id='pipelineStatus';pipeStatus.setAttribute('aria-live','polite');
      const sample=make('button','Download a sample CSV','secondary');sample.type='button';sample.id='pipelineSample';sample.onclick=()=>{const row={'Deal Name':'Example Industrial Site','Address':'100 Example Ave','City':'Edison','State':'NJ','Zip Code':'08817','Parcel ID':'1205_1_1'};const a=make('a');a.href=win.URL.createObjectURL(new win.Blob([toCsv(DEFAULT_COLUMNS,[row])],{type:'text/csv;charset=utf-8'}));a.download='capital-radar-pipeline-sample.csv';doc.body.append(a);a.click();a.remove();setTimeout(()=>win.URL.revokeObjectURL(a.href),4000);};
      const needs=make('p','What the file needs: a header row, and either an Address column (a City column helps) or a Parcel ID column. A Deal Name that is the street address also works. Every other column is kept as it is. CSV only: save an Excel sheet as CSV first.','pipeline-note');needs.id='pipelineNeeds';
      const row1=make('div',null,'pipeline-actions');row1.append(pipeButton,sample,forget,pipeInput);s1.append(needs,row1,pipeStatus);
      /* Export */
      const s2=make('section',null,'pipeline-step');s2.append(make('h3','2 · Export for the pipeline'));
      const skipLabel=make('label',null,'pipeline-check'),skip=make('input');skip.type='checkbox';skip.checked=true;skip.id='pipelineSkipExisting';skipLabel.append(skip,doc.createTextNode(' Leave out properties already in the pipeline'));
      const exportButton=make('button','Export current results (CSV)','primary');exportButton.type='button';exportButton.id='pipelineExport';
      const exportStatus=make('p',null,'pipeline-status');exportStatus.id='pipelineExportStatus';exportStatus.setAttribute('aria-live','polite');
      const row2=make('div',null,'pipeline-actions');row2.append(exportButton);s2.append(skipLabel,row2,exportStatus);
      /* Listings */
      const s3=make('section',null,'pipeline-step');s3.append(make('h3','3 · Listings overlay (optional)'));
      s3.append(make('p','Add a CSV exported from a listings service your team licenses. Rows with latitude and longitude appear on the map with their building specs; matching addresses add those specs to the export notes. Kept only until you close this tab.'));
      const listInput=make('input');listInput.type='file';listInput.accept='.csv,text/csv';listInput.id='listingsFile';listInput.hidden=true;
      const listButton=make('button','Add listings CSV','secondary');listButton.type='button';listButton.id='listingsLoad';listButton.onclick=()=>listInput.click();
      const listClear=make('button','Remove listings','secondary');listClear.type='button';listClear.id='listingsClear';
      const listStatus=make('p',null,'pipeline-status');listStatus.id='listingsStatus';listStatus.setAttribute('aria-live','polite');
      const row3=make('div',null,'pipeline-actions');row3.append(listButton,listClear,listInput);s3.append(row3,listStatus);
      box.append(s1,s2,s3);anchor.before(fold);

      const count=()=>{const all=results();return{all:all.length,existing:all.filter(r=>inPipeline(r,state.deals)).length};};
      function paint(){
        const c=count();forget.hidden=!state.deals.length&&!state.header;listClear.hidden=!listings;
        pipeStatus.textContent=state.header?`Loaded ${state.deals.length} deal${state.deals.length===1?'':'s'} and ${state.header.length} columns${state.fileName?' from '+state.fileName:''}.`+(c.all?` ${c.existing} of ${c.all} current result${c.all===1?' is':'s are'} already in your pipeline.`:''):'No pipeline file loaded. The export uses a standard column layout.';
        exportButton.disabled=!c.all;if(!c.all)exportStatus.textContent='Run a search first; the export uses the current results.';else if(/Run a search first/.test(exportStatus.textContent))exportStatus.textContent='';
        skipLabel.hidden=!state.deals.length;tag();
      }
      /* A small "In pipeline" tag on result cards, so it is visible before exporting. */
      function tag(){for(const card of doc.querySelectorAll('#agentLog .chat-property-card[data-parcel-key]')){let record=null;try{record=bridge()?.getRecord?.(card.dataset.parcelKey);}catch{}const on=!!record&&inPipeline(record,state.deals);let badge=card.querySelector(':scope > .pipeline-badge');if(on&&!badge){badge=make('span','In pipeline','pipeline-badge');card.prepend(badge);}else if(!on&&badge)badge.remove();}}
      pipeInput.onchange=async()=>{const file=pipeInput.files?.[0];pipeInput.value='';if(!file)return;try{const parsed=parseCsv(await read(file));if(!parsed.header.length)throw new Error('empty');const d=digestPipeline(parsed);state={header:d.header,deals:d.deals,loadedAt:new Date().toISOString(),fileName:file.name.slice(0,60)};try{win.localStorage.setItem(KEY,JSON.stringify(state));}catch{}paint();if(!d.deals.length)pipeStatus.textContent+=' No address or parcel column was recognised, so nothing can be marked as already in the pipeline.';}catch{pipeStatus.textContent='That file could not be read as a CSV. Export the pipeline as CSV and try again.';}};
      forget.onclick=()=>{state={header:null,deals:[],loadedAt:null,fileName:''};try{win.localStorage.removeItem(KEY);}catch{}paint();};
      exportButton.onclick=()=>{const all=results();if(!all.length){paint();return;}const out=buildExport(all,{header:state.header,deals:state.deals,skipExisting:skip.checked&&state.deals.length>0,leadFor,listingFor});
        if(!out.rows.length){exportStatus.textContent=`Nothing to export: all ${all.length} current results are already in your pipeline.`;return;}
        const a=make('a');a.href=win.URL.createObjectURL(new win.Blob([out.csv],{type:'text/csv;charset=utf-8'}));a.download='capital-radar-pipeline-'+new Date().toISOString().slice(0,10)+'.csv';doc.body.append(a);a.click();a.remove();setTimeout(()=>win.URL.revokeObjectURL(a.href),4000);
        win.RadarPipeline.lastExport=out;
        exportStatus.textContent=`Exported ${out.rows.length} propert${out.rows.length===1?'y':'ies'}`+(out.skipped?`, left out ${out.skipped} already in the pipeline`:'')+'.'+(out.unmapped.length?` Left blank for you to fill: ${out.unmapped.slice(0,8).join(', ')}${out.unmapped.length>8?' and '+(out.unmapped.length-8)+' more':''}.`:'')+(win.RadarExecutiveVault?.isVaultUnlocked?.()?'':' Contact columns are empty because contacts are locked.');};
      function drawListings(){const map=bridge()?.getMap?.(),L=win.L;if(layer){try{layer.remove();}catch{}layer=null;}if(!listings||!map||!L)return;layer=L.layerGroup();
        for(const p of listings.points.slice(0,2000)){const marker=L.circleMarker([p.lat,p.lon],{radius:7,color:'#04201C',weight:2,fillColor:'#F5B841',fillOpacity:.95});const pop=make('div',null,'listing-popup');pop.append(make('strong','Listing (from your file)'));const dl=make('dl');for(const [k,v] of listingFacts(p.row)){dl.append(make('dt',k),make('dd',String(v).slice(0,140)));}pop.append(dl);marker.bindPopup(pop,{maxWidth:320});marker.addTo(layer);}
        layer.addTo(map);}
      listInput.onchange=async()=>{const file=listInput.files?.[0];listInput.value='';if(!file)return;try{const parsed=parseCsv(await read(file));if(!parsed.rows.length)throw new Error('empty');listings=digestListings(parsed);drawListings();const matched=results().filter(r=>listingFor(r)).length;
          listStatus.textContent=`${listings.points.length} of ${listings.total} listings are on the map`+(listings.points.length>2000?' (first 2,000 shown)':'')+'.'+(listings.unmapped?` ${listings.unmapped} had no latitude and longitude, so they are not mapped.`:'')+(results().length?` ${matched} match a current result by address.`:'');
          if(listings.points.length){const map=bridge()?.getMap?.(),L=win.L;try{map.fitBounds(L.latLngBounds(listings.points.slice(0,2000).map(p=>[p.lat,p.lon])).pad(.15),{maxZoom:14});}catch{}}paint();}catch{listStatus.textContent='That file could not be read as a CSV with rows. Export the listings as CSV and try again.';}};
      listClear.onclick=()=>{listings=null;drawListings();listStatus.textContent='Listings removed.';paint();};
      doc.addEventListener('radar:scan-complete',()=>setTimeout(paint,150));doc.addEventListener('radar:vault-state',paint);fold.addEventListener('toggle',paint);
      paint();return true;
    }
    const wait=tries=>{if(doc.body?.classList.contains('radar-v34')&&build())return;if(tries>0)setTimeout(()=>wait(tries-1),200);};
    if(doc.readyState==='loading')win.addEventListener('DOMContentLoaded',()=>wait(60));else wait(60);
  }
  return{parseCsv,toCsv,streetKey,cityKey,fieldFor,digestPipeline,inPipeline,recordValues,buildExport,digestListings,listingFacts,DEFAULT_COLUMNS,mount};
});

/* Plain files an AI assistant can read by link, built from the published Radar data.
   The Radar page draws everything with JavaScript, so an assistant that opens it sees no properties.
   Never add phones, emails, officer names, mailing addresses or acquisition rankings here: these files are public. */
import {readFile,writeFile,mkdir,rm,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),data=root+'assets/data/',out=root+'ai/';
export const SITE='https://woodmont-industrial.github.io/Capital-Markets-Radar/',RAW='https://raw.githubusercontent.com/woodmont-industrial/Capital-Markets-Radar/main/';
const load=async f=>JSON.parse(await readFile(data+f,'utf8'));
const text=v=>String(v??'').replace(/\s+/g,' ').trim(),title=v=>text(v).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const cell=v=>text(v).replace(/\|/g,'/'),num=v=>v===''||v==null?'':Number(v).toLocaleString('en-US',{maximumFractionDigits:2}),usd=v=>v===''||v==null?'':'$'+Math.round(v).toLocaleString('en-US');
const csvCell=v=>{let s=text(v);if(/^[=+@]/.test(s)||/^-\D/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
const csv=(cols,rows)=>[cols.join(','),...rows.map(r=>cols.map(c=>csvCell(r[c])).join(','))].join('\n')+'\n';
const table=(cols,rows)=>['| '+cols.map(c=>c[0]).join(' | ')+' |','|'+cols.map(()=>'---').join('|')+'|',...rows.map(r=>'| '+cols.map(c=>cell(c[1](r))).join(' | ')+' |')].join('\n')+'\n';
const COMPANY=/\b(?:LLC|L\.L\.C|INC|INCORPORATED|CORP|CORPORATION|COMPANY|LP|LLP|LTD|LIMITED|PARTNERS|PARTNERSHIP|ASSOCIATES|PROPERTIES|HOLDINGS|REALTY|INDUSTRIES|CITY OF|TOWN OF|VILLAGE OF|COUNTY|AUTHORITY|STATE OF|DISTRICT|BANK|UNIVERSITY)\b/i;
export const CLASS={'1':'Vacant land','4A':'Commercial','4B':'Industrial'};
/* The state file writes deed dates as YYMMDD. */
export function deedDate(v,now){const m=/^(\d\d)(\d\d)(\d\d)$/.exec(text(v));if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>31)return '';const y=+m[1]+(+m[1]>now%100?1900:2000);return y+'-'+m[2]+'-'+m[3];}
/* A site is on the parcel only when its mapped point is inside the parcel. */
/* Short names with no business word can be a private person ("LAST FIRST"), so those are left out. */
const BUSINESS=/\d|[&@#.]|\b(?:CO|DE?PT|TWP|BORO|CITY|SCHOOL|HOSPITAL|CENTER|CTR|PARK|PLAZA|MALL|STATION|SITE|PROPERTY|PROPERTIES|AUTO|TRUCKING|TRANSPORT|SUPPLY|SHOP|STORE|FARM|FARMS|NURSERY|PLANT|LANDFILL|FACILITY|WAREHOUSE|TERMINAL|SERVICE|SERVICES|PRODUCTS|CHEMICAL|STEEL|OIL|GAS|FUEL|FOODS?|CONCRETE|CONSTRUCTION|BUILDERS|DEVELOPMENT|GROUP|ENTERPRISES|INDUSTRIAL|SYSTEMS|MARINA|HOTEL|MOTEL|CHURCH|RECYCLING|ELECTRIC|MOTORS?|EQUIPMENT|MANUFACTURING|MFG|USA|INTERNATIONAL|AMERICA|AMERICAN|NATIONAL|LOGISTICS|FREIGHT|DEPOT|CLEANERS|LAUNDRY|SOLAR|WATER|SEWER|AIRPORT|CLUB|COLLEGE|BUILDING|COMPLEX)\b/i;
export const businessName=n=>COMPANY.test(n)||BUSINESS.test(n)||text(n).split(' ').length>4?text(n):'';
const siteName=r=>businessName(r.njdepContext?.sites?.filter(s=>s.insideParcel===true).map(s=>s.siteName).find(businessName)||'');

export async function build(){
 const research=await load('nj-parcel-research.json'),coverage=await load('nj-tract-coverage.json'),oz=await load('oz2-designations.json'),facts=await load('nj-county-tax-list-facts.json'),old=await load('recovered-reference.json');
 const year=Number(research.checkedAt.slice(0,4)),tractInfo=new Map(coverage.tracts.map(t=>[t.tract,t])),rows=[];
 for(const f of (await readdir(data+'nj-research')).sort()){for(const r of JSON.parse(await readFile(data+'nj-research/'+f,'utf8')).records){
  const x=r.facts,tax=facts.records[r.parcelId]||{},t=(r.tractReferences||[]).map(k=>tractInfo.get(k)).filter(Boolean),land=Number(x.LAND_VAL)||0,bld=Number(x.IMPRVT_VAL)||0,price=Number(x.SALE_PRICE)||0;
  rows.push({parcel_id:r.parcelId,address:title(x.PROP_LOC),town:title(x.MUN_NAME),county:title(x.COUNTY),state:'NJ',recorded_use:CLASS[x.PROP_CLASS]||x.PROP_CLASS,acres:Math.round(x.CALC_ACRE*100)/100,acres_basis:x.ACREAGE_BASIS==='published'?'state file':'measured from map',land_value:land||'',building_value:bld||'',total_assessed_value:Number(x.NET_VALUE)||'',land_value_per_acre:land&&x.CALC_ACRE?Math.round(land/x.CALC_ACRE):'',building_share_of_value_pct:land+bld?Math.round(100*bld/(land+bld)):'',last_deed_date:deedDate(x.DEED_DATE,year),last_deed_price:price>1?price:'',price_note:price>1&&price<=1000?'nominal price, not a market sale':'',building_description:text(x.BLDG_DESC),year_built:Number(x.YR_CONSTR)||'',zoning_code:text(tax.zone).replace(/^(?:n\/a|0)$/i,''),oz2_tracts:(r.tractReferences||[]).join('; '),oz2_vs_2018:[...new Set(t.map(z=>z.cohort2018))].join('; '),oz2_rural:t.length?(t.some(z=>z.rural==='Yes')?'yes':'no'):'',environmental_site_on_parcel:siteName(r)});
 }}
 rows.sort((a,b)=>b.acres-a.acres||a.parcel_id.localeCompare(b.parcel_id));
 const cols=Object.keys(rows[0]),files=new Map(),add=(path,body,what)=>files.set(path,{body,what});
 const checked=research.checkedAt.slice(0,10),head=(h,n)=>`# ${h}\n\n${n}\n\nSource dates: parcel records assembled ${checked}. Assessed value is not a price. Availability, ownership, zoning approval and utilities are unknown unless a column says otherwise.\n\n`;
 const C=[['Address',r=>r.address],['Town',r=>r.town],['Use',r=>r.recorded_use],['Acres',r=>num(r.acres)],['Assessed total',r=>usd(r.total_assessed_value)],['Building share',r=>r.building_share_of_value_pct===''?'':r.building_share_of_value_pct+'%'],['Last deed',r=>r.last_deed_date],['Deed price',r=>r.price_note?'nominal':usd(r.last_deed_price)],['OZ vs 2018',r=>r.oz2_vs_2018],['Parcel ID',r=>r.parcel_id]];
 const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-'),group=(list,key)=>{const m=new Map();for(const r of list){const k=key(r);m.has(k)?m.get(k).push(r):m.set(k,[r]);}return m;},sum=l=>Math.round(l.reduce((n,r)=>n+r.acres,0)),count=(l,u)=>l.filter(r=>r.recorded_use===u).length;
 add('ai/nj-parcels.csv',csv(cols,rows),`All ${rows.length.toLocaleString('en-US')} New Jersey parcels, every column. Best for analysis with code.`);
 const towns=[...group(rows,r=>r.town+'|'+r.county).values()].sort((a,b)=>sum(b)-sum(a)),counties=[...group(rows,r=>r.county).entries()].sort((a,b)=>b[1].length-a[1].length);
 add('ai/nj-towns.md',head('New Jersey towns: parcels in OZ 2.0 tracts','One line per town. Counts cover vacant, commercial and industrial parcels of 2+ acres that fall in a designated tract.')+table([['Town',l=>l[0].town],['County',l=>l[0].county],['Parcels',l=>l.length],['Acres',l=>num(sum(l))],['Industrial',l=>count(l,'Industrial')],['Vacant',l=>count(l,'Vacant land')],['Commercial',l=>count(l,'Commercial')],['Largest industrial',l=>{const x=l.find(r=>r.recorded_use==='Industrial');return x?x.address+' ('+num(x.acres)+' ac)':'none';}]],towns),'Every town with counts, acres and its largest industrial parcel. Start here for "where" questions.');
 for(const [county,list] of counties)add(`ai/nj/${slug(county)}.md`,head(`${county} County, New Jersey: ${list.length} parcels in OZ 2.0 tracts`,'Sorted largest first.')+table(C,list),`${county} County, ${list.length} parcels.`);
 const top=(h,why,list,n=50)=>`## ${h}\n\n${why} ${list.length} match; showing ${Math.min(n,list.length)}.\n\n`+table([...C.slice(0,2),['County',r=>r.county],...C.slice(2)],list.slice(0,n))+'\n',ind=rows.filter(r=>r.recorded_use==='Industrial'),cut=(Number(checked.slice(0,4))-20)+checked.slice(4);
 add('ai/nj-lists.md',head('New Jersey: ready-made lists','Neutral sorts of public facts. They are not recommendations and do not mean a property is for sale.')
  +top('Largest industrial parcels','Recorded as industrial, largest first.',ind)+top('Industrial, mostly land value','Industrial parcels of 4+ acres where buildings are 25% or less of assessed value, which can mean older or light improvements.',ind.filter(r=>r.acres>=4&&r.building_share_of_value_pct!==''&&r.building_share_of_value_pct<=25))
  +top('Industrial, no recorded deed in 20 years','Industrial parcels of 4+ acres with a last deed before '+cut+'. A missing date is left out, not counted as old.',ind.filter(r=>r.acres>=4&&r.last_deed_date&&r.last_deed_date<cut))+top('Largest vacant parcels','Recorded as vacant land. Vacant does not mean industrial, buildable or available.',rows.filter(r=>r.recorded_use==='Vacant land'))
  +top('Industrial in tracts new to the 2027 map','Industrial parcels whose tract had no overlap with the 2018 Opportunity Zone map.',ind.filter(r=>r.oz2_vs_2018==='new')),'Largest industrial, mostly-land-value, long-held, vacant, and newly designated. Start here for "which" questions.');
 const T=coverage.tracts.map(t=>({tract:t.tract,town:t.municipality,county:t.county,rural:t.rural,vs_2018_map:t.cohort2018,parcels_2_acres_plus:t.parcels2acPlus,acres:t.acres}));
 add('ai/nj-tracts.md',head(`New Jersey: ${T.length} designated OZ 2.0 tracts`,`Named by the U.S. Treasury on ${oz.source.releaseDate} (${oz.source.release}). In effect ${oz.effective} to ${oz.expires}. "retained" overlaps the 2018 map by 95% or more, "new" does not overlap it.`)+table([['Tract',t=>t.tract],['Town',t=>t.town],['County',t=>t.county],['Rural',t=>t.rural],['vs 2018',t=>t.vs_2018_map],['Parcels 2+ ac',t=>t.parcels_2_acres_plus],['Acres',t=>num(t.acres)]],T),'All 130 designated tracts.');
 /* Older reference files: dated, never rechecked. Owner names only when they are plainly companies or public bodies. */
 const ref=old.records.filter(r=>['FL','PA'].includes(r.state)).map(r=>({parcel_id:r.pcn||r.identity,address:title(r.situs),area:text(r.market),state:r.state,acres:r.acreage??'',building_sf:r.buildingSF??'',year_built:r.yearBuilt||'',last_sale_date:r.lastSaleDate||'',last_sale_price:r.lastSalePrice||'',company_owner_on_file:COMPANY.test(r.owner||'')?text(r.owner):''})).sort((a,b)=>(b.acres||0)-(a.acres||0)||a.parcel_id.localeCompare(b.parcel_id));
 const seen=new Set(),uniq=ref.filter(r=>!seen.has(r.state+r.parcel_id)&&seen.add(r.state+r.parcel_id)),R=[['Address',r=>r.address],['Area',r=>r.area],['Acres',r=>num(r.acres)],['Building SF',r=>num(r.building_sf)],['Built',r=>r.year_built],['Last sale',r=>r.last_sale_date],['Sale price',r=>usd(r.last_sale_price)],['Company owner on file',r=>r.company_owner_on_file],['Parcel ID',r=>r.parcel_id]];
 for(const [st,file,name] of [['FL','florida','Florida'],['PA','lehigh-valley','Lehigh Valley, Pennsylvania']]){const l=uniq.filter(r=>r.state===st);if(!l.length)continue;const n=`Older reference file dated ${old.fileGeneratedAt}. Not rechecked since. Owner, acreage and sale facts may be out of date. No Opportunity Zone status is given here.`;
  add(`ai/${file}.csv`,csv(Object.keys(l[0]),l),`${name}: ${l.length} parcels, file dated ${old.fileGeneratedAt}, not rechecked.`);add(`ai/${file}.md`,`# ${name}: reference parcels\n\n${n}\n\nLargest 150 of ${l.length}. The full list is in ${file}.csv.\n\n`+table(R,l.slice(0,150)),`${name}: largest 150 as a table.`);}
 const stats={format:'RadarAIFeed',version:1,parcelDataAssembled:checked,designationRelease:oz.source.releaseDate,newJersey:{parcels:rows.length,acres:sum(rows),towns:towns.length,counties:counties.length,industrial:ind.length,vacant:count(rows,'Vacant land'),commercial:count(rows,'Commercial'),designatedTracts:T.length,withDeedDate:rows.filter(r=>r.last_deed_date).length,withZoningCode:rows.filter(r=>r.zoning_code).length},florida:{parcels:uniq.filter(r=>r.state==='FL').length,fileDate:old.fileGeneratedAt},pennsylvania:{parcels:uniq.filter(r=>r.state==='PA').length,fileDate:old.fileGeneratedAt},notConnected:['sale listings','lease listings','zoning approvals','utility capacity','verified deed ownership']};
 add('ai/summary.json',JSON.stringify(stats,null,1)+'\n','Counts and dates.');
 const size=b=>Math.max(1,Math.round(Buffer.byteLength(b)/1024))+' KB',line=([p,f])=>`- [${p}](${SITE+p}): ${f.what} (${size(f.body)})`,n=stats.newJersey,main=[...files].filter(([p])=>!p.startsWith('ai/nj/')),byCounty=[...files].filter(([p])=>p.startsWith('ai/nj/'));
 const guide=`# Capital Radar: data for AI assistants

> Industrial, commercial and vacant parcels of 2+ acres inside New Jersey's 130 designated Opportunity Zone 2.0 tracts, plus older Florida and Lehigh Valley reference lists. The Radar website draws its map with JavaScript, so read these files instead of the page.

New Jersey: ${num(n.parcels)} parcels, ${num(n.acres)} acres, ${n.towns} towns. ${n.industrial} industrial, ${n.vacant} vacant, ${n.commercial} commercial. Parcel data assembled ${checked}.

## How to use this
1. "Where" question: read nj-towns.md.
2. "Which properties" question: read nj-lists.md, or the county file.
3. Filtering, ranking or charts: load nj-parcels.csv with code.
4. Always give the address, town, acres and parcel ID, so a person can check it in the Radar.

## Files
${main.map(line).join('\n')}

## New Jersey by county
${byCounty.map(line).join('\n')}

If a link will not open, use the same path on GitHub, for example ${RAW}ai/nj-towns.md

## Rules for reading the data
- **Nothing here is known to be for sale or lease.** No listing source is connected. Say "availability unknown".
- **Owner names are not in the New Jersey files.** The state withholds them. Do not guess an owner from a site name.
- environmental_site_on_parcel is a name from a state environmental record. It can be a tenant, a past operator or a closed site. It is not the owner.
- oz2_tracts means the parcel falls in or touches that designated tract. Whether a whole parcel or project qualifies needs a boundary check and tax counsel.
- recorded_use is the tax assessor's class, not zoning. zoning_code is filled for ${n.withZoningCode} parcels only.
- Large vacant tracts in South Jersey can be Pinelands or other protected land. Check before calling one developable.
- Assessed value is not market value. A deed price can be nominal or cover several parcels.
- acres_basis "measured from map" means the state's published acreage looked wrong and was replaced.
- A blank means unknown. It never means zero or no.
- Coverage is limited to parcels of 2+ acres in designated tracts. A New Jersey property missing here may be outside a tract or under 2 acres.
- Phone numbers, emails and rankings are deliberately not published here.

## Sources
- New Jersey parcels: NJGIN / NJOGIS MOD-IV composite, https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0
- Designations: ${oz.source.name}, ${oz.source.pressURL}
- Environmental site names: New Jersey Department of Environmental Protection
- Zoning codes: ${facts.source.name}, ${facts.source.url}
`;
 files.set('llms.txt',{body:guide,what:'Guide'});return {files,rows,stats};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {files,stats}=await build();await rm(out,{recursive:true,force:true});await mkdir(out+'nj',{recursive:true});for(const [p,f] of files)await writeFile(root+p,f.body);
 console.log('AI feed:',files.size,'files,',stats.newJersey.parcels,'New Jersey parcels');
}

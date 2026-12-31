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

/* Acres from the parcel outline. Used when the state's published figure is plainly wrong (some are square feet). */
export function mapAcres(parts,scale){let total=0;for(const part of parts)part.forEach((ring,i)=>{let x=0,y=0,a=0,px,py,lat=0,n=0;for(let k=0;k<ring.length;k+=2){x+=ring[k];y+=ring[k+1];if(k)a+=px*y-x*py;px=x;py=y;lat+=y;n++;}const m=Math.abs(a/2)/scale/scale*111132*111320*Math.cos(lat/n/scale*Math.PI/180);total+=i?-m:m;});return total/4046.856;}
/* The Treasury sales file is newer than the deeds in the parcel file. When it holds a later deed for a parcel, that deed wins. */
export function latestDeeds(sales){const m=new Map();for(const x of sales)if(!m.has(x.parcel)||x.deed>m.get(x.parcel).deed||(x.deed===m.get(x.parcel).deed&&x.price>m.get(x.parcel).price))m.set(x.parcel,x);
 return r=>{const x=m.get(r.parcel_id);if(!x||x.deed<=r.last_deed_date)return r;r.last_deed_date=x.deed;r.last_deed_price=x.price>1?x.price:'';r.price_note=x.price>1&&x.price<=1000?'nominal price, not a market sale':'';if('price_per_acre' in r)r.price_per_acre=x.price>1000&&r.acres?Math.round(x.price/r.acres):'';return r;};}
export async function industrial(designated,newer=r=>r){
 const index=await load('nj-industrial/index.json'),year=Number(index.savedAt.slice(0,4)),rows=[];
 for(const [county,c] of Object.entries(index.counties))for(const raw of (await load('nj-industrial/'+c.file)).rows){
  const p=Object.fromEntries(index.fields.map((f,i)=>[f,raw[i]])),mapped=mapAcres(p.rings,index.scale),stated=Number(p.CALC_ACRE)||0,trust=stated>0&&stated/mapped<1.5&&stated/mapped>.67,acres=Math.round((trust?stated:mapped)*100)/100,price=Number(p.SALE_PRICE)||0,land=Number(p.LAND_VAL)||0,bld=Number(p.IMPRVT_VAL)||0,oz=designated.get(p.PAMS_PIN);
  rows.push({parcel_id:p.PAMS_PIN,address:title(p.PROP_LOC),town:title(p.MUN_NAME),county,acres,acres_basis:trust?'state file':'measured from map',land_value:land||'',building_value:bld||'',total_assessed_value:Number(p.NET_VALUE)||'',building_share_of_value_pct:land+bld?Math.round(100*bld/(land+bld)):'',last_deed_date:deedDate(p.DEED_DATE,year),last_deed_price:price>1?price:'',price_note:price>1&&price<=1000?'nominal price, not a market sale':'',price_per_acre:price>1000&&acres?Math.round(price/acres):'',building_description:text(p.BLDG_DESC),year_built:Number(p.YR_CONSTR)||'',wetland_or_water_pct:p.WETLAND_PCT??'',landfill:text(p.LANDFILL_NAME),oz2_tract:oz?oz.oz2_tracts:'',lat:'',lon:''});
  const o=rows.at(-1),[x0,y0]=(ring=>{let x=0,y=0,a=1/0,b=1/0,c=-1/0,d=-1/0;for(let k=0;k<ring.length;k+=2){x+=ring[k];y+=ring[k+1];a=Math.min(a,x);c=Math.max(c,x);b=Math.min(b,y);d=Math.max(d,y);}return [(a+c)/2,(b+d)/2];})(p.rings[0][0]);o.lat=(y0/index.scale).toFixed(5);o.lon=(x0/index.scale).toFixed(5);}
 rows.forEach(newer);rows.sort((a,b)=>b.acres-a.acres||a.parcel_id.localeCompare(b.parcel_id));return {rows,index};
}
export async function build(){
 const research=await load('nj-parcel-research.json'),coverage=await load('nj-tract-coverage.json'),oz=await load('oz2-designations.json'),facts=await load('nj-county-tax-list-facts.json'),old=await load('recovered-reference.json');
 const year=Number(research.checkedAt.slice(0,4)),tractInfo=new Map(coverage.tracts.map(t=>[t.tract,t])),rows=[];
 for(const f of (await readdir(data+'nj-research')).sort()){for(const r of JSON.parse(await readFile(data+'nj-research/'+f,'utf8')).records){
  const x=r.facts,tax=facts.records[r.parcelId]||{},t=(r.tractReferences||[]).map(k=>tractInfo.get(k)).filter(Boolean),land=Number(x.LAND_VAL)||0,bld=Number(x.IMPRVT_VAL)||0,price=Number(x.SALE_PRICE)||0;
  rows.push({parcel_id:r.parcelId,address:title(x.PROP_LOC),town:title(x.MUN_NAME),county:title(x.COUNTY),state:'NJ',recorded_use:CLASS[x.PROP_CLASS]||x.PROP_CLASS,acres:Math.round(x.CALC_ACRE*100)/100,acres_basis:x.ACREAGE_BASIS==='published'?'state file':'measured from map',land_value:land||'',building_value:bld||'',total_assessed_value:Number(x.NET_VALUE)||'',land_value_per_acre:land&&x.CALC_ACRE?Math.round(land/x.CALC_ACRE):'',building_share_of_value_pct:land+bld?Math.round(100*bld/(land+bld)):'',last_deed_date:deedDate(x.DEED_DATE,year),last_deed_price:price>1?price:'',price_note:price>1&&price<=1000?'nominal price, not a market sale':'',building_description:text(x.BLDG_DESC),year_built:Number(x.YR_CONSTR)||'',zoning_code:text(tax.zone).replace(/^(?:n\/a|0)$/i,''),oz2_tracts:(r.tractReferences||[]).join('; '),oz2_vs_2018:[...new Set(t.map(z=>z.cohort2018))].join('; '),oz2_rural:t.length?(t.some(z=>z.rural==='Yes')?'yes':'no'):'',environmental_site_on_parcel:siteName(r)});
 }}
 const book=await load('nj-industrial-sales.json'),sales=book.rows.map(x=>Object.fromEntries(book.fields.map((f,i)=>[f,x[i]]))),newer=latestDeeds(sales);rows.forEach(newer);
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
 /* Every industrial parcel in the state, kept current by the scheduled job. */
 const {rows:all,index}=await industrial(new Map(rows.map(r=>[r.parcel_id,r])),newer),status=await load('nj-industrial/status.json'),updates=(await load('nj-industrial/changes.json')).updates,day=v=>new Date(v).toISOString().slice(0,10),stateDate=day(index.stateDataEdited);
 const limited=r=>!!r.landfill||Number(r.wetland_or_water_pct)>=50,clean=all.filter(r=>!limited(r)),lastDeed=sales[0].deed,since=(Number(lastDeed.slice(0,4))-1)+lastDeed.slice(4),old20=(Number(stateDate.slice(0,4))-20)+stateDate.slice(4);
 const I=[['Address',r=>r.address],['Town',r=>r.town],['Acres',r=>num(r.acres)],['Assessed total',r=>usd(r.total_assessed_value)],['Building share',r=>r.building_share_of_value_pct===''?'':r.building_share_of_value_pct+'%'],['Last deed',r=>r.last_deed_date],['Deed price',r=>r.price_note?'nominal':usd(r.last_deed_price)],['Wet %',r=>r.wetland_or_water_pct],['OZ 2.0',r=>r.oz2_tract?'yes':''],['Parcel ID',r=>r.parcel_id]],IC=[...I.slice(0,2),['County',r=>r.county],...I.slice(2)];
 const note=`State records last updated ${stateDate}. Sales run through ${lastDeed}, from the state Treasury file of ${book.files[0].published}. Availability and ownership are unknown. "OZ 2.0" is filled only for parcels of 2+ acres; a blank is not proof a parcel is outside a tract.`;
 add('ai/nj-industrial.csv',csv(Object.keys(all[0]),all),`Every industrial parcel in New Jersey (${all.length.toLocaleString('en-US')}), any size, in or out of Opportunity Zones, with map coordinates. Large file: use code.`);
 for(const county of Object.keys(index.counties)){const l=all.filter(r=>r.county===county),big=l.filter(r=>r.acres>=2).sort((a,b)=>limited(a)-limited(b)||b.acres-a.acres),shown=big.slice(0,250);
  add(`ai/industrial/${slug(county)}.csv`,csv(Object.keys(all[0]),l),`${county} County, all ${l.length}.`);
  add(`ai/industrial/${slug(county)}.md`,`# ${county} County, New Jersey: industrial parcels\n\n${l.length} industrial parcels, ${big.length} of 2+ acres. Showing the largest ${shown.length}; mostly landfill or wetland sites come last. All of them are in ${slug(county)}.csv.\n\n${note}\n\n`+table(I,shown),`${county} County, largest ${shown.length}.`);}
 /* Sales: one line per parcel record. A repeated date and price is one deal over several parcels. */
 const lotOf=new Map(all.map(r=>[r.parcel_id,r])),townOf=new Map(all.map(r=>[r.parcel_id.slice(0,4),[r.town,r.county]])),repeat=new Map();for(const x of sales){const k=x.district+x.deed+x.price;repeat.set(k,(repeat.get(k)||0)+1);}
 const deals=sales.filter(x=>x.price>1000).map(x=>{const p=lotOf.get(x.parcel),[town,county]=townOf.get(x.district)||['',''],several=x.moreLots||repeat.get(x.district+x.deed+x.price)>1;return {deed_date:x.deed,recorded_date:x.recorded,address:title(x.address),town,county,price:x.price,building_sf:x.sf>1?x.sf:'',price_per_building_sf:!several&&x.sf>=1000?Math.round(x.price/x.sf):'',acres:p?.acres??'',price_per_acre:!several&&p?.acres?Math.round(x.price/p.acres):'',several_parcels:several?'yes':'',state_arms_length:x.usable?'yes':'no',state_exclusion_code:x.usable?'':x.code,oz2_tract:p?.oz2_tract||'',parcel_id:x.parcel};});
 const recent=deals.filter(x=>x.deed_date>=since&&x.price>=100000),good=deals.filter(x=>x.state_arms_length==='yes'&&!x.several_parcels&&x.price>=100000),mid=l=>{const v=l.slice().sort((a,b)=>a-b),h=v.length>>1;return v.length?(v.length%2?v[h]:Math.round((v[h-1]+v[h])/2)):'';},few=(l,k)=>{const v=l.map(x=>x[k]).filter(Boolean);return v.length>=5?usd(mid(v))+' ('+v.length+')':v.length?'too few ('+v.length+')':'';};
 const SC=[['Deed date',x=>x.deed_date],['Address',x=>x.address],['Town',x=>x.town],['County',x=>x.county],['Price',x=>usd(x.price)],['Acres',x=>num(x.acres)],['Bldg SF',x=>num(x.building_sf)],['$/SF',x=>usd(x.price_per_building_sf)],['Several parcels',x=>x.several_parcels],["Arm's-length",x=>x.state_arms_length],['Parcel ID',x=>x.parcel_id]],oneEach=l=>{const seen=new Set();return l.filter(x=>{const k=x.town+x.deed_date+x.price;return !seen.has(k)&&seen.add(k);});};
 const saleNote=`Source: New Jersey Treasury SR1A sales files, newest published ${book.files[0].published}. Industrial class only. "Arm's-length: yes" means the state used the sale in its ratio study. "no" means the state set it aside. Large portfolio, sale-leaseback and leased-building deals are often set aside, so "no" can still be a real sale: check it before using it as a comp. Buyers and sellers are not in the state file. Per-SF and per-acre figures are left blank when one price covers several parcels.`;
 add('ai/nj-sales.csv',csv(Object.keys(deals[0]),deals),`All ${deals.length.toLocaleString('en-US')} recorded industrial sales since ${deals.reduce((m,x)=>x.recorded_date&&x.recorded_date<m?x.recorded_date:m,'9')}. Use with code for comps.`);
 add('ai/nj-sales.md',`# New Jersey industrial sales\n\n${saleNote}\n\n## Newest 60 deals of $1 million or more\n\n`+table(SC,oneEach(recent.filter(x=>x.price>=1e6)).slice(0,60))+`\n## Largest 40 deals since ${since}\n\n`+table(SC,oneEach(recent.slice().sort((a,b)=>b.price-a.price)).slice(0,40))+`\n## Medians by county, arm's-length single-parcel sales only\n\nSales recorded in the last two and a half years. Shown only with five or more sales. The number in brackets is how many sales that figure rests on.\n\n`+table([['County',x=>x[0]],['Sales',x=>x[1].length],['Median price',x=>few(x[1],'price')],['Median $/building SF',x=>few(x[1],'price_per_building_sf')],['Median $/acre',x=>few(x[1],'price_per_acre')]],[...group(good,x=>x.county).entries()].sort((a,b)=>b[1].length-a[1].length)),'Newest and largest industrial sales, with price per square foot and county medians. Read for comps and pricing.');
 const C2=[['Address',r=>title(r.PROP_LOC)],['Town',r=>title(r.MUN_NAME)],['County',r=>title(r.COUNTY)],['Acres',r=>num(r.CALC_ACRE)],['Deed',r=>deedDate(r.DEED_DATE,2099)],['Price',r=>r.SALE_PRICE>1000?usd(r.SALE_PRICE):''],['Parcel ID',r=>r.PAMS_PIN]];
 add('ai/changes.md',`# What changed\n\nThe state source was last checked ${status.lastChecked}. It was last updated by New Jersey ${stateDate}.\n\n## Newest 25 industrial sales\n\nFrom the Treasury file published ${book.files[0].published}.\n\n`+table(SC,oneEach(recent).slice(0,25))+'\n'+(updates.length?updates.map(u=>`## State update of ${day(u.stateDataEdited)}\n\nParcels of ${u.minimumAcres}+ acres: ${u.counts.added} newly industrial, ${u.counts.removed} no longer industrial, ${u.counts.newDeeds} with a new deed. Up to 150 of each are listed.\n\n`+[['New deeds',u.newDeeds],['Newly industrial',u.added],['No longer industrial',u.removed]].filter(x=>x[1].length).map(([h,l])=>`### ${h}\n\n`+table(C2,l)).join('\n')).join('\n'):'## Parcel file\n\nNo state update since this log began on 2026-12-31. When New Jersey publishes one, parcels that became or stopped being industrial are listed here automatically.\n'),'New deeds and new industrial parcels since the last state update, plus the newest sales. Read for "what is new".');
 const pick=(h,l,n=12)=>`## ${h} (${l.length})\n\n`+table(IC,l.slice(0,n))+'\n',big=clean.filter(r=>r.acres>=4),zone=big.filter(r=>r.oz2_tract),byCounty2=[...group(big,r=>r.county).entries()].sort((a,b)=>b[1].length-a[1].length);
 add('ai/briefing.md',`# New Jersey industrial land: briefing\n\n**State source last checked ${status.lastChecked}. ${note}**\n\n- ${all.length.toLocaleString('en-US')} industrial parcels statewide. ${big.length.toLocaleString('en-US')} are 4+ acres and not mostly landfill or wetland.\n- ${zone.length} of those are in a designated Opportunity Zone 2.0 tract. Designations take effect ${oz.effective}.\n- ${all.filter(limited).length} parcels are mostly landfill or wetland and are left out below.\n- Most 4+ acre sites: ${byCounty2.slice(0,5).map(([c,l])=>`${c} (${l.length})`).join(', ')}.\n\n`
  +pick('Largest in an Opportunity Zone, 4+ acres',zone)+pick('In an Opportunity Zone, no recorded deed in 20 years',zone.filter(r=>r.last_deed_date&&r.last_deed_date<old20))+pick('In an Opportunity Zone, buildings 25% or less of value',zone.filter(r=>r.building_share_of_value_pct!==''&&r.building_share_of_value_pct<=25))+pick('Largest statewide, 4+ acres',big)+`## Newest industrial sales of $5 million or more\n\n${saleNote}\n\n`+table(SC,oneEach(recent.filter(x=>x.price>=5e6)).slice(0,15))+'\n'
  +`## 4+ acre sites by county\n\n`+table([['County',x=>x[0]],['Sites',x=>x[1].length],['Acres',x=>num(sum(x[1]))],['In OZ 2.0',x=>x[1].filter(r=>r.oz2_tract).length],['No deed in 20 years',x=>x[1].filter(r=>r.last_deed_date&&r.last_deed_date<old20).length]],byCounty2),'One-page picture of the state: totals, best lists and counties. Start here.');
 add('ai/status.json',JSON.stringify({stateSourceLastChecked:status.lastChecked,stateDataLastUpdated:stateDate,newestSale:lastDeed,salesFilePublished:book.files[0].published,lastCheckResult:status.result,checks:'every weekday, automatically'},null,1)+'\n','When the data was last checked and updated.');
 const stats={format:'RadarAIFeed',version:1,parcelDataAssembled:checked,designationRelease:oz.source.releaseDate,statewideIndustrial:{parcels:all.length,fourPlusAcresUsable:big.length,stateDataLastUpdated:stateDate,lastChecked:status.lastChecked,newestDeed:lastDeed},newJersey:{parcels:rows.length,acres:sum(rows),towns:towns.length,counties:counties.length,industrial:ind.length,vacant:count(rows,'Vacant land'),commercial:count(rows,'Commercial'),designatedTracts:T.length,withDeedDate:rows.filter(r=>r.last_deed_date).length,withZoningCode:rows.filter(r=>r.zoning_code).length},florida:{parcels:uniq.filter(r=>r.state==='FL').length,fileDate:old.fileGeneratedAt},pennsylvania:{parcels:uniq.filter(r=>r.state==='PA').length,fileDate:old.fileGeneratedAt},notConnected:['sale listings','lease listings','zoning approvals','utility capacity','verified deed ownership']};
 add('ai/summary.json',JSON.stringify(stats,null,1)+'\n','Counts and dates.');
 const size=b=>Math.max(1,Math.round(Buffer.byteLength(b)/1024))+' KB',line=([p,f])=>`- [${p}](${SITE+p}): ${f.what} (${size(f.body)})`,n=stats.newJersey,main=[...files].filter(([p])=>!/^ai\/(?:nj|industrial)\//.test(p)),byIndustrial=[...files].filter(([p])=>p.startsWith('ai/industrial/')&&p.endsWith('.md')),order=['ai/briefing.md','ai/changes.md','ai/nj-sales.md','ai/nj-lists.md','ai/nj-towns.md'],byCounty=[...files].filter(([p])=>p.startsWith('ai/nj/'));
 const guide=`# Capital Radar: data for AI assistants

> Every industrial parcel in New Jersey, the commercial, vacant and industrial parcels of 2+ acres in its 130 designated Opportunity Zone 2.0 tracts, and older Florida and Lehigh Valley lists. Checked every weekday. The Radar website draws its map with JavaScript, so read these files instead of the page.

State source last checked: ${status.lastChecked}. State data last updated: ${stateDate}. Newest sale: ${lastDeed}.
${all.length.toLocaleString('en-US')} industrial parcels statewide. ${num(n.parcels)} parcels in Opportunity Zone tracts (${n.industrial} industrial, ${n.vacant} vacant, ${n.commercial} commercial), assembled ${checked}.

## How to use this
1. Always read briefing.md first. For "what is new", read changes.md too.
2. One place: read its county file. Industrial anywhere: "Industrial by county". Vacant or commercial in an Opportunity Zone: "Opportunity Zone parcels by county".
3. Sales, comps and pricing: read nj-sales.md, or nj-sales.csv with code.
4. Filtering, ranking or charts: load a CSV with code. Each industrial county file has a .csv with the same name.
5. Give the address, town, acres and parcel ID every time, and say how old the data is.
6. For news, listings, tenants or market rents, search the web and cite it. Those are not in these files.

## Files
${main.sort((a,b)=>(order.indexOf(a[0])+1||99)-(order.indexOf(b[0])+1||99)).map(line).join('\n')}

## Industrial by county, whole state
${byIndustrial.map(line).join('\n')}

## Opportunity Zone parcels by county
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
- acres_basis "measured from map" means the state's published acreage did not match the parcel outline, so the outline was used.
- wetland_or_water_pct comes from the state's 2015 land-use map and covers industrial parcels of 10+ acres. At 50 or more, say so before calling a site usable.
- A blank means unknown. It never means zero or no.
- Industrial coverage is statewide. Vacant and commercial coverage is limited to 2+ acres inside designated tracts.
- Newest sale is ${lastDeed}. Counties take weeks to record a deed and the state republishes about monthly, so the latest weeks are always incomplete.
- Phone numbers, emails and rankings are deliberately not published here.

## Sources
- New Jersey parcels: NJGIN / NJOGIS MOD-IV composite, https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0
- Industrial sales: New Jersey Division of Taxation SR1A files, ${book.page}
- Wetlands and landfills: New Jersey Department of Environmental Protection
- Designations: ${oz.source.name}, ${oz.source.pressURL}
- Environmental site names: New Jersey Department of Environmental Protection
- Zoning codes: ${facts.source.name}, ${facts.source.url}
`;
 files.set('llms.txt',{body:guide,what:'Guide'});return {files,rows,stats};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {files,stats}=await build();await rm(out,{recursive:true,force:true});await mkdir(out+'nj',{recursive:true});await mkdir(out+'industrial',{recursive:true});for(const [p,f] of files)await writeFile(root+p,f.body);
 console.log('AI feed:',files.size,'files,',stats.newJersey.parcels,'New Jersey parcels');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const need=createRequire(import.meta.url),C=need('../assets/radar-criteria.js'),R=need('../assets/radar-readiness-core.js');
const search={radius:5,acreage:{op:'>=',value:4},type:'industrial'};
const names=(text,extra={})=>Object.fromEntries(C.table({text,search,rows:[],now:Date.UTC(2026,11,24),...extra}).map(r=>[r.condition,r.status]));
const parcel=(o={})=>({id:'1',key:'NJ:1',state:'NJ',acres:20,type:'Industrial',use:'4B',...o});

test('Perth Amboy: every requested condition gets a status',()=>{
 const t=names('industrial in Perth Amboy, NJ, at least 4 acres, not traded in the last 3 years, with current sale availability and verified seller contacts');
 assert.equal(t['Within 5 miles'],'Applied');assert.equal(t['Size at least 4 acres'],'Applied');assert.equal(t['Industrial property'],'Applied');
 assert.equal(t['For sale'],'Unverified');assert.equal(t['No trade in 3 years'],'Unverified');assert.equal(t['Verified seller contacts'],'Unsupported');});
test('no-trade counts recent sales and missing dates separately',()=>{
 const row=C.table({text:'no trades in 3 years',search,rows:[{recordedSaleDate:'2025-01-01'},{recordedSaleDate:'2001-01-01'},{}],now:Date.UTC(2026,11,24)}).find(r=>/trade/i.test(r.condition));
 assert.match(row.note,/1 of 3 show a recorded sale since 2023-12-24, and 1 have no usable sale date/);});
test('Allentown: no land-use class, lease availability, utilities, public ownership and contacts each answered',()=>{
 const t=names('industrial near Allentown PA with lease availability, utilities, publicly owned, with owner contacts',{classUnavailable:true,sourceName:'County layer'});
 assert.equal(t['Industrial property'],'Unsupported');assert.equal(t['Available for lease'],'Unverified');assert.equal(t['Lease ending or renewing'],undefined);
 assert.equal(t['For sale'],undefined);assert.equal(t.Utilities,'Unsupported');assert.equal(t['Publicly owned'],'Unverified');assert.equal(t['Verified seller contacts'],'Unsupported');});
test('lease expiry is separate from lease availability',()=>{const t=names('industrial leases expiring next year');assert.equal(t['Lease ending or renewing'],'Unsupported');assert.equal(t['Available for lease'],undefined);});
test('named utilities are answered one by one',()=>{const t=names('industrial with water, sewer and natural gas');for(const k of ['Water service','Sewer service','Gas service'])assert.equal(t[k],'Unsupported');});
test('vacant industrial land is explained, strict request is recognised',()=>{
 const row=C.table({text:'industrial',search,rows:[{type:'Vacant'},{type:'Industrial'}]}).find(r=>r.condition==='Industrial property');assert.match(row.note,/1 parcel the assessor lists as vacant industrial land/);
 assert.equal(C.read('strictly industrial 5 acres').strictIndustrial,true);assert.equal(C.read('industrial 5 acres').strictIndustrial,false);});
test('designated share is of the searched parcels and keeps overlaps apart',()=>{
 const row=C.table({text:'designated OZ tracts only',search,rows:[],ozCounts:{checked:851,designated:135,partial:1,eligible:117}}).find(r=>/Designated/.test(r.condition));
 assert.equal(row.status,'Applied');assert.match(row.note,/135 of 851 searched parcels \(16%\)/);assert.match(row.note,/1 partly overlap/);assert.doesNotMatch(row.note,/chance|probab|likel/i);});
test('unknown never earns full points and draft weights are not approved',()=>{
 assert.equal(R.POLICY.approved,false);const w=R.POLICY.weights;assert.equal(Object.values(w).reduce((a,b)=>a+b,0),100);
 const a=R.assess(parcel(),{contact:'none',offer:null,designations:null,screenings:[]});assert.ok(a.score<50);assert.equal(a.credible,false);assert.ok(a.blockers.some(b=>/sale or lease/i.test(b)));assert.ok(a.completeness<100);});
test('an owner-side contact outranks a bigger site with a tenant contact',()=>{
 const ctx=contact=>({contact,offer:null,designations:null,screenings:[]});
 const one={record:parcel({key:'a',acres:5}),result:R.assess(parcel({acres:5}),ctx('owner-side'))},two={record:parcel({key:'b',acres:90}),result:R.assess(parcel({acres:90}),ctx('site-business'))};
 assert.equal(two.result.credible,false);assert.deepEqual(R.rank([two,one]).map(x=>x.record.key),['a','b']);});
test('tenant, carrier and operator roles are never owner-side',()=>{for(const r of ['Registered USDOT carrier at this address (occupant, not owner)','Tenant','On-site operator','USDOT carrier registered at the tax-bill mailing address (lead, not owner)','Reported terminal operator / tax-bill mailing cluster (verify deed owner)','Business at site address (registry match — verify deed owner)'])assert.equal(R.contactRole(r),'site-business',r);
 for(const r of ['Operating facility at site address (verify deed owner)','Operating hotel at site address (verify deed owner)','Licensed manufacturer at site address (verify deed owner)'])assert.equal(R.contactRole(r),'site-business',r);
 for(const r of ['NJDEP permit billing & corporate mailing match (verify deed owner)','Reported landlord (trade press) — not a deed search'])assert.equal(R.contactRole(r),'owner-side',r);
 assert.equal(R.contactRole('Corporate tax-bill mailing address match (verify deed owner)'),'owner-side');});

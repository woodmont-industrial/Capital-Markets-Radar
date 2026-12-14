// Deal pipeline bridge: CSV handling, matching a result to a deal already in the pipeline, and the export layout.
import {test} from 'node:test';import assert from 'node:assert/strict';
import P from '../assets/radar-pipeline.js';

const record=(over={})=>({key:'njgin:NJ:Middlesex:1',id:'1',parcelNumber:'1201_55_1',state:'NJ',jurisdiction:'Middlesex',address:'400 Roosevelt Ave, Carteret Boro, NJ',acres:12.345,type:'Industrial',yearBuilt:1974,lat:40.58,lon:-74.22,buildingArea:null,original:{PAMS_PIN:'1201_55_1',MUN_NAME:'CARTERET BORO'},source:{url:'https://example.gov/parcels'},ozObservation:{status:'Designated',tracts:[{geoid:'34023003800'}]},...over});

test('CSV parsing keeps quoted commas, quotes and line breaks, and drops blank lines',()=>{
  const p=P.parseCsv('﻿Deal Name,Address,Notes\r\n"Port, North","400 Roosevelt Avenue","He said ""go""\nthen left"\r\n\r\nSecond,1 Main St,\n');
  assert.deepEqual(p.header,['Deal Name','Address','Notes']);assert.equal(p.rows.length,2);
  assert.equal(p.rows[0]['Deal Name'],'Port, North');assert.equal(p.rows[0].Notes,'He said "go"\nthen left');assert.equal(p.rows[1].Address,'1 Main St');
});
test('CSV writing quotes what needs quoting and never lets a cell run as a spreadsheet formula',()=>{
  const csv=P.toCsv(['A','B'],[{A:'=HYPERLINK("x")',B:'a,b'},{A:'-74.22',B:'@cmd'}]);
  assert.match(csv,/"'=HYPERLINK\(""x""\)","a,b"/);assert.match(csv,/\r\n-74\.22,'@cmd\r\n/);
});
test('street names match across the usual spellings',()=>{
  assert.equal(P.streetKey('400 Roosevelt Avenue, Carteret'),P.streetKey('400 ROOSEVELT AVE'));
  assert.equal(P.streetKey('1000 West Middlesex Ave. Suite 200'),P.streetKey('1000 W Middlesex Avenue'));
  assert.equal(P.streetKey('Cutters Dock Rd'),'','a street with no number is too loose to match on');
});
test('a result is recognised as already in the pipeline by address or by parcel number, not by street alone in another town',()=>{
  const d=P.digestPipeline(P.parseCsv('Deal Name,Property Address,City,State,APN\nCarteret port,400 Roosevelt Avenue,Carteret,NJ,\nOther,9 Elm St,Edison,NJ,1205-10-2\nSame street,400 Roosevelt Ave,Linden,NJ,\n'));
  assert.equal(d.deals.length,3);
  assert.equal(P.inPipeline(record(),d.deals),true);
  assert.equal(P.inPipeline(record({address:'77 Nowhere Rd, Edison Twp, NJ',parcelNumber:'1205_10_2',original:{PAMS_PIN:'1205_10_2'}}),d.deals),true);
  assert.equal(P.inPipeline(record({address:'400 Roosevelt Ave, Sayreville Boro, NJ',parcelNumber:'x',original:{}}),d.deals.slice(0,1)),false);
  assert.equal(P.inPipeline(record({address:'401 Roosevelt Ave, Carteret Boro, NJ',parcelNumber:'x',original:{}}),d.deals),false);
});
test('the export uses the loaded pipeline columns in their order, fills what it knows and leaves the rest blank',()=>{
  const header=['Deal Name','Deal Stage','Property Address','City','State','Land Area (Acres)','APN','Broker','Notes'];
  const out=P.buildExport([record()],{header});
  assert.deepEqual(out.columns,header);assert.deepEqual(out.unmapped,['Deal Stage','Broker']);
  const row=out.rows[0];assert.equal(row['Deal Name'],'400 Roosevelt Ave');assert.equal(row['Property Address'],'400 Roosevelt Ave');assert.equal(row.City,'Carteret Boro');
  assert.equal(row['Land Area (Acres)'],12.35);assert.equal(row.APN,'1201_55_1');assert.equal(row['Deal Stage'],'');
  assert.equal(out.csv.split('\r\n')[0],header.join(','));
});
test('deals already in the pipeline are left out by default and marked when kept',()=>{
  const deals=P.digestPipeline(P.parseCsv('Address,City,State\n400 Roosevelt Avenue,Carteret,NJ\n')).deals,other=record({address:'12 Port Rd, Carteret Boro, NJ',parcelNumber:'p2',original:{PAMS_PIN:'p2'}});
  const skipped=P.buildExport([record(),other],{deals});assert.equal(skipped.rows.length,1);assert.equal(skipped.skipped,1);
  const kept=P.buildExport([record(),other],{deals,skipExisting:false});assert.deepEqual(kept.rows.map(r=>r['Already In Pipeline']),['Yes','No']);
});
test('a contact lead is exported with its role and is never called the owner; without one the columns stay empty',()=>{
  const lead={company:'Acme Logistics',evidenceRole:'Tenant at the site',phones:['732-555-0100'],emails:['ops@example.com'],evidenceBasis:'Carrier registration at this address'};
  const row=P.buildExport([record()],{leadFor:()=>lead}).rows[0];
  assert.equal(row['Lead Company'],'Acme Logistics');assert.match(row['Lead Role'],/Tenant at the site \(not a verified deed owner\)/);assert.equal(row['Lead Phone'],'732-555-0100');
  const none=P.buildExport([record()]).rows[0];assert.equal(none['Lead Company'],'');assert.equal(none['Lead Role'],'');
});
test('listings with coordinates are mapped, the rest are counted, and specs join the export notes by address',()=>{
  const l=P.digestListings(P.parseCsv('Property Name,Address,Latitude,Longitude,Clear Height,RBA\nPort A,400 Roosevelt Avenue,40.58,-74.22,36 ft,"250,000"\nNo coords,1 Main St,,,24 ft,"50,000"\n'));
  assert.equal(l.points.length,1);assert.equal(l.unmapped,1);assert.equal(l.total,2);
  const hit=l.byStreet.get(P.streetKey('400 Roosevelt Ave'));assert.equal(hit['Clear Height'],'36 ft');
  assert.deepEqual(P.listingFacts(hit).map(([k])=>k),['Property Name','Address','Clear Height','RBA']);
  assert.match(P.buildExport([record()],{listingFor:()=>hit}).rows[0].Notes,/Listing data: .*Clear Height 36 ft/);
});

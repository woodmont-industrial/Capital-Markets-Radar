import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build,deedDate,businessName} from '../scripts/build-ai-feed.mjs';
const root=new URL('../',import.meta.url),{files,rows,stats}=await build();
test('committed files match the data',async()=>{for(const [p,f] of files)assert.equal(await readFile(new URL(p,root),'utf8'),f.body,p+' is stale: run node scripts/build-ai-feed.mjs');});
test('no phone, email, officer, mailing address or ranking is published',()=>{for(const [p,f] of files){assert.doesNotMatch(f.body,/[A-Z0-9._%+-]+@[A-Z0-9-]+\.[A-Z]{2,}/i,p);assert.doesNotMatch(f.body,/\(\d{3}\) ?\d{3}-\d{4}|\b\d{3}[-.]\d{3}[-.]\d{4}\b/,p);}
 assert.doesNotMatch(files.get('ai/nj-parcels.csv').body.split('\n')[0],/phone|email|officer|mailing|owner|score|rank|contact/i);});
test('every parcel appears once, inside a county file and a designated tract',()=>{assert.equal(new Set(rows.map(r=>r.parcel_id)).size,rows.length);const county=[...files].filter(([p])=>p.startsWith('ai/nj/')).map(([,f])=>f.body).join('');for(const r of rows){assert.ok(county.includes('| '+r.parcel_id+' |'),r.parcel_id);assert.ok(r.oz2_tracts);}assert.equal(stats.newJersey.parcels,rows.length);});
test('every link in the guide has a file, and each table is small enough to read in one go',()=>{const guide=files.get('llms.txt').body;for(const [,p] of guide.matchAll(/\]\(https:\/\/[^)]*?\/(ai\/[^)]+)\)/g))assert.ok(files.has(p),p);for(const [p,f] of files)if(p.endsWith('.md'))assert.ok(f.body.length<60000,p);});
test('the guide says availability is unknown',()=>{assert.match(files.get('llms.txt').body,/known to be for sale or lease/);});
test('deed dates and names',()=>{assert.equal(deedDate('051230',2026),'2005-12-30');assert.equal(deedDate('980916',2026),'1998-09-16');assert.equal(deedDate('991399',2026),'');assert.equal(businessName('SMITH JOHN'),'');assert.equal(businessName('MORTELL CO'),'MORTELL CO');});

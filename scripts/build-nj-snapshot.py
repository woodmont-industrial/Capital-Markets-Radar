#!/usr/bin/env python3
"""Save a copy of New Jersey's industrial (class 4B) parcels so a search never depends on a slow state server.

Same fields, geometry and precision the live search requests. The browser compares the state's own
"data last edited" stamp with the one saved here and says so when the state has published newer data.
A scheduled job runs this with --if-newer: it records that it looked, and rebuilds only when the state has newer data.
Each rebuild also records what changed, for the files AI assistants read.
"""
import datetime as dt, json, pathlib, sys, time, urllib.parse, urllib.request
from shapely.geometry import shape
from shapely.ops import unary_union
from shapely.strtree import STRtree
from concurrent.futures import ThreadPoolExecutor
from shapely import make_valid

ROOT=pathlib.Path(__file__).resolve().parents[1]; OUT=ROOT/'assets/data/nj-industrial'
URL='https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/ArcGIS/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0'
LANDFILL='https://mapsdep.nj.gov/arcgis/rest/services/Features/Utilities/MapServer/29'
WETLAND='https://mapsdep.nj.gov/arcgis/rest/services/Features/Land_lu/MapServer/13'  # state land use, 2015
WETLAND_MIN_ACRES=10
FIELDS='OBJECTID,PAMS_PIN,PROP_LOC,MUN_NAME,PROP_CLASS,CALC_ACRE,PCLLASTUPD,YR_CONSTR,BLDG_DESC,COUNTY,DWELL,LAND_VAL,IMPRVT_VAL,DEED_BOOK,DEED_PAGE,SALE_PRICE,DEED_DATE,NET_VALUE,PCLBLOCK,PCLLOT,PCL_MUN,PCLQCODE'.split(',')
WHERE="PROP_CLASS = '4B'"; SCALE=100000

def get(url,**params):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url+'?'+urllib.parse.urlencode(params),timeout=120) as r: data=json.load(r)
            if data.get('error'): raise RuntimeError(data['error'])
            return data
        except Exception as error:
            if attempt==4: raise
            time.sleep(3*2**attempt)

def pages(url,size,order,**params):
    offset=0
    while True:
        got=get(url+'/query',f='geojson',outSR='4326',resultOffset=offset,resultRecordCount=size,orderByFields=order,**params)['features']
        yield from got; offset+=len(got)
        if len(got)<size: return

def ring(points):
    """Whole-number steps between corners. Exact at the five decimals the live search uses."""
    out=[];px=py=0
    for lon,lat in points:
        x,y=round(lon*SCALE),round(lat*SCALE); out+=[x-px,y-py]; px,py=x,y
    return out

def wet_share(s):
    """Percent of a parcel the state maps as wetland or water. None when the state map could not be read."""
    try:
        got=list(pages(WETLAND,1000,'OBJECTID ASC',where="TYPE15 IN ('WETLANDS','WATER')",geometry=','.join(map(str,s.bounds)),geometryType='esriGeometryEnvelope',inSR='4326',spatialRel='esriSpatialRelIntersects',outFields='OBJECTID',geometryPrecision='6'))
        cover=unary_union([make_valid(shape(f['geometry'])) for f in got if f.get('geometry')]) if got else None
        return round(100*cover.intersection(s).area/s.area) if cover else 0
    except Exception: return None

def load_saved():
    """The copy already in the repository, by parcel ID."""
    if not (OUT/'index.json').exists(): return None,{}
    index=json.loads((OUT/'index.json').read_text()); rows={}
    for c in index['counties'].values():
        for r in json.loads((OUT/c['file']).read_text())['rows']: rows[r[index['fields'].index('PAMS_PIN')]]=dict(zip(index['fields'],r))
    return index,rows

def compare(old,new,minimum=2):
    """Facts a person would act on: parcels that became or stopped being industrial, and newly recorded deeds."""
    big=lambda p:(p.get('CALC_ACRE') or 0)>=minimum
    brief=lambda p:{k:p.get(k) for k in ('PAMS_PIN','PROP_LOC','MUN_NAME','COUNTY','CALC_ACRE','DEED_DATE','SALE_PRICE')}
    size=lambda items:sorted(items,key=lambda p:(-(p['CALC_ACRE'] or 0),p['PAMS_PIN']))
    added=[brief(p) for k,p in new.items() if k not in old and big(p)]; gone=[brief(p) for k,p in old.items() if k not in new and big(p)]
    deeds=[{**brief(p),'previousDeedDate':old[k].get('DEED_DATE')} for k,p in new.items() if k in old and big(p) and p.get('DEED_DATE') and p['DEED_DATE']!=old[k].get('DEED_DATE')]
    return {'minimumAcres':minimum,'counts':{'added':len(added),'removed':len(gone),'newDeeds':len(deeds)},'added':size(added)[:150],'removed':size(gone)[:150],'newDeeds':size(deeds)[:150]}

def main():
    today=dt.date.today().isoformat(); before,old=load_saved()
    edited=get(URL,f='json')['editingInfo']['dataLastEditDate']
    if before and '--if-newer' in sys.argv and edited<=before['stateDataEdited']:
        (OUT/'status.json').write_text(json.dumps({'lastChecked':today,'stateDataEdited':edited,'result':'nothing newer'},indent=1)+'\n')
        print('The state has published nothing newer.'); return
    total=get(URL+'/query',f='json',where=WHERE,returnCountOnly='true')['count']
    features=list(pages(URL,1000,'OBJECTID ASC',where=WHERE,outFields=','.join(FIELDS),geometryPrecision='5',maxAllowableOffset='0.00002'))
    if len(features)!=total or len({f['properties']['OBJECTID'] for f in features})!=total: sys.exit(f'Expected {total} parcels, received {len(features)}. Nothing was written.')
    if before and total<before['count']*.9: sys.exit(f"{total} parcels is far below the saved {before['count']}. Nothing was written; check the source.")
    fills=[(make_valid(shape(f['geometry'])),f['properties']) for f in pages(LANDFILL,500,'OBJECTID ASC',where='1=1',outFields='*') if f.get('geometry')]
    tree=STRtree([g for g,_ in fills]); counties={}; flagged=0; empty=0
    large=[f for f in features if f.get('geometry') and (f['properties']['CALC_ACRE'] or 0)>=WETLAND_MIN_ACRES]
    with ThreadPoolExecutor(8) as pool: wet=dict(zip((f['properties']['OBJECTID'] for f in large),pool.map(lambda f:wet_share(make_valid(shape(f['geometry']))),large)))
    missed=sum(v is None for v in wet.values())
    if missed>len(large)*.02: sys.exit(f'{missed} of {len(large)} wetland checks failed. Nothing was written.')
    for f in features:
        p=f['properties']; g=f.get('geometry')
        if not g: empty+=1; continue
        s=make_valid(shape(g)); name=''
        for i in tree.query(s):
            if s.area and s.intersection(fills[i][0]).area/s.area>=.5:
                q=fills[i][1]; name=next((str(v).strip() for k,v in q.items() if 'NAME' in k.upper() and v),'') or 'Landfill'; break
        flagged+=bool(name)
        parts=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
        row=[p.get(k) for k in FIELDS]+[name,wet.get(p['OBJECTID']),[[ring(r) for r in part] for part in parts]]
        b=s.bounds; c=counties.setdefault(p['COUNTY'].title(),{'bounds':[180,90,-180,-90],'rows':[]}); c['rows'].append(row)
        c['bounds']=[min(c['bounds'][0],b[0]),min(c['bounds'][1],b[1]),max(c['bounds'][2],b[2]),max(c['bounds'][3],b[3])]
    OUT.mkdir(parents=True,exist_ok=True); index={}
    history=json.loads((OUT/'changes.json').read_text())['updates'] if (OUT/'changes.json').exists() else []
    if before and edited>before['stateDataEdited']:
        fresh={r[FIELDS.index('PAMS_PIN')]:dict(zip(FIELDS,r)) for c in counties.values() for r in c['rows']}
        history=[{'savedAt':today,'stateDataEdited':edited,'previousStateDataEdited':before['stateDataEdited'],**compare(old,fresh)}]+history[:7]
    (OUT/'changes.json').write_text(json.dumps({'updates':history},separators=(',',':'))+'\n')
    (OUT/'status.json').write_text(json.dumps({'lastChecked':today,'stateDataEdited':edited,'result':'updated' if before and edited>before['stateDataEdited'] else 'saved'},indent=1)+'\n')
    for name,c in sorted(counties.items()):
        file=name.lower().replace(' ','-')+'.json'
        (OUT/file).write_text(json.dumps({'rows':c['rows']},separators=(',',':'))+'\n')
        index[name]={'file':file,'count':len(c['rows']),'bounds':[round(v,5) for v in c['bounds']]}
    (OUT/'index.json').write_text(json.dumps({'format':'RadarNJIndustrialSnapshot','version':1,'source':URL,'where':WHERE,'savedAt':today,'stateDataEdited':edited,'landfillSource':LANDFILL,'landfillRule':'at least half of the parcel lies inside a state-mapped landfill','count':total-empty,'withoutGeometry':empty,'landfillParcels':flagged,'fields':FIELDS+['LANDFILL_NAME','WETLAND_PCT','rings'],'wetlandSource':WETLAND,'wetlandRule':'percent of the parcel mapped as wetland or water in the 2015 state land-use map; parcels of 10+ acres only','wetlandChecked':len(large)-missed,'mostlyWet':sum((v or 0)>=50 for v in wet.values()),'scale':SCALE,'counties':index},indent=1)+'\n')
    print(len(large),'checked for wetlands,',missed,'missed,',sum((v or 0)>=50 for v in wet.values()),'mostly wet;',total,'parcels,',empty,'without geometry,',flagged,'on landfills, state data edited',dt.datetime.fromtimestamp(edited/1000,dt.timezone.utc).date())

if __name__=='__main__': main()

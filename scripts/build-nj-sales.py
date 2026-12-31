#!/usr/bin/env python3
"""Recorded industrial (class 4B) sales from New Jersey Treasury's SR1A files: this year to date plus the last two full years.

The parcel file's own deeds lag by more than a year. These files are renewed through the year, so prices stay recent.
File names change each year, so the links are read from the Treasury page. Buyer, seller and mailing fields are never read.
"""
import io, json, pathlib, re, sys, time, urllib.request, zipfile
from email.utils import parsedate_to_datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]; OUT=ROOT/'assets/data/nj-industrial-sales.json'
PAGE='https://www.nj.gov/treasury/taxation/lpt/statdata.shtml'; LAYOUT='https://nj.gov/treasury/taxation/pdf/lpt/SR1Afilelayout.pdf'; WIDTH=663

def fetch(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (public records refresh)'}),timeout=180) as r: return r.read(),r.headers.get('Last-Modified')
        except Exception:
            if attempt==4: raise
            time.sleep(4*2**attempt)

def links(html):
    ytd=re.findall(r'href="([^"]*YTDSR1A(\d{4})\.zip)"',html,re.I); full=sorted(re.findall(r'href="([^"]*Sales(\d{4})\.zip)"',html,re.I),key=lambda x:-int(x[1]))[:2]
    if not ytd or len(full)<2: raise ValueError('The Treasury page no longer lists the expected sales files.')
    return [max(ytd,key=lambda x:x[1])[0]]+[u for u,_ in full]

def date(v):
    m=re.fullmatch(r'(\d\d)(\d\d)(\d\d)',v)
    if not m or not 1<=int(m[2])<=12 or not 1<=int(m[3])<=31: return ''
    return f"{'20' if int(m[1])<70 else '19'}{m[1]}-{m[2]}-{m[3]}"

def lot(main,suffix):
    main=main.lstrip('0') or main; return main+('.'+suffix if suffix.strip('0') else '')

def parse(line):
    """One industrial sale, or None. Positions come from the Treasury's published layout."""
    s=lambda a,b:line[a-1:b].decode('latin-1').strip()
    if len(line)!=WIDTH or s(627,629)!='4B': return None
    number=lambda a,b:int(s(a,b) or 0) if s(a,b).isdigit() else 0
    price=number(47,55) or number(38,46); district=s(1,4)
    if not re.fullmatch(r'\d{4}',district) or not date(s(339,344)): return None
    return {'parcel':f"{district}_{lot(s(351,355),s(356,359))}_{lot(s(360,364),s(365,368))}",'district':district,'address':re.sub(r'\s+',' ',s(298,322)),'deed':date(s(339,344)),'recorded':date(s(345,350)),'price':price,'usable':s(34,34)=='U','code':s(35,37),'sf':number(657,663),'moreLots':bool(s(370,387).strip('0 '))}

def main():
    urls=links(fetch(PAGE)[0].decode('latin-1')); base=PAGE.rsplit('/',1)[0]+'/'; seen={}; files=[]
    for u in urls:
        url=u if u.startswith('http') else base+u.lstrip('./'); body,modified=fetch(url); n=0; bad=0
        with zipfile.ZipFile(io.BytesIO(body)) as z:
            for name in z.namelist():
                with z.open(name) as f:
                    for line in f:
                        line=line.rstrip(b'\r\n'); bad+=len(line)!=WIDTH; sale=parse(line)
                        if sale: n+=1; seen.setdefault((sale['parcel'],sale['deed'],sale['price']),sale)
        if bad>50: sys.exit(f'{url}: {bad} lines do not match the published layout. Nothing was written.')
        files.append({'url':url,'published':parsedate_to_datetime(modified).date().isoformat() if modified else '','industrialRecords':n})
    rows=sorted(seen.values(),key=lambda r:(r['deed'],r['parcel'],r['price']),reverse=True)
    if len(rows)<600: sys.exit(f'Only {len(rows)} industrial records found. Nothing was written.')
    keys=list(rows[0])
    OUT.write_text(json.dumps({'format':'RadarNJIndustrialSales','version':1,'page':PAGE,'layout':LAYOUT,'files':files,'fields':keys,'rows':[[r[k] for k in keys] for r in rows]},separators=(',',':')).replace('],[','],\n[')+'\n')
    print(len(rows),'industrial sale records, newest deed',rows[0]['deed'],[ (f['url'].rsplit('/',1)[1],f['published'],f['industrialRecords']) for f in files])
if __name__=='__main__': main()

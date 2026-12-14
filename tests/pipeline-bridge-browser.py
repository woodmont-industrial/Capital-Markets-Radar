"""Deal pipeline bridge: load a pipeline CSV, mark and leave out deals already in it, export in its column layout, overlay a listings CSV."""
import csv,io,os,tempfile
from browser_fixture import *
checks=[]
def check(label,value):assert value,label;checks.append(label)
SHOTS=os.environ.get('RADAR_SHOTS')
tmp=tempfile.mkdtemp()
def write(name,text):
  path=os.path.join(tmp,name);open(path,'w',newline='').write(text);return path
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=chromium_executable(p),headless=True,args=['--no-sandbox'])
  for width,height in ((1440,900),(390,844)):
    page=browser.new_page(viewport={'width':width,'height':height},accept_downloads=True);page.route('**/*',network);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("try{sessionStorage.removeItem('radar_ui_mode')}catch(e){}")
    page.goto(f'http://127.0.0.1:{server.server_port}/');unlock(page);page.wait_for_function('!!window.RadarPipeline&&!!document.getElementById("v34Fold-pipelineBridge")')
    tag=f' ({width}px)'
    page.fill('#agentPrompt','industrial in Edison, NJ');page.press('#agentPrompt','Enter');page.wait_for_function('window.PublicRadarBridge.getResults().length>0')
    results=page.evaluate('PublicRadarBridge.getResults().map(r=>({address:r.address,parcel:r.parcelNumber}))')
    page.locator('.v34-nav [data-view=data]').click();fold=page.locator('#v34Fold-pipelineBridge');check('bridge is the first section under Data & Export'+tag,fold.is_visible());fold.locator('summary').click()
    check('before a pipeline file is loaded the standard layout is used'+tag,'standard column layout' in page.inner_text('#pipelineStatus') and page.locator('#pipelineForget').is_hidden())
    # The fixture parcels have no street number, so the first one is recognised by its parcel number.
    pipeline=write('pipeline.csv','Deal Name,Deal Stage,Property Address,City,State,Land Area (Acres),APN,Broker\r\nExisting deal,LOI,"1 Somewhere Rd",Edison,NJ,3,'+results[0]['parcel']+',Someone\r\nOther,Lead,"99 Elsewhere Ave",Newark,NJ,5,,\r\n')
    page.set_input_files('#pipelineFile',pipeline);page.wait_for_function("document.getElementById('pipelineStatus').textContent.includes('Loaded 2 deals')")
    status=page.inner_text('#pipelineStatus');check('status counts deals, columns and matches'+tag,'8 columns' in status and f'1 of {len(results)} current results' in status)
    with page.expect_download() as dl:page.click('#pipelineExport')
    rows=list(csv.reader(io.open(dl.value.path(),newline='',encoding='utf-8')))
    check('export uses the pipeline columns in order'+tag,rows[0]==['Deal Name','Deal Stage','Property Address','City','State','Land Area (Acres)','APN','Broker'])
    check('the deal already in the pipeline is left out'+tag,len(rows)-1==len(results)-1 and all(r[6]!=results[0]['parcel'] for r in rows[1:]))
    check('known fields are filled and unknown ones left blank'+tag,all(r[4]=='NJ' and r[5] and r[1]=='' and r[7]=='' for r in rows[1:]))
    note=page.inner_text('#pipelineExportStatus');check('export says what it did and what is left to fill'+tag,'left out 1 already in the pipeline' in note and 'Deal Stage' in note and 'Broker' in note)
    page.uncheck('#pipelineSkipExisting')
    with page.expect_download() as dl:page.click('#pipelineExport')
    check('unticking the box keeps every result'+tag,len(list(csv.reader(io.open(dl.value.path(),newline='',encoding='utf-8'))))-1==len(results))
    page.reload();unlock(page);page.wait_for_function('!!document.getElementById("v34Fold-pipelineBridge")')
    check('the loaded pipeline is remembered on this browser'+tag,page.evaluate("document.getElementById('pipelineStatus').textContent.includes('Loaded 2 deals')"))
    page.fill('#agentPrompt','industrial in Edison, NJ');page.press('#agentPrompt','Enter');page.wait_for_function('window.PublicRadarBridge.getResults().length>0');page.wait_for_function("document.querySelectorAll('#agentLog .pipeline-badge').length===1")
    check('the matching result card is tagged In pipeline'+tag,page.locator('#agentLog .pipeline-badge').first.inner_text()=='In pipeline')
    page.locator('.v34-nav [data-view=data]').click();page.locator('#v34Fold-pipelineBridge summary').click()
    listings=write('listings.csv','Property Name,Address,City,Latitude,Longitude,Clear Height,RBA,Asking Price\r\nPort A,10 Dock St,Edison,40.53,-74.36,36 ft,"250,000","$31,000,000"\r\n<img src=x onerror=alert(1)>,11 Dock St,Edison,40.531,-74.361,32 ft,"90,000",\r\nNo coordinates,12 Dock St,Edison,,,24 ft,"50,000",\r\n')
    page.set_input_files('#listingsFile',listings);page.wait_for_function("document.getElementById('listingsStatus').textContent.includes('on the map')")
    check('listings with coordinates are mapped and the rest are counted'+tag,'2 of 3 listings are on the map' in page.inner_text('#listingsStatus') and '1 had no latitude and longitude' in page.inner_text('#listingsStatus'))
    check('listing markers are on the map'+tag,page.evaluate("(()=>{let n=0;PublicRadarBridge.getMap().eachLayer(l=>{if(l.getPopup&&l.getPopup()?.getContent?.()?.classList?.contains('listing-popup'))n++});return n})()")==2)
    check('listing text is shown as text, never run as markup'+tag,page.evaluate("(()=>{let bad=false;PublicRadarBridge.getMap().eachLayer(l=>{const c=l.getPopup&&l.getPopup()?.getContent?.();if(c?.classList?.contains('listing-popup')&&c.querySelector('img'))bad=true});return !bad})()"))
    page.evaluate("(()=>{let done=false;PublicRadarBridge.getMap().eachLayer(l=>{if(!done&&l.getPopup&&l.getPopup()?.getContent?.()?.classList?.contains('listing-popup')){l.openPopup();done=true}})})()");page.wait_for_selector('.leaflet-popup .listing-popup dd')
    check('listing specs are readable in the popup'+tag,page.evaluate("(()=>{const d=document.querySelector('.leaflet-popup .listing-popup dd'),c=getComputedStyle(d).color.match(/\\d+/g).map(Number);return d.textContent.length>0&&c[0]+c[1]+c[2]<200})()"))
    if SHOTS:page.screenshot(path=f'{SHOTS}/bridge-{width}.png')
    page.click('#listingsClear');check('listings can be removed'+tag,page.evaluate("(()=>{let n=0;PublicRadarBridge.getMap().eachLayer(l=>{if(l.getPopup&&l.getPopup()?.getContent?.()?.classList?.contains('listing-popup'))n++});return n})()")==0)
    page.click('#pipelineForget');check('the pipeline file can be forgotten'+tag,'No pipeline file loaded' in page.inner_text('#pipelineStatus') and page.evaluate("localStorage.getItem('capital-radar-pipeline-v1')===null"))
    check('no sideways scroll and no script errors'+tag,page.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors);page.close()
  browser.close()
 print(f'Pipeline bridge suite passed: {len(checks)} checks.')
finally:
 server.shutdown()

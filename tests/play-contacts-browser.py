"""Play: default market, contacts shown with role and source, sourced-contact count and filter, readable map menu, owner contact routes."""
from browser_fixture import *
checks=[]
def check(label,value):assert value,label;checks.append(label)
FAKE="""(()=>{const real=RadarExecutiveVault.getExecutiveRecordForParcel;window.__matchId=PublicRadarBridge.getResults().map(r=>r.id).sort().pop();
 RadarExecutiveVault.getExecutiveRecordForParcel=id=>id===window.__matchId?{company:'Synthetic Tenant Co',evidenceRole:'Carrier registered at the address',phones:['732-555-0100'],emails:['ops@example.com'],sourceUrls:['https://example.gov/filing/1'],fieldSources:{'732-555-0100':'https://example.gov/filing/1'},officers:['A. Example']}:real(id);})()"""
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=chromium_executable(p),headless=True,args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script("try{sessionStorage.removeItem('radar_ui_mode')}catch(e){}")
  page.route('**/*',network);page.goto(f'http://127.0.0.1:{server.server_port}/');unlock(page);page.wait_for_selector('#propertyPlayMarket',state='attached')
  check('Play starts in the market the app is showing, not the first in the list',page.input_value('#propertyPlayMarket')=='njcentral')
  page.get_by_role('button',name='Choose a market for Play').click()
  page.get_by_role('button',name='▶ Play this market').click();page.wait_for_selector('.property-play-result:not([hidden]) h4')
  c=page.evaluate('(()=>{const c=PublicRadarBridge.getSearchCenter();return [c.lat,c.lng??c.lon]})()')
  check('Central New Jersey searches from the Perth Amboy area',abs(c[0]-40.5068)<0.05 and abs(c[1]+74.2654)<0.05)
  total=page.evaluate('PublicRadarBridge.getResults().length')
  note=page.inner_text('.property-play-coverage');check('says up front when no returned parcel has a saved contact',f'None of the {total} parcels returned here has a saved contact' in note and page.locator('.property-play-only').is_hidden())
  check('a parcel with no contact says so and shows no contact block',page.locator('.property-play-contacts').count()==0)
  # A saved contact for one returned parcel that is not among the first picks.
  page.evaluate(FAKE);page.get_by_role('button',name='▶ Play this market').click();page.wait_for_function("document.querySelector('.property-play-coverage').textContent.includes('1 of')")
  check('counts sourced contacts across every parcel returned',f'1 of {total} parcels returned have a saved contact with a source' in page.inner_text('.property-play-coverage') and page.locator('.property-play-only').is_visible())
  page.check('#propertyPlayOnlyContacts');page.wait_for_selector('.property-play-contacts .property-play-contact')
  box=page.locator('.property-play-contacts .property-play-contact').first;text=box.inner_text()
  check('the filter brings the parcel with the contact to the front',page.evaluate("document.querySelector('.property-play-result dd').textContent===window.__matchId"))
  check('the contact is shown with its role, never as the owner','Synthetic Tenant Co' in text and 'Carrier registered at the address · not a verified deed owner' in text)
  check('a sourced phone is one tap, an unsourced email is shown for review, and the source is linked',box.locator('a[href="tel:7325550100"]').count()==1 and box.locator('a[href^="mailto:"]').count()==0 and 'ops@example.com' in text and 'needs review' in text and box.locator('a[href="https://example.gov/filing/1"]').count()==1)
  import os
  if os.environ.get('RADAR_SHOTS'):page.locator('.property-play-contacts').scroll_into_view_if_needed();page.screenshot(path=os.environ['RADAR_SHOTS']+'/play-contacts.png')
  # Map menu and owner routes
  page.locator('.v34-nav [data-view=scan]').click();m=page.locator('#map').bounding_box();page.mouse.click(m['x']+m['width']*.4,m['y']+m['height']*.35,button='right');page.wait_for_selector('.radar-map-menu-item')
  colours=page.evaluate("[...document.querySelectorAll('.radar-map-menu-item')].map(e=>{const c=getComputedStyle(e),n=s=>s.match(/\\d+/g).slice(0,3).map(Number).reduce((a,b)=>a+b,0);return [n(c.color),n(c.backgroundColor)]})")
  check('map menu text is light on a dark button',len(colours)==2 and all(fg>600 and bg<200 for fg,bg in colours))
  page.keyboard.press('Escape');page.fill('#agentPrompt','industrial in Easton, PA');page.press('#agentPrompt','Enter');page.wait_for_selector('#agentLog .chat-property-card > .parcel-row');page.locator('#agentLog .chat-property-card > .parcel-row').first.click()
  page.wait_for_selector('.v34-detail-col .executive-owner-routes a.executive-route')
  routes=page.evaluate("[...document.querySelectorAll('.v34-detail-col .executive-owner-routes a.executive-route')].map(a=>[a.textContent,a.href,a.target,a.rel])")
  check('a Pennsylvania organization owner gets three public contact routes',[r[0] for r in routes]==['PA business records (official)','Officers and registered agent','Search the web for a phone number'] and all(r[1].startswith('https://') and r[2]=='_blank' and 'noopener' in r[3] for r in routes))
  check('a Pennsylvania property offers the live business-contact check',page.locator('.v34-detail-col').get_by_role('button',name='Check current business contacts').count()>=1)
  check('an individual owner gets no contact-search routes',page.evaluate("!RadarExecutiveCardCore.organizationName('SMITH JOHN & MARY')&&!RadarExecutiveCardCore.organizationName('DOE FAMILY TRUST')&&RadarExecutiveCardCore.organizationName('BELLANTE PROPERTIES')"))
  check('no script errors',not errors);browser.close()
 print(f'Play contacts suite passed: {len(checks)} checks.')
finally:
 server.shutdown()

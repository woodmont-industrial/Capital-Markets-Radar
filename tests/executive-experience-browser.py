"""Executive bar, Full Map, independent panels, Best Opportunities and the readiness card."""
from browser_fixture import *

def size(page):return page.evaluate("()=>{const r=document.getElementById('map').getBoundingClientRect(),m=PublicRadarBridge.getMap().getSize();return {w:r.width,h:r.height,lw:m.x,lh:m.y}}")
def settled(page):
    page.wait_for_timeout(1100);s=size(page)
    assert abs(s['w']-s['lw'])<=2 and abs(s['h']-s['lh'])<=2,('map not re-measured',s);return s
def simple(page):page.add_init_script("try{sessionStorage.removeItem('radar_ui_mode')}catch(e){}")
def best(page):
    page.locator('#execBest').click()
    page.wait_for_function("RadarOpportunities.getRows().length>0||/unavailable|did not answer|No industrial|did not finish/.test(document.querySelector('.opp-live').textContent)",timeout=90000)
    page.wait_for_function("!document.querySelector('.opp-controls .opp-main').hidden",timeout=60000)

try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=chromium_executable(p),headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':900});simple(page);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',network);url=f'http://127.0.0.1:{server.server_port}/';page.goto(url)
        assert not page.locator('#execBar').is_visible()
        unlock(page);page.wait_for_timeout(600)
        assert page.evaluate("document.body.dataset.radarMode")=='simple'
        assert page.locator('#basemap').input_value()=='satellite'
        assert page.locator('#execBar .exec-action').all_inner_texts()==['Find a Property','Best Opportunities Today','Full Map']
        for b in page.locator('#execBar button:visible').all():
            box=b.bounding_box();assert box['height']>=44 and box['width']>=44
            assert float(b.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)'))>=18
        # Four panel combinations, each re-measured.
        left=page.locator('.exec-panel[data-side=left]');right=page.locator('.exec-panel[data-side=right]')
        both=settled(page)['w'];left.click();noleft=settled(page)['w'];assert noleft>both+200 and left.inner_text()=='Show search panel'
        right.click();none=settled(page)['w'];assert none>noleft+200;left.click();noright=settled(page)['w'];assert both<noright<none
        # Zooming works in every layout and never changes the panels.
        for l in (True,False):
            for r in (True,False):
                page.evaluate("([l,r])=>{RadarPanels.set('left',l);RadarPanels.set('right',r);}",[l,r]);settled(page);z=page.evaluate("PublicRadarBridge.getMap().getZoom()")
                page.locator('.leaflet-control-zoom-out').click();page.wait_for_function("z=>PublicRadarBridge.getMap().getZoom()<z",arg=z);page.wait_for_timeout(500);page.locator('.leaflet-control-zoom-in').click();page.wait_for_function("z=>Math.abs(PublicRadarBridge.getMap().getZoom()-z)<1",arg=z);page.wait_for_timeout(400)
                assert page.evaluate("[RadarPanels.isCollapsed('left'),RadarPanels.isCollapsed('right')]")==[l,r]
        page.evaluate("()=>{RadarPanels.set('left',false);RadarPanels.set('right',true);}");settled(page)
        # The layout choice survives a reload.
        page.reload();page.wait_for_timeout(500);unlock(page);page.wait_for_timeout(700)
        assert page.evaluate("RadarPanels.isCollapsed('right')&&!RadarPanels.isCollapsed('left')")
        # Full Map hides both and Restore returns the same layout, by click and by keyboard.
        page.locator('#execFullMap').click();full=settled(page);assert full['w']>=1438 and full['h']>=780
        assert page.locator('#execFullExit').is_visible() and page.evaluate("document.activeElement.id")=='execFullExit'
        page.keyboard.press('Enter');settled(page)
        assert page.evaluate("RadarPanels.isCollapsed('right')&&!RadarPanels.isCollapsed('left')&&!document.body.classList.contains('map-expanded')")
        page.locator('#execFullMap').focus();page.keyboard.press('Enter');settled(page);page.keyboard.press('Escape');settled(page)
        assert not page.evaluate("document.body.classList.contains('radar-fullmap')||document.body.classList.contains('map-expanded')")
        page.set_viewport_size({'width':1280,'height':720});settled(page);page.locator('#execFullMap').click();page.set_viewport_size({'width':1600,'height':900});assert settled(page)['w']>=1598;page.locator('#execFullExit').click();settled(page)
        right.click();page.set_viewport_size({'width':1440,'height':900});settled(page)
        # Nothing runs until asked.
        assert page.evaluate("PublicRadarBridge.getResults().length===0&&RadarOpportunities.getRows().length===0")
        best(page);rows=page.evaluate("RadarOpportunities.getRows().map(x=>({key:x.record.key,credible:x.result.credible,score:x.result.score}))")
        assert rows,page.locator('.opp-live').inner_text()
        assert rows==sorted(rows,key=lambda r:(not r['credible'],-r['score'])) and len({r['key'] for r in rows})==len(rows)
        assert 'OZ 2.0 tracts' in page.locator('.opp-stamp').inner_text() or 'could not be checked' in page.locator('.opp-stamp').inner_text()
        assert 'Sources checked' in page.locator('.opp-sources').inner_text() and 'Last refreshed' in page.locator('.opp-stamp').inner_text()
        text=page.locator('#opportunities').inner_text();assert 'availability unknown' in text and 'Draft weights' in text
        assert ('No credible lead' in text)==(not any(r['credible'] for r in rows))
        assert page.evaluate("PublicRadarBridge.getSelected()")==rows[0]['key']
        # A hidden property panel stays hidden while properties change.
        right.click();page.evaluate("k=>PublicRadarBridge.choose(k)",rows[-1]['key']);settled(page);assert page.evaluate("RadarPanels.isCollapsed('right')");page.evaluate("k=>PublicRadarBridge.choose(k)",rows[0]['key']);right.click();settled(page)
        # Full Map keeps the selected parcel, both ways.
        page.locator('#execFullMap').click();settled(page);page.locator('#execFullExit').click();settled(page);assert page.evaluate("PublicRadarBridge.getSelected()")==rows[0]['key']
        ctl=page.locator('.opp-controls')
        if len(rows)>1:
            ctl.get_by_role('button',name='Next',exact=True).click();assert page.evaluate("PublicRadarBridge.getSelected()")==rows[1]['key'] and not page.evaluate('RadarOpportunities.isPlaying()')
            ctl.get_by_role('button',name='Previous',exact=True).click();assert page.evaluate("PublicRadarBridge.getSelected()")==rows[0]['key']
            ctl.get_by_role('button',name='Resume',exact=True).click();assert page.evaluate('RadarOpportunities.isPlaying()')
            ctl.get_by_role('button',name='Pause',exact=True).click();assert not page.evaluate('RadarOpportunities.isPlaying()')
        ctl.get_by_role('button',name='Show as a list').click();assert page.locator('.opp-list li').count()==len(rows)
        page.locator('.opp-list button').first.click();assert page.locator('.opp-card').is_visible()
        # Readiness on the property, with unknowns named.
        ready=page.locator('#details .readiness');ready.wait_for();assert 'not the chance of buying' in ready.evaluate('e=>e.textContent')
        ready.locator('.readiness-known > summary').click();facts=ready.locator('.readiness-facts').inner_text()
        for k in ['Usable acres','For sale','For lease','Zoning','Water, sewer, electric, gas','Flood and wetlands']:assert k in facts,k
        assert facts.count('Unknown')>=5
        # Locking clears it all.
        page.locator('#lockRadar').click() if page.locator('#lockRadar').count() else page.get_by_role('button',name=re.compile('Lock Radar')).click()
        page.wait_for_timeout(300);assert page.evaluate("RadarOpportunities.getRows().length===0&&!document.querySelector('.opp-card').textContent")
        assert not errors,errors;page.close()
        # Stop keeps what was found and says so.
        page=browser.new_page(viewport={'width':1440,'height':900});simple(page);page.route('**/*',network);page.goto(url);unlock(page);page.wait_for_timeout(500)
        page.evaluate("()=>{document.getElementById('execBest').click();RadarOpportunities.stop();}")
        page.wait_for_function("/^Stopped/.test(document.querySelector('.opp-live').textContent)",timeout=60000);assert 'not searched' in page.locator('.opp-sources').evaluate('e=>e.textContent');page.close()
        # Phone and tablet.
        for w,h in [(390,844),(820,1180)]:
            page=browser.new_page(viewport={'width':w,'height':h},has_touch=True);simple(page);page.route('**/*',network);page.goto(url);unlock(page);page.wait_for_timeout(700)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth");assert settled(page)['h']>=200
            for b in page.locator('#execBar button:visible').all():assert b.bounding_box()['height']>=44
            page.locator('#execFullMap').tap();s=settled(page);assert s['w']>=w-2 and s['h']>=h*.8;page.locator('#execFullExit').tap();settled(page);page.close()
        browser.close()
    print('Executive experience browser checks passed')
finally:
    server.shutdown()

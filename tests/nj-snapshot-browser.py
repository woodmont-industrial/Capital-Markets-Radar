"""Saved New Jersey copy: works with the state server down, keeps its label honest, and never blanks the map."""
import browser_fixture
from browser_fixture import *
browser_fixture.SAVED_COPY['on']=True
EDITED=json.loads((ROOT/'assets/data/nj-industrial/index.json').read_text())['stateDataEdited']
def run(browser,mode,query):
    page=browser.new_page(viewport={'width':1440,'height':900});page.add_init_script("try{sessionStorage.removeItem('radar_ui_mode')}catch(e){}");asked=[]
    def route(r):
        u=r.request.url
        if 'Parcels_Composite_NJ_WM' in u:
            if '/query' in u and 'returnCountOnly' in u:asked.append(u)
            if mode=='down' or '/query' in u:return r.abort()
            return r.fulfill(json={'editingInfo':{'dataLastEditDate':EDITED+(86400000 if mode=='newer' else 0)}},headers={'access-control-allow-origin':'*'})
        return network(r)
    page.route('**/*',route);page.goto(f'http://127.0.0.1:{server.server_port}/');unlock(page);page.wait_for_timeout(500)
    page.fill('#agentPrompt',query);page.click('#agentForm button[type=submit]')
    page.wait_for_function("()=>PublicRadarBridge.getMeta().complete&&PublicRadarBridge.getResults().length>0",timeout=20000)
    page.wait_for_function("()=>/state records|State records|newer records/.test(document.getElementById('statusText').textContent)",timeout=15000)
    assert not asked,'the slow state count was still requested';return page
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=chromium_executable(p),headless=True,args=['--no-sandbox'])
        for place in ('Perth Amboy','Secaucus','Edison'):
            page=run(browser,'down',f'Industrial properties near {place}, NJ');text=page.locator('#statusText').text_content()
            assert 'did not answer' in text and 'newer records could exist' in text,text;page.close()
        page=run(browser,'newer','Industrial properties near Edison, NJ');assert 'published newer records' in page.locator('#statusText').text_content();page.close()
        page=run(browser,'same','Industrial properties within 5 miles of Edison, NJ');assert 'nothing newer' in page.locator('#statusText').text_content()
        order=page.evaluate("()=>[...PublicRadarBridge.getResults()].sort(RadarNJSnapshot.bySize).map(r=>[r.id,!!RadarNJSnapshot.constraint(r)])")
        assert '1205_395_37' in [i for i,_ in order] and order[0][0]!='1205_395_37',order[:3]
        flags=[f for _,f in order];assert flags==sorted(flags)
        page.evaluate("()=>PublicRadarBridge.choose(PublicRadarBridge.getResults().find(r=>r.id==='1205_395_37').key)")
        page.wait_for_function("()=>/79% wetlands or water/.test(document.querySelector('#details .readiness')?.textContent||'')")
        for w in (1280,1440,1920):
            page.set_viewport_size({'width':w,'height':900});page.wait_for_timeout(300)
            tops=page.evaluate("()=>[...document.querySelectorAll('.map-actions>*')].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().top))");assert len(set(tops))==1,(w,tops)
        page.close();browser.close()
    print('Saved New Jersey copy checks passed')
finally:
    server.shutdown()

#!/usr/bin/env python3
"""The results list can be sorted largest-first and exported without leaving the conversation."""
import csv, io, sys
from pathlib import Path
from browser_fixture import *

failures = []
def check(name, ok):
    print(('ok   ' if ok else 'FAIL ') + name)
    if not ok: failures.append(name)

ACRES = "() => [...document.querySelectorAll('.chat-properties:not(.superseded):not(.previous-search) .chat-property-card p')].map(p => p.textContent.match(/([\\d,.]+) acres/)).filter(Boolean).map(m => parseFloat(m[1].replace(/,/g, '')))"
with sync_playwright() as pw:
    base = f'http://127.0.0.1:{server.server_port}/'
    browser = pw.chromium.launch(executable_path=chromium_executable(pw), headless=True, args=['--no-sandbox'])
    for width, height in ((1440, 900), (390, 844)):
        tag = f' @{width}'
        ctx = browser.new_context(viewport={'width': width, 'height': height}, accept_downloads=True); page = ctx.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e))); page.route('**/*', network); page.goto(base); unlock(page)
        page.fill('#agentPrompt', 'industrial in Edison, NJ'); page.keyboard.press('Enter')
        page.wait_for_selector('.chat-list-tools', timeout=60000)
        total = page.evaluate('() => PublicRadarBridge.getResults().length')
        check('fixture returns more than one parcel' + tag, total > 1)
        sort = page.locator('.chat-list-sort').last
        sort.click(); page.wait_for_timeout(400)
        acres = page.evaluate(ACRES)
        check('largest-first puts the biggest parcel on top' + tag, len(acres) > 1 and acres == sorted(acres, reverse=True))
        check('the note says lot size is not buildable land' + tag, 'not buildable land' in page.locator('.chat-list-note').last.inner_text())
        sort.click(); page.wait_for_timeout(400)
        check('the original order can be restored' + tag, 'largest first' in sort.inner_text())
        out = page.locator('.chat-list-export').last
        check('export button names the count' + tag, str(total) in out.inner_text())
        with page.expect_download(timeout=30000) as dl: out.click()
        rows = list(csv.reader(io.StringIO(Path(dl.value.path()).read_text(encoding='utf-8-sig'))))
        check('the download has a header and one row per result' + tag, len(rows) == total + 1)
        check('no sideways scrolling' + tag, page.evaluate('() => document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 1)
        check('lock button says it locks the whole site' + tag, 'Lock' in page.locator('#lockRadar').inner_text() and 'whole site' in page.locator('#lockRadar').get_attribute('title'))
        page.locator('.v34-nav [data-view=data]').click(); fold = page.locator('#v34Fold-pipelineBridge')
        if not page.locator('#pipelineLoad').is_visible(): fold.locator('summary').click()
        check('pipeline loader says which columns it needs' + tag, 'Address column' in page.inner_text('#pipelineNeeds') and 'Parcel ID' in page.inner_text('#pipelineNeeds'))
        with page.expect_download(timeout=30000) as dl: page.click('#pipelineSample')
        sample = list(csv.reader(io.StringIO(Path(dl.value.path()).read_text(encoding='utf-8-sig'))))
        check('sample file has the standard header and one example row' + tag, len(sample) == 2 and sample[0][:3] == ['Deal Name', 'Address', 'City'])
        page.set_input_files('#pipelineFile', dl.value.path()); page.wait_for_timeout(600)
        check('the sample file loads back without complaint' + tag, '1' in page.inner_text('#pipelineStatus'))
        page.evaluate("() => { document.getElementById('accessError').textContent = 'Code not recognized. Please try again.'; }")
        page.locator('#lockRadar').click(); page.wait_for_timeout(300)
        check('locking again shows a clean entry screen' + tag, page.locator('#accessGate').is_visible() and page.inner_text('#accessError').strip() == '')
        check('no script errors' + tag, not errors)
        ctx.close()
    browser.close()
print(f'\n{len(failures)} failed'); sys.exit(1 if failures else 0)

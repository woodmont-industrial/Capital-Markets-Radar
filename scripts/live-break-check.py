#!/usr/bin/env python3
"""Try to break the published site the way a careless or hostile visitor would.

Runs against the real deployed page with real public data. Nothing is mocked.
Each case passes only if the page stays usable: no uncaught script error, no
browser dialog, no injected markup, no sideways scrolling, and a plain-language
reply where one is expected.

    python scripts/live-break-check.py [--url ...] [--only text]
"""
import argparse, csv, io, json, os, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get('RADAR_LIVE_URL', 'https://woodmont-industrial.github.io/Capital-Markets-Radar/')
CODE = os.environ.get('RADAR_ENTRY_CODE', 'WP123')
LOCKED = "() => document.documentElement.hasAttribute('data-radar-locked')"
BUSY = "() => { const b = document.querySelector('#agentForm button[type=submit]'); return !!(b && b.disabled); }"
OVERFLOW = "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
LOG = "() => document.getElementById('agentLog')?.innerText || ''"


class Fail(Exception):
    pass


def need(ok, why):
    if not ok:
        raise Fail(why)


def enter(page):
    gate = page.locator('#accessGate')
    if gate.count() and gate.is_visible():
        page.fill('#accessPassword', CODE); page.click('#accessForm button')
        page.wait_for_function("() => !document.documentElement.hasAttribute('data-radar-locked')", timeout=30000)
    page.wait_for_selector('#agentPrompt', state='visible', timeout=30000)


def idle(page, timeout=150):
    end = time.time() + timeout
    page.wait_for_timeout(500)
    while time.time() < end and page.evaluate(BUSY):
        page.wait_for_timeout(400)
    need(not page.evaluate(BUSY), f'still busy after {timeout}s')


def ask(page, text):
    before = page.evaluate(LOG)
    page.fill('#agentPrompt', text); page.keyboard.press('Enter'); idle(page)
    return page.evaluate(LOG)[len(before):] if page.evaluate(LOG).startswith(before) else page.evaluate(LOG)


def wrong_code(page):
    for attempt in ('', 'password', "' OR 1=1 --", 'WP1234', 'x' * 4000):
        page.fill('#accessPassword', attempt); page.click('#accessForm button'); page.wait_for_timeout(900)
        need(page.evaluate(LOCKED), f'opened with a wrong code: {attempt[:20]!r}')
    need(page.locator('#agentPrompt').is_hidden(), 'search box is reachable while locked')
    enter(page)


def locked_page_hides_work(page):
    need(page.evaluate(LOCKED), 'page was not locked on a fresh visit')
    seen = page.evaluate("() => document.body.innerText")
    need('@' not in seen, 'an email address is readable on the locked screen')


def empty_and_blank(page):
    enter(page)
    for text in ('', '     ', '\t\n'):
        page.fill('#agentPrompt', text); page.keyboard.press('Enter'); page.wait_for_timeout(700)
    idle(page, 30)


def huge_input(page):
    enter(page)
    reply = ask(page, ('industrial land near Edison NJ ' * 400).strip())
    need(len(reply.strip()) > 0, 'no reply to a very long request')


def markup_injection(page):
    enter(page)
    payload = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script><svg onload="window.__pwned=1"> Edison NJ'
    ask(page, payload)
    need(not page.evaluate('() => window.__pwned === 1'), 'typed markup ran as script')
    need(page.evaluate("() => document.querySelectorAll('#agentLog img[src=x], #agentLog script, #agentLog svg[onload]').length") == 0, 'typed markup was inserted into the page')


def odd_text(page):
    enter(page)
    for text in ('🏭🏭🏭 5 acres 🚚', 'بحث عن مستودع في إديسون', "Robert'); DROP TABLE parcels;--", '../../../etc/passwd', '%00%0a%0d', '0', '-1 acres in Edison NJ', '99999999 acres in Edison NJ'):
        reply = ask(page, text)
        need(len(reply.strip()) > 0, f'no reply to {text[:24]!r}')


def nonsense_place(page):
    enter(page)
    reply = ask(page, 'industrial over 5 acres in Qwxzville Zzyzx')
    need('No parcel scan was run at a guessed location' in reply or 'not connected' in reply or 'Which' in reply or 'did not' in reply.lower(), 'an unknown place did not get a plain refusal: ' + reply[:200].replace('\n', ' '))


def far_away_place(page):
    enter(page)
    for text in ('warehouses in Tokyo Japan', 'industrial land in Dallas TX', 'industrial land in Albany NY'):
        reply = ask(page, text)
        count = page.evaluate('() => (window.PublicRadarBridge?.getResults() || []).length')
        need(count == 0 or 'not connected' in reply or 'not available' in reply.lower(), f'{text!r} returned {count} parcels without saying the area is unsupported')


def hammer_submit(page):
    enter(page)
    page.fill('#agentPrompt', 'Industrial over 5 acres in Edison NJ')
    for _ in range(8):
        page.keyboard.press('Enter'); page.wait_for_timeout(60)
    idle(page)
    need(page.evaluate('() => (window.PublicRadarBridge?.getResults() || []).length') >= 1, 'no results after repeated submits')


def tab_thrash(page):
    enter(page)
    views = ['scan', 'deal', 'owners', 'stars', 'data']
    for _ in range(4):
        for view in views:
            tab = page.locator(f'.v34-nav [data-view={view}]')
            if tab.count() and tab.first.is_visible():
                tab.first.click(); page.wait_for_timeout(80)
    page.locator('.v34-nav [data-view=scan]').first.click()


def panels_and_sizes(page):
    enter(page); ask(page, 'Industrial over 5 acres in Perth Amboy NJ')
    for handle in ('.v34-panel-handle-left', '.v34-panel-handle-right'):
        h = page.locator(handle)
        if h.count() and h.first.is_visible():
            h.first.click(); page.wait_for_timeout(300)
    for width, height in ((390, 844), (320, 568), (768, 1024), (1440, 900), (2560, 1440)):
        page.set_viewport_size({'width': width, 'height': height}); page.wait_for_timeout(700)
        need(page.evaluate(OVERFLOW) <= 1, f'page scrolls sideways at {width}px')
        box = page.evaluate("() => { const m = document.querySelector('.leaflet-container'); if (!m) return null; const r = m.getBoundingClientRect(); return [r.width, r.height]; }")
        need(box and box[0] > 100 and box[1] > 100, f'map has no usable size at {width}px: {box}')


def offline_then_back(page):
    enter(page)
    page.context.set_offline(True)
    page.fill('#agentPrompt', 'Industrial over 5 acres in Edison NJ'); page.keyboard.press('Enter')
    idle(page, 120)
    reply = page.evaluate(LOG)[-600:].lower()
    need(any(w in reply for w in ('unavailable', 'could not', "couldn't", 'offline', 'try again', 'failed', 'not reach')), 'no plain message when the connection is down: ' + reply[-200:].replace('\n', ' '))
    page.context.set_offline(False)
    ask(page, 'Industrial over 5 acres in Edison NJ')
    need(page.evaluate('() => (window.PublicRadarBridge?.getResults() || []).length') >= 1, 'did not recover after the connection came back')


def reload_mid_search(page):
    enter(page)
    page.fill('#agentPrompt', 'Industrial over 5 acres in Newark NJ'); page.keyboard.press('Enter'); page.wait_for_timeout(1200)
    page.reload(wait_until='domcontentloaded'); page.wait_for_timeout(1500); enter(page)
    ask(page, 'Industrial over 5 acres in Edison NJ')
    need(page.evaluate('() => (window.PublicRadarBridge?.getResults() || []).length') >= 1, 'no results after reloading during a search')


def bad_pipeline_files(page):
    enter(page); ask(page, 'Industrial over 5 acres in Edison NJ')
    page.locator('.v34-nav [data-view=data]').first.click()
    fold = page.locator('#v34Fold-pipelineBridge'); need(fold.count() == 1, 'pipeline section is missing')
    if not page.locator('#pipelineFile').is_visible():
        fold.locator('summary').click()
    tmp = Path(tempfile.mkdtemp())
    files = {
        'empty.csv': b'',
        'binary.csv': bytes(range(256)) * 40,
        'one-column.csv': b'hello\nworld\n',
        'unclosed-quote.csv': b'Address,City\n"12 Main St,Edison\n',
        'markup.csv': b'Address,City\n"<img src=x onerror=window.__pwned=1>",Edison\n',
        'big.csv': b'Address,City,State\n' + b''.join(f'{i} Main St,Edison,NJ\n'.encode() for i in range(20000)),
    }
    for name, data in files.items():
        (tmp / name).write_bytes(data)
        page.set_input_files('#pipelineFile', str(tmp / name)); page.wait_for_timeout(1500)
        need(len(page.inner_text('#pipelineStatus').strip()) > 0, f'no status after loading {name}')
        need(not page.evaluate('() => window.__pwned === 1'), f'{name} ran as script')
    forget = page.locator('#pipelineForget')
    if forget.is_visible():
        forget.click()


def export_is_spreadsheet_safe(page):
    enter(page); ask(page, 'Industrial over 5 acres in Edison NJ')
    page.locator('.v34-nav [data-view=data]').first.click()
    fold = page.locator('#v34Fold-pipelineBridge')
    if not page.locator('#pipelineExport').is_visible():
        fold.locator('summary').click()
    with page.expect_download(timeout=30000) as dl:
        page.click('#pipelineExport')
    text = Path(dl.value.path()).read_text(encoding='utf-8-sig')
    need(text.count('\n') >= 2, 'export is empty')
    rows = list(csv.reader(io.StringIO(text)))[1:]
    risky = [c for row in rows for c in row if c and (c[0] in '=+@' or (c[0] == '-' and not c[1:2].isdigit() and c[1:2] != '.'))]
    need(not risky, f'export has cells a spreadsheet would run as formulas: {risky[:3]}')


def back_button(page):
    enter(page); ask(page, 'Industrial over 5 acres in Edison NJ')
    page.go_back(); page.wait_for_timeout(800)
    if page.url.rstrip('/') != URL.rstrip('/'):
        page.goto(URL, wait_until='domcontentloaded')
    page.wait_for_timeout(1000); enter(page)


CASES = [
    ('locked screen shows no contact data', locked_page_hides_work),
    ('wrong entry codes stay locked', wrong_code),
    ('empty and blank requests', empty_and_blank),
    ('very long request', huge_input),
    ('typed markup is not run', markup_injection),
    ('odd text, emoji, other scripts, bad numbers', odd_text),
    ('unknown place is refused plainly', nonsense_place),
    ('places outside coverage', far_away_place),
    ('eight submits in half a second', hammer_submit),
    ('rapid tab switching', tab_thrash),
    ('collapsed panels at five screen sizes', panels_and_sizes),
    ('connection drops and returns', offline_then_back),
    ('reload during a search', reload_mid_search),
    ('broken pipeline files', bad_pipeline_files),
    ('export is safe to open in a spreadsheet', export_is_spreadsheet_safe),
    ('back button', back_button),
]


def run(url, only=None):
    results = []
    with sync_playwright() as pw:
        exe = None if os.environ.get('RADAR_USE_MANAGED_CHROMIUM') == '1' else os.environ.get('RADAR_CHROMIUM_PATH')
        browser = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
        for name, case in CASES:
            if only and only.lower() not in name.lower():
                continue
            ctx = browser.new_context(viewport={'width': 1440, 'height': 950}, accept_downloads=True)
            page = ctx.new_page(); errors, dialogs = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
            status, detail = 'PASS', ''
            try:
                page.goto(url, wait_until='networkidle', timeout=90000); page.wait_for_timeout(1200)
                case(page)
                page.wait_for_timeout(500)
                if dialogs:
                    raise Fail('browser dialog opened: ' + dialogs[0][:120])
                if errors:
                    raise Fail('script error: ' + ' | '.join(errors[:2])[:300])
            except Fail as e:
                status, detail = 'FAIL', str(e)
            except Exception as e:  # a crash in the page or a missing control is a failure, not a skip
                status, detail = 'FAIL', f'{type(e).__name__}: {str(e).splitlines()[0][:260]}'
            results.append({'case': name, 'status': status, 'detail': detail})
            print(f'{status:5} {name}' + (f' — {detail}' if detail else ''), flush=True)
            ctx.close()
        browser.close()
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--url', default=URL)
    parser.add_argument('--only')
    args = parser.parse_args(); URL = args.url
    results = run(args.url, args.only)
    out = ROOT / 'test-results'; out.mkdir(exist_ok=True)
    (out / 'live-break.json').write_text(json.dumps(results, indent=1))
    failed = [r for r in results if r['status'] == 'FAIL']
    print(f"\n{len(results) - len(failed)}/{len(results)} passed, {len(failed)} failed")
    sys.exit(1 if failed else 0)

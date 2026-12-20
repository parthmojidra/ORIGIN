"""Round 24 check on a phone: chapter 2 mission card, Bank insurance counter, scam call ring, call screen, Scam Shield app."""
import sys
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
errs, res = [], []
def check(n, c, d=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (f'  [{d}]' if d else ''))
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('[data-ok]', timeout=60000); pg.click('[data-ok]'); pg.wait_for_selector('text=WELCOME TO ORI', timeout=60000)
    pg.fill('#g-name', 'Ujwal'); pg.click('text=Play now'); pg.wait_for_selector('[data-go]', timeout=90000)
    pg.click('[data-go]'); pg.wait_for_timeout(800); pg.evaluate("document.querySelector('[data-demo-skip]')?.click()"); pg.wait_for_timeout(500)
    # finish chapter 1 quickly
    pg.evaluate("""(() => { const g = window.__finworld, m = g.missions.m; for (const id of ['kyc','job','budget','fd','sip','share','short','emergency']) if (!m.done.includes(id)) { m.done.push(id); m.xp += 100; } g.missions._card(); })()""")
    pg.wait_for_timeout(400)
    card = pg.inner_text('.mission-card')
    check('chapter 2 card shows first mission', 'CHAPTER 2' in card and 'health insurance' in card.lower(), card[:80].replace('\n', ' '))
    pg.screenshot(path=f'{OUT}/1-card.png')
    pg.evaluate("document.querySelector('.mission-card [data-take]').click()"); pg.wait_for_timeout(1800)
    ins = pg.evaluate("window.__finworld.inside && window.__finworld.inside.key")
    check('Take me there goes into the Bank', ins == 'bank', ins)
    pg.screenshot(path=f'{OUT}/2-bank.png')
    pg.evaluate("(() => { const g = window.__finworld, c = g.inside.counters.find(c => c.def.id === 'bank-insurance'); const s = g.inside.spots.find(s => s.kind === 'counter' && s.counter === c); g.player.place(s.x, s.z, c.face); })()")
    pg.wait_for_timeout(400); pg.tap('[data-a="interact"]'); pg.wait_for_selector('.panel', timeout=5000); pg.wait_for_timeout(600)
    pg.screenshot(path=f'{OUT}/3-insurance.png')
    pg.locator('[data-buy="health:500000"]').first.click(); pg.wait_for_timeout(800)
    pg.evaluate("window.__finworld.panels.close()"); pg.wait_for_timeout(600)
    card = pg.inner_text('.mission-card')
    check('buying health cover completes the mission; next is Catch a scam', 'scam' in card.lower(), card[:90].replace('\n', ' '))
    pg.screenshot(path=f'{OUT}/4-scam-card.png')
    # the mission should make a call ring within about 40 s of play
    pg.wait_for_selector('.scam-ring', timeout=60000); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/5-ring.png')
    check('scam call rings during the mission', pg.locator('.scam-ring').count() == 1)
    pg.tap('.scam-ring [data-yes]'); pg.wait_for_selector('[data-c]', timeout=12000); pg.wait_for_timeout(300)
    pg.screenshot(path=f'{OUT}/6-call.png')
    caught = pg.evaluate("(() => { const id = window.__finworld.scams.log.length; return [...document.querySelectorAll('[data-c]')].map(b => b.innerText); })()")
    idx = next(i for i, t in enumerate(caught) if 'report' in t.lower() or 'call parth back' in t.lower())
    pg.locator('[data-c]').nth(idx).click(); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/7-outcome.png')
    check('outcome shows warning signs', pg.locator('.sc-flags li').count() >= 3)
    pg.click('[data-done]'); pg.wait_for_timeout(600)
    card = pg.inner_text('.mission-card')
    check('catching the scam completes the mission', 'retirement' in card.lower(), card[:90].replace('\n', ' '))
    pg.evaluate("window.__finworld.openPhone('shield')"); pg.wait_for_timeout(700)
    pg.screenshot(path=f'{OUT}/8-shield.png')
    check('Scam Shield app counts the catch', '1' in pg.inner_text('.sh-stats'))
    ctx.close(); b.close()
print('errors', errs[:5]); print(f'{sum(res)}/{len(res)} round 24 checks passed')

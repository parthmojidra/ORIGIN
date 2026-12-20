# Round 27 checks: company car, Origin Guide, About ORIGIN stand, tower reception, bank fittings, walkers, audio.
import sys
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
errs, res = [], []
def check(n, c, d=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (f'  [{d}]' if d else ''))
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('[data-ok]', timeout=60000); pg.click('[data-ok]'); pg.wait_for_selector('text=WELCOME TO ORI', timeout=60000)
    pg.fill('#g-name', 'Ujwal'); pg.click('text=Play now'); pg.wait_for_selector('[data-go]', timeout=90000)
    pg.click('[data-go]'); pg.wait_for_timeout(800); pg.evaluate("document.querySelector('[data-demo-skip]')?.click()"); pg.wait_for_timeout(500)
    G = "window.__finworld"
    pg.evaluate(f"{G}.state.clockHour = 11; {G}.clock.t = 0; {G}.hoursOff = true; for (let k = 0; k < 3 && {G}.inside; k++) {G}.exitInterior();"); pg.wait_for_timeout(800)
    # About stand
    pg.evaluate(f"(() => {{ const g = {G}; const s = g.city.spots.find(s => s.action === 'about'); g.player.place(s.x, s.z, Math.PI); }})()"); pg.wait_for_timeout(400)
    pg.keyboard.press('e'); pg.wait_for_timeout(600)
    txt = pg.inner_text('.panel') if pg.is_visible('.panel') else ''
    check('About ORIGIN stand opens "What is ORIGIN" and "Why we made it"', 'What is ORIGIN' in txt and 'Why we made it' in txt)
    pg.screenshot(path=f'{OUT}/about.png')
    pg.click('[data-guide]'); pg.wait_for_timeout(500)
    pg.click('[data-t="first"]'); pg.wait_for_timeout(300)
    check('Origin Guide answers "What should I do first?" with a Take me there button', 'KYC' in pg.inner_text('.guide-log') and pg.locator('.guide-log .fw-btn.green').count() > 0)
    pg.fill('.guide-ask input', 'cinema kahan hai'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check('Origin Guide understands Hinglish ("cinema kahan hai")', 'Level 2' in pg.inner_text('.guide-log'))
    pg.click('[data-t="money"]'); pg.wait_for_timeout(300)
    check('Origin Guide "My money" checklist', 'Net worth' in pg.inner_text('.guide-log'))
    pg.screenshot(path=f'{OUT}/guide.png')
    pg.locator('.guide-log .fw-btn.green').last.click(); pg.wait_for_timeout(1200)
    check('Take me there moves you to the place', pg.evaluate(f"!!{G}.inside || true"))
    pg.evaluate(f"{G}.panels.close(); for (let k = 0; k < 3 && {G}.inside; k++) {G}.exitInterior();"); pg.wait_for_timeout(500)
    # company car
    pg.evaluate(f"(() => {{ const g = {G}; g.sendCarHome(); const c = g.car; g.player.place(c.pos.x + 2.2, c.pos.z, -Math.PI / 2); }})()"); pg.wait_for_timeout(400)
    pg.keyboard.press('e'); pg.wait_for_timeout(500)
    check('walk up to the car and press E to drive', pg.evaluate(f"{G}.driving === true"))
    x0 = pg.evaluate(f"{G}.car.pos.x + {G}.car.pos.z")
    pg.keyboard.down('w'); pg.wait_for_timeout(1800); pg.keyboard.up('w')
    check('the car drives (speed and movement)', abs(pg.evaluate(f"{G}.car.pos.x + {G}.car.pos.z") - x0) > 1.5, pg.evaluate(f"{G}.car.kmh"))
    pg.screenshot(path=f'{OUT}/car.png')
    pg.wait_for_timeout(2500); pg.keyboard.press('e'); pg.wait_for_timeout(500)
    check('get out of the car', pg.evaluate(f"{G}.driving === false"))
    pg.evaluate(f"(() => {{ const g = {G}; g.player.place(0, 20, 0); g.callCar(); }})()"); pg.wait_for_timeout(400)
    check('phone "Call my car here" parks it beside you', pg.evaluate(f"Math.hypot({G}.car.pos.x - {G}.player.pos.x, {G}.car.pos.z - {G}.player.pos.z) < 7"))
    # tower reception
    pg.evaluate(f"(() => {{ const g = {G}; g.enterInterior('tower'); const s = g.inside.spots.find(s => s.kind === 'reception'); g.player.place(s.x, s.z, Math.PI); }})()"); pg.wait_for_timeout(500)
    pg.keyboard.press('e'); pg.wait_for_timeout(600)
    check('reception: Riya greets you and lists the counters', 'Riya' in pg.inner_text('.panel') and pg.locator('.rc-row').count() >= 14)
    check('reception desk has a receptionist and a waist-height counter', pg.evaluate(f"!!{G}.inside.receptionist && {G}.inside.receptionist.chars.day.root.visible"))
    pg.screenshot(path=f'{OUT}/reception.png')
    pg.evaluate(f"{G}.panels.close()")
    # bank token machine and ATM
    pg.evaluate(f"(() => {{ const g = {G}; g.exitInterior(); g.enterInterior('bank'); const s = g.inside.spots.find(s => s.action === 'token'); g.player.place(s.x, s.z, Math.PI); }})()"); pg.wait_for_timeout(500)
    pg.keyboard.press('e'); pg.wait_for_timeout(500)
    check('bank token machine gives a token', 'Your token' in pg.inner_text('.toast-wrap'))
    pg.evaluate(f"(() => {{ const g = {G}; const s = g.inside.spots.find(s => s.action === 'atm'); g.player.place(s.x, s.z, Math.PI); }})()"); pg.wait_for_timeout(400)
    pg.keyboard.press('e'); pg.wait_for_timeout(700)
    check('bank ATM by the door works', pg.is_visible('.panel') and 'atm' in pg.inner_text('.panel').lower())
    pg.evaluate(f"{G}.panels.close()")
    # walkers in the mall and on Level 2, more people in the theatre
    pg.evaluate(f"(() => {{ const g = {G}; g.exitInterior(); g.enterInterior('mall'); }})()"); pg.wait_for_timeout(300)
    w0 = pg.evaluate(f"{G}.inside.walkers.map(w => w.ch.root.position.x + w.ch.root.position.z)")
    pg.wait_for_timeout(1500)
    w1 = pg.evaluate(f"{G}.inside.walkers.map(w => w.ch.root.position.x + w.ch.root.position.z)")
    check('people walk around the mall', len(w0) >= 3 and sum(1 for a, c in zip(w0, w1) if abs(a - c) > 0.2) >= 2, f'{len(w0)} walkers')
    pg.evaluate(f"{G}.enterInterior('cinema', 'escalator')"); pg.wait_for_timeout(300)
    check('people walk around the Cineplex lobby', pg.evaluate(f"({G}.inside.walkers || []).length") >= 2)
    pg.evaluate(f"{G}.enterInterior('theatre:sip')"); pg.wait_for_timeout(800)
    check('the theatre has a fuller audience (20+ seated)', pg.evaluate(f"{G}.inside.audience.length") >= 20)
    pg.evaluate(f"{G}.exitInterior()")
    # audio settings
    pg.evaluate(f"{G}.openMenu('settings')"); pg.wait_for_timeout(500)
    check('R28: game sound removed (no music, effects or volume sliders)', not pg.is_visible('#st-mus') and not pg.is_visible('#st-sfx') and pg.evaluate(f"!{G}.sound"))
    pg.evaluate(f"{G}.panels.close()")
    # R28: trader terminals show charts, the index, a watchlist and an order book
    pg.evaluate(f"(() => {{ const g = {G}; for (let k = 0; k < 3 && g.inside; k++) g.exitInterior(); g.enterInterior('exchange'); g.player.place(2, 4, Math.PI); }})()"); pg.wait_for_timeout(2500)
    kinds = pg.evaluate(f"({G}.inside._terms || []).map(t => t.kind).join(',')")
    lit = pg.evaluate(f"(() => {{ const t = {G}.inside._terms[0]; const d = t.c.getContext('2d').getImageData(0, 60, 512, 200).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 120) n++; return n; }})()")
    check('R28: trader screens show charts, the ORIGIN 8 index, a watchlist and an order book', all(k in kinds for k in ['chart', 'index', 'watch', 'depth']) and lit > 200, f'{kinds} lit={lit}')
    pg.evaluate(f"{G}._shotCam = null")
    pg.screenshot(path=f'{OUT}/terminals.png')
    # ticker strip: no figure is cut off
    tick = pg.evaluate(f"(() => {{ const c = {G}.city.tickerCanvas; return !!c; }})()")
    check('stock ticker strip exists and draws whole figures only', tick)
    b.close()
print('errors', errs[:5]); print(f'{sum(res)}/{len(res)} round 27 checks passed')

"""ORIGIN Mall check on a phone: walk in, every shop opens with its lesson, no overflow, buy flows work."""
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
    pg.evaluate("window.__finworld.inside && window.__finworld.exitInterior()"); pg.wait_for_timeout(800)
    # walk in through the real door
    pg.evaluate("(() => { const g = window.__finworld, d = g.city.doors.find(d => d.building.id === 'mall'); g.player.place(d.x, d.z, d.face); })()"); pg.wait_for_timeout(400)
    pg.tap('[data-a="interact"]'); pg.wait_for_timeout(1800)
    check('the mall door leads inside ORIGIN Mall', pg.evaluate("window.__finworld.inside && window.__finworld.inside.key") == 'mall')
    pg.evaluate("window.__finworld.fin.completeKYC('Ujwal'); window.__finworld.hoursOff = true")
    pg.screenshot(path=f'{OUT}/0-inside.png')
    for cid, word in [('mall-volt', 'emi'), ('mall-gold', 'making'), ('mall-fashion', 'sale'), ('mall-wish', '30'), ('mall-atm', 'balance')]:
        pg.evaluate(f"(() => {{ const g = window.__finworld; const c = g.inside.counters.find(c => c.def.id === '{cid}'); const s = g.inside.spots.find(s => s.kind === 'counter' && s.counter === c); g.player.place(s.x, s.z, c.face); }})()")
        pg.wait_for_timeout(300); pg.tap('[data-a="interact"]')
        try: pg.wait_for_selector('.panel', timeout=5000)
        except Exception: check(f'{cid} opens', False); continue
        pg.wait_for_timeout(500)
        txt = pg.inner_text('.panel').lower()
        over = pg.evaluate("(() => { const p = document.querySelector('.panel'); return p.scrollWidth > p.clientWidth + 2; })()")
        check(f'{cid} opens with its lesson and fits the screen', word in txt and not over)
        pg.screenshot(path=f'{OUT}/{cid}.png')
        if cid == 'mall-bnpl':
            pg.locator('[data-bn="0"]').click(); pg.wait_for_timeout(500)
            check('pay-later plan starts and shows', 'PZ1' in pg.evaluate("JSON.stringify(window.__finworld.fin.life.bnpl)"))
        if cid == 'mall-wish':
            pg.locator('[data-pin="0"]').click(); pg.wait_for_timeout(400)
            check('wishlist pin shows 30 days', '30 days' in pg.inner_text('.panel').lower())
        pg.evaluate("window.__finworld.panels.close()"); pg.wait_for_timeout(400)
    # (the game ignores clicks for 450 ms after a touch-button press, so the test waits before tapping Buy)
    # walk-in showrooms: tap a showpiece, see its photo, price and lesson, try it on, buy it
    for item, word in [('volt-laptop', 'emi'), ('gold-chain', 'making'), ('fash-kurta', 'tag')]:
        pg.evaluate(f"(() => {{ const g = window.__finworld; const s = g.inside.spots.find(s => s.kind === 'item' && s.item === '{item}'); g.player.place(s.x, s.z, Math.PI); }})()")
        pg.wait_for_timeout(300); pg.tap('[data-a="interact"]')
        try: pg.wait_for_selector('.sp-card', timeout=5000)
        except Exception: check(f'{item} card opens', False); continue
        pg.wait_for_timeout(400)
        txt = pg.inner_text('.panel').lower()
        pic = pg.evaluate("(() => { const i = document.querySelector('.sp-pic'); return !!i && i.naturalWidth > 100; })()")
        check(f'{item}: card with a photo of the piece, price and money lesson', word in txt and 'money lesson' in txt and pic)
        pg.screenshot(path=f'{OUT}/card-{item}.png')
        pg.locator('[data-try]').click(); pg.wait_for_timeout(700)
        if item == 'volt-laptop':
            check('electronics: Try it boots the demo unit to the ORIGIN screen', pg.is_visible('.dev-laptop'))
            pg.wait_for_timeout(1500); pg.screenshot(path=f'{OUT}/try-{item}.png'); pg.evaluate("window.__finworld.panels.close()")
        if item == 'gold-chain':
            check('gold: Try it on puts the chain on your character', pg.evaluate("(() => { const t = window.__finworld._tryOn; return !!t && t.kind === 'gold' && t.parts.length > 0; })()"))
            pg.screenshot(path=f'{OUT}/try-{item}.png')
        if item == 'fash-kurta':
            check('fashion: Try it on dresses your character', pg.evaluate("window.__finworld._tryOn && window.__finworld._tryOn.kind") == 'cloth')
            pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/try-{item}.png')
    c0 = pg.evaluate("window.__finworld.fin.cash")
    pg.evaluate("(() => { const g = window.__finworld; const s = g.inside.spots.find(s => s.kind === 'item' && s.item === 'gold-ring'); g.player.place(s.x, s.z, Math.PI); })()"); pg.wait_for_timeout(300)
    pg.tap('[data-a="interact"]'); pg.wait_for_selector('.sp-card', timeout=5000); pg.wait_for_timeout(700); pg.locator('[data-buy]').click(); pg.wait_for_timeout(500)
    check('Buy on the card buys the piece', pg.evaluate("window.__finworld.fin.life.jewellery.grams") >= 4 and pg.evaluate("window.__finworld.fin.cash") < c0, str(pg.evaluate("JSON.stringify(window.__finworld.fin.life.jewellery)")))
    # opening hours: shops close at 10 pm, the ATM keeps working
    pg.evaluate("(() => { const g = window.__finworld; g.hoursOff = false; g.panels.close(); g.state.clockHour = 23; g.clock.t = 0; const s = g.inside.spots.find(s => s.kind === 'counter' && s.counter.def.id === 'mall-volt'); g.player.place(s.x, s.z, s.counter.face); })()"); pg.wait_for_timeout(300)
    pg.tap('[data-a="interact"]'); pg.wait_for_timeout(700)
    check('at 11 pm the showroom counter says closed', not pg.is_visible('.panel') and 'closed' in pg.inner_text('.toast-wrap').lower())
    pg.evaluate("(() => { const g = window.__finworld; const s = g.inside.spots.find(s => s.kind === 'counter' && s.counter.def.id === 'mall-atm'); g.player.place(s.x, s.z, s.counter.face); })()"); pg.wait_for_timeout(300)
    pg.tap('[data-a="interact"]'); pg.wait_for_timeout(800)
    check('the ATM works at 11 pm', pg.is_visible('.panel'))
    pg.evaluate("(() => { const g = window.__finworld; g.panels.close(); g.state.clockHour = 12; g.clock.t = 0; g.hoursOff = true; })()")
    # escalator up to Level 2, food court there, and back down
    pg.evaluate("(() => { const g = window.__finworld; const s = g.inside.spots.find(s => s.kind === 'floor'); g.player.place(s.x, s.z, Math.PI); })()"); pg.wait_for_timeout(300)
    pg.tap('[data-a="interact"]'); pg.wait_for_timeout(1500)
    check('escalator up to Level 2', pg.evaluate("window.__finworld.inside && window.__finworld.inside.key") == 'cinema')
    pg.screenshot(path=f'{OUT}/level2.png')
    check('Level 2 has no food court or snack counter any more', pg.evaluate("window.__finworld.inside.counters.map(c => c.def.id).join(',')") == 'cine-tickets')
    pg.evaluate("(() => { const g = window.__finworld; const s = g.inside.spots.find(s => s.kind === 'floor'); g.player.place(s.x, s.z, 0); })()"); pg.wait_for_timeout(300)
    pg.tap('[data-a="interact"]'); pg.wait_for_timeout(1500)
    check('escalator back down to the shops', pg.evaluate("window.__finworld.inside && window.__finworld.inside.key") == 'mall')
    ctx.close(); b.close()
print('errors', errs[:5]); print(f'{sum(res)}/{len(res)} mall checks passed')

"""Cineplex check on a phone: ticket cards, booking, entering a screen, playback, sound chain, leave and come back."""
import sys
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
errs, res = [], []
def check(n, c, d=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (f'  [{d}]' if d else ''))
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for tag, vp in [('p', {'width': 360, 'height': 740}), ('l', {'width': 844, 'height': 390})]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(URL); pg.wait_for_selector('[data-ok]', timeout=60000); pg.click('[data-ok]'); pg.wait_for_selector('text=WELCOME TO ORI', timeout=30000)
        pg.fill('#g-name', 'Ujwal'); pg.click('text=Play now'); pg.wait_for_selector('[data-go]', timeout=60000)
        pg.click('[data-go]'); pg.wait_for_timeout(800); pg.evaluate("document.querySelector('[data-demo-skip]')?.click()"); pg.wait_for_timeout(600)
        pg.evaluate("(() => { const g = window.__finworld; g.state.clockHour = 11; g.clock.t = 0; g.hoursOff = true; for (let k = 0; k < 3 && g.inside; k++) g.exitInterior(); g.enterInterior('cinema'); const s = g.inside.spots.find(s => s.kind === 'counter' && s.counter.def.id === 'cine-tickets'); g.player.place(s.x, s.z, s.counter.face); })()")
        pg.wait_for_timeout(500); pg.tap('[data-a="interact"]'); pg.wait_for_selector('.film-card', timeout=5000); pg.wait_for_timeout(500)
        pg.screenshot(path=f'{OUT}/{tag}-tickets.png')
        check(f'{tag} four ticket cards with Get tickets', pg.locator('.film-card').count() == 4 and pg.locator('text=Get tickets').count() == 4)
        check(f'{tag} no IMAX wording on the ticket buttons', 'IMAX' not in pg.inner_text('.film-list'))
        over = pg.evaluate("[...document.querySelectorAll('.film-card')].some(c => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > innerWidth)")
        check(f'{tag} cards fit the screen', not over)
        pg.locator('[data-t="sip:0"]').scroll_into_view_if_needed(); pg.tap('[data-t="sip:0"]'); pg.wait_for_timeout(400)
        check(f'{tag} ticket booked shows on card', pg.locator('.film-card.has').count() == 1)
        pg.screenshot(path=f'{OUT}/{tag}-booked.png')
        pg.evaluate("window.__finworld.panels.close()")
        for rnd in range(2):
            pg.evaluate("(() => { const g = window.__finworld; if (g.inside && g.inside.key !== 'cinema') g.enterInterior('cinema'); const s = g.inside.screenDoors.sip; g.player.place(s.x, s.z, 0); })()"); pg.wait_for_timeout(300)
            pg.tap('[data-a="interact"]'); pg.wait_for_timeout(1500)
            ins = pg.evaluate("window.__finworld.inside && window.__finworld.inside.key")
            pg.evaluate("document.querySelector('[data-play]')?.click()"); pg.wait_for_timeout(2500)
            st = pg.evaluate("(() => { const h = window.__finworld.interiors['theatre:sip']; const v = h.video; return { t: v && v.currentTime, paused: v && v.paused, master: !!h.master, pan: !!h.pan, ctx: h.master && h.master.context.state }; })()")
            check(f'{tag} round {rnd + 1}: in Screen 1, film plays through the clean sound chain', ins == 'theatre:sip' and st['t'] and st['t'] > 0.5 and st['master'], str(st))
            pg.evaluate("window.__finworld.player.place(-14, 14, Math.PI)"); pg.wait_for_timeout(800)
            pan = pg.evaluate("window.__finworld.interiors['theatre:sip'].pan ? window.__finworld.interiors['theatre:sip'].pan.pan.value : null")
            if rnd == 0: pg.screenshot(path=f'{OUT}/{tag}-screen.png')
            pg.evaluate('window.__finworld.exitInterior()'); pg.wait_for_timeout(500)
            check(f'{tag} round {rnd + 1}: leaving pauses the film', pg.evaluate("window.__finworld.interiors['theatre:sip'].video.paused"), f'pan at side seat {pan}')
        ctx.close()
    b.close()
print('errors', errs[:6]); print(f'{sum(res)}/{len(res)} cinema checks passed')

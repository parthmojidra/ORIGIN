"""Screenshots of the portfolio dashboard and phone on phone-sized screens (portrait and landscape)."""
import sys
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
SEED = """(() => { const g = window.__finworld, f = g.fin; g.state.clockHour = 11;
  for (const [c,a] of [['FWIF',80000],['FWMC',40000]]) try { f.buyFund(c, a); } catch(e) {}
  for (const [c,q] of [['AFT',20],['STR',12],['FWGOLD',60]]) try { f.buyShares(c, q); } catch(e) {}
  try { f.openFD(200000, 12); f.openRD(5000, 12); f.takeLoan(300000, 36); f.depositPPF(50000); } catch(e) { console.log('x', e.message); }
  try { const c = (f.market?.stocks || g.market?.stocks || [])[0]; } catch(e) {}
  f.advance(40); })()"""
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for tag, vp in [('p', {'width': 390, 'height': 844}), ('s', {'width': 360, 'height': 740}), ('l', {'width': 844, 'height': 390})]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_selector('[data-ok]', timeout=60000); pg.click('[data-ok]'); pg.wait_for_selector('text=WELCOME TO ORI', timeout=30000)
        pg.fill('#g-name', 'Ujwal Tester'); pg.click('text=Play now'); pg.wait_for_selector('[data-go]', timeout=60000)
        pg.click('[data-go]'); pg.wait_for_timeout(800); pg.evaluate("document.querySelector('[data-demo-skip]')?.click()"); pg.wait_for_timeout(800)
        pg.evaluate(SEED); pg.wait_for_timeout(300)
        pg.evaluate("window.__finworld.openPortfolio()"); pg.wait_for_selector('text=My Portfolio'); pg.wait_for_timeout(300)
        for i in range(4):
            pg.evaluate(f"document.querySelectorAll('.menu-tabs [data-t]')[{i}].click()"); pg.wait_for_timeout(250)
            pg.screenshot(path=f'{OUT}/{tag}-pf{i}.png')
            ov = pg.evaluate("(() => { const p = document.querySelector('.panel'); return [p.scrollWidth > p.clientWidth + 1, document.documentElement.scrollWidth > innerWidth]; })()")
            print(tag, i, 'overflow', ov)
        pg.evaluate("window.__finworld.panels.close()"); pg.wait_for_timeout(200)
        pg.keyboard.press('t'); pg.wait_for_timeout(400); pg.screenshot(path=f'{OUT}/{tag}-phone.png')
        pg.evaluate("document.querySelector('[data-app=\"badges\"]')?.click()"); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/{tag}-badges.png')
        ctx.close()
    b.close()
print('errors', errs[:5])

# Bug sweep: opens every building, every counter and each of its service tabs, every action spot, every phone app,
# the menu panels, on a desktop and a phone screen. Collects page errors, console errors, bad text (NaN, undefined,
# Infinity), empty panels, panels wider than the screen, and HUD boxes overlapping each other.
# Usage: python3 tests/sweep.py http://localhost:8765/index.html /tmp/sweep
import sys, os, json, re
from playwright.sync_api import sync_playwright

URL, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
issues = []
def bad(where, what): issues.append(f'{where}: {what}')

BAD_TEXT = re.compile(r'\bNaN\b|\bundefined\b|\bInfinity\b|\[object Object\]|₹-0\b')

def run(p, label, vp, touch):
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport=vp, has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: bad(f'{label} pageerror', str(e)[:200]))
    pg.on('console', lambda m: bad(f'{label} console.{m.type}', m.text[:200]) if m.type in ('error', 'warning') and '/api/' not in m.text and '404' not in m.text else None)
    pg.goto(URL); pg.wait_for_selector('text=Play now', timeout=60000)
    pg.fill('#g-name', 'Sweep'); pg.click('text=Play now'); pg.wait_for_selector('[data-go]', timeout=60000); pg.click('[data-go]')
    pg.wait_for_timeout(800); pg.evaluate("document.querySelector('[data-demo-skip]')?.click()"); pg.wait_for_timeout(600)
    pg.evaluate("document.querySelectorAll('.tutorial').forEach(e=>e.remove()); window.__finworld._applySettings({graphics:'low'})")
    W, H = vp['width'], vp['height']

    def check_panel(where):
        info = pg.evaluate("""(() => { const p = document.querySelector('.panel'); if (!p) return null; const r = p.getBoundingClientRect();
            return { text: p.innerText, w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
              wide: [...p.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 2 || b.left < -2) && getComputedStyle(e).position !== 'fixed' && !e.closest('.tbl-wrap,.board-wrap,[data-scroll],.menu-tabs'); }).slice(0, 3).map(e => e.className || e.tagName) }; })()""")
        if info is None: bad(where, 'no panel opened'); return
        t = info['text'].strip()
        if len(t) < 15: bad(where, f'panel nearly empty: {t!r}')
        m = BAD_TEXT.search(t)
        if m: i = m.start(); bad(where, f'bad text "{m.group(0)}" in: ...{t[max(0, i - 60):i + 40]!r}')
        if 'Unavailable.' in t: bad(where, 'service unavailable')
        if info['right'] > W + 2 or info['left'] < -2: bad(where, f'panel off screen ({info["left"]:.0f}..{info["right"]:.0f} of {W})')
        if info['wide']: bad(where, f'content wider than screen: {info["wide"]}')

    def close():
        pg.evaluate("(()=>{const g=window.__finworld; g.dialogue.close(); g.panels.close(); g.phone?.close?.(); document.activeElement?.blur?.();})()"); pg.wait_for_timeout(120)

    interiors = pg.evaluate("Object.keys(window.__finworld.interiors).length ? null : null") or pg.evaluate("(()=>{ return window.__finworldInteriors || null; })()")
    keys = pg.evaluate("(()=>{ const g = window.__finworld; return ['home','tower','bank','exchange','calc','cinema'].filter(k => { try { g.exitInterior(); g.enterInterior(k); return true; } catch (e) { return false; } }); })()")
    for key in keys:
        spots = pg.evaluate(f"""(()=>{{ const g=window.__finworld; g.exitInterior(); g.enterInterior('{key}'); return g.inside.spots.map((s,i)=>({{i, kind:s.kind, id:s.counter?.def.id||s.id||s.label, tabs:s.counter?.def.services?.length||0}})); }})()""")
        for s in spots:
            if s['kind'] in ('exit', 'theatre'): continue
            where = f'{label} {key}/{s["kind"]}:{s["id"]}'
            pg.evaluate(f"""(()=>{{ const g=window.__finworld; if (!g.inside||g.inside.key!=='{key}') {{ g.exitInterior(); g.enterInterior('{key}'); }} const s=g.inside.spots[{s['i']}]; g.player.place(s.x, s.z, s.counter?.face ?? 0); g._interact({{kind:'spot', spot:s}}); }})()""")
            pg.wait_for_timeout(250)
            if s['kind'] == 'counter':
                n = pg.evaluate("document.querySelectorAll('.panel [data-tabs] [data-t]').length")
                for t in range(max(1, n)):
                    if n: pg.evaluate(f"document.querySelectorAll('.panel [data-tabs] [data-t]')[{t}]?.click()"); pg.wait_for_timeout(200)
                    check_panel(f'{where} tab{t}')
                pg.screenshot(path=f'{OUT}/{label}-{key}-{s["id"]}.png') if s['id'] in ('fintech', 'trading', 'bank-deposits', 'sip-desk', 'job-centre') else None
            else:
                has = pg.evaluate("!!document.querySelector('.panel, .dlg, .phone')")
                if not has: bad(where, 'nothing opened')
            close()

    # phone apps
    apps = pg.evaluate("[...document.querySelectorAll('[data-app]')].map(b=>b.dataset.app)") or ['map', 'wallet', 'badges', 'messages', 'contacts', 'avatar']
    for app in ['map', 'wallet', 'badges', 'messages', 'contacts', 'avatar', 'portfolio', 'news', 'settings']:
        ok = pg.evaluate(f"(()=>{{ try {{ window.__finworld.openPhone('{app}'); return true; }} catch(e) {{ return String(e); }} }})()")
        pg.wait_for_timeout(250)
        if ok is not True: bad(f'{label} phone/{app}', ok); continue
        t = pg.evaluate("document.querySelector('.phone')?.innerText || ''")
        m = BAD_TEXT.search(t)
        if m: bad(f'{label} phone/{app}', f'bad text {m.group(0)}')
        if len(t.strip()) < 15: bad(f'{label} phone/{app}', 'empty')
        close()

    # menu and portfolio panels
    for js in ["window.__finworld.panels.portfolio?.(window.__finworld.fin)", "window.__finworld.openMenu?.()", "window.__finworld.panels.map?.()"]:
        try:
            pg.evaluate(f"(()=>{{ try {{ {js}; }} catch(e) {{ console.error('sweep', e.message); }} }})()"); pg.wait_for_timeout(250)
        except Exception as e: bad(label, f'{js}: {e}')
        close()

    # outdoors: HUD overlaps
    pg.evaluate("(()=>{const g=window.__finworld; g.exitInterior(); g.player.place(25,25,0);})()"); pg.wait_for_timeout(800)
    pg.screenshot(path=f'{OUT}/{label}-city.png')
    ov = pg.evaluate("""(() => { const els = [...document.querySelectorAll('#hud-root > *, .hud-left > *, .hud-right > *, .mission-card, .minimap, .touch-pad, .touch-btns, .hud-top > *')]
        .filter(e => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 4 && r.height > 4; });
      const out = []; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
        const r = a.getBoundingClientRect(), q = b.getBoundingClientRect(); const x = Math.min(r.right, q.right) - Math.max(r.left, q.left), y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        if (x > 6 && y > 6) out.push(`${a.className || a.id} x ${b.className || b.id} (${Math.round(x)}x${Math.round(y)})`); } return out.slice(0, 8); })()""")
    for o in ov: bad(f'{label} HUD overlap', o)
    offs = pg.evaluate("[...document.querySelectorAll('#hud-root *')].filter(e=>{const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return s.display!=='none' && r.width>0 && (r.right>innerWidth+2||r.bottom>innerHeight+2||r.left<-2);}).slice(0,5).map(e=>e.className||e.tagName)")
    for o in offs: bad(f'{label} HUD off screen', o)
    b.close()

with sync_playwright() as p:
    run(p, 'desktop', {'width': 1280, 'height': 760}, False)
    run(p, 'phone', {'width': 390, 'height': 844}, True)
    run(p, 'phone-land', {'width': 844, 'height': 390}, True)

uniq = list(dict.fromkeys(issues))
open(os.path.join(OUT, 'issues.txt'), 'w').write('\n'.join(uniq))
print(len(uniq), 'issues'); print('\n'.join(uniq[:120]))

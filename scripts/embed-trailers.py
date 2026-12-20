"""Build the all-in-one Origin file: dist/index.html with every trailer in public/trailers embedded as base64.
Usage: npm run build && python3 scripts/embed-trailers.py   ->  dist/origin-all-in-one.html"""
import base64, glob, os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
html = open(os.path.join(root, 'dist', 'index.html'), encoding='utf-8').read()
tags = []
for f in sorted(glob.glob(os.path.join(root, 'public', 'trailers', '*.mp4'))):
    fid = os.path.splitext(os.path.basename(f))[0]
    tags.append(f'<script type="text/plain" id="clip-{fid}">' + base64.b64encode(open(f, 'rb').read()).decode('ascii') + '</script>')
    print('embedded', fid, os.path.getsize(f) // 1024, 'KB')
# Start the game as soon as its own code has arrived: move the game script out of <head> to just before the films
# and mark it async. A module in <head> only runs after the whole page (about 10 MB with the films) has been read.
m0 = html.find('<script type="module" crossorigin>'); m1 = html.find('</script>', m0) + len('</script>')
if m0 >= 0:
    game_js = html[m0:m1].replace('<script type="module" crossorigin>', '<script type="module" async>', 1)
    html = html[:m0] + html[m1:]
    i = html.rfind('</body>'); html = html[:i] + game_js + '\n' + html[i:]
i = html.rfind('</body>')
out = html[:i] + '\n'.join(tags) + html[i:] if i >= 0 else html + '\n'.join(tags)
dst = os.path.join(root, 'dist', 'origin-all-in-one.html')
open(dst, 'w', encoding='utf-8').write(out)
print(dst, os.path.getsize(dst) // (1024 * 1024), 'MB')

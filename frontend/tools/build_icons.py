"""Regenerates EVERY app icon from resources/icon-round-source.png (the original round logo).
    python3 tools/build_icons.py        (needs: pip install pillow numpy scipy)
Result: full-bleed icons (blue/orange edges out to every corner, mail glyph centred, no white anywhere) for the web app,
PWA manifest, Android adaptive + legacy launcher icons and iOS. Then run `npm run mobile:sync:android` to copy them into android/."""
import subprocess, sys, os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
SRC = P('resources', 'icon-round-source.png')
def master(out, disc): subprocess.check_call([sys.executable, P('tools', 'make_icon.py'), SRC, out, str(disc)], stdout=subprocess.DEVNULL)
tmp_web, tmp_and = P('resources', '.master-web.png'), P('resources', '.master-android.png')
master(tmp_web, 0.76)      # web / iOS / PWA (maskable safe zone = central 80%)
master(tmp_and, 0.66)      # Android adaptive: launcher shows only the central 66% of the 108dp layer, so keep the glyph smaller
web, andr = Image.open(tmp_web).convert('RGB'), Image.open(tmp_and).convert('RGB')
def rounded(im, frac):  # rounded square with transparent corners
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=int(im.width * frac), fill=255)
    o = im.convert('RGBA'); o.putalpha(m); return o
def circle(im):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).ellipse((0, 0, im.width - 1, im.height - 1), fill=255)
    o = im.convert('RGBA'); o.putalpha(m); return o
R = lambda im, n: im.resize((n, n), Image.LANCZOS)
# web + pwa (opaque full-bleed squares; 'any' and 'maskable' can safely be the same artwork)
for n, f in [(512, 'icon-512.png'), (192, 'icon-192.png'), (512, 'icon-maskable-512.png'), (180, 'apple-touch-icon.png')]: R(web, n).save(P('public', f))
rounded(R(web, 128), 0.22).save(P('public', 'favicon.png'))
web.save(P('resources', 'icon.png')); R(web, 1024).save(P('resources', 'ios', 'AppIcon-512@2x.png'))
# android
for d, legacy, fg in [('mdpi', 48, 108), ('hdpi', 72, 162), ('xhdpi', 96, 216), ('xxhdpi', 144, 324), ('xxxhdpi', 192, 432)]:
    base = P('resources', 'android', 'res', f'mipmap-{d}')
    R(andr, fg).save(os.path.join(base, 'ic_launcher_foreground.png'))                   # full-bleed 108dp layer, opaque
    rounded(R(web, legacy * 4), 0.22).resize((legacy, legacy), Image.LANCZOS).save(os.path.join(base, 'ic_launcher.png'))
    circle(R(web, legacy * 4)).resize((legacy, legacy), Image.LANCZOS).save(os.path.join(base, 'ic_launcher_round.png'))
open(P('resources', 'android', 'res', 'values', 'ic_launcher_background.xml'), 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1B0F8A</color>\n</resources>\n')
os.remove(tmp_web); os.remove(tmp_and); print('icons rebuilt')

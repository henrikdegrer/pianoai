# Engraves the test pages with LilyPond and makes some of them look like photos taken by hand: python make.py <folder>
import math, pathlib, random, shutil, subprocess, sys
import lilypond, numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)

def photo(im, seed, tilt, shade, blur, slant=.06, noise=7):
    """A page on a table: tilted, not quite from above, with a shadow, a little soft and grainy."""
    pick = random.Random(seed); grain = np.random.default_rng(seed)
    w, h = im.size; W, H = int(w * 1.18), int(h * 1.12)
    table = np.zeros((H, W, 3), np.float32) + np.array([96, 72, 52], np.float32) + grain.normal(0, 6, (H, 1, 1)) + grain.normal(0, 3, (H, W, 1))
    off = lambda: pick.uniform(-slant, slant)
    corners = [(W * .09 + off() * w * .5, H * .05 + off() * h * .3), (W * .91 + off() * w * .5, H * .05 + off() * h * .3), (W * .91 + off() * w * .3, H * .95 + off() * h * .3), (W * .09 + off() * w * .3, H * .95 + off() * h * .3)]
    a = math.radians(pick.choice([-1, 1]) * tilt); cx, cy = W / 2, H / 2
    corners = [((x - cx) * math.cos(a) - (y - cy) * math.sin(a) + cx, (x - cx) * math.sin(a) + (y - cy) * math.cos(a) + cy) for x, y in corners]
    rows = []
    for (X, Y), (x, y) in zip(corners, [(0, 0), (w, 0), (w, h), (0, h)]):
        rows += [[X, Y, 1, 0, 0, 0, -x * X, -x * Y], [0, 0, 0, X, Y, 1, -y * X, -y * Y]]
    turn = np.linalg.solve(np.array(rows), np.array([v for s in [(0, 0), (w, 0), (w, h), (0, h)] for v in s]))
    page = np.asarray(im.transform((W, H), Image.PERSPECTIVE, turn, Image.BICUBIC, fillcolor=(255, 255, 255)), np.float32)
    mask = np.asarray(Image.new('L', (w, h), 255).transform((W, H), Image.PERSPECTIVE, turn, Image.BICUBIC, fillcolor=0), np.float32)[..., None] / 255
    out = table * (1 - mask) + page * np.array([.97, .95, .88]) * mask
    yy, xx = np.mgrid[0:H, 0:W]
    out *= (1 - shade * (1 / (1 + np.exp(-((xx / W) * 3 - (yy / H) * 1.5 - 1.3) * 4))) * .8)[..., None]
    out += grain.normal(0, noise, out.shape)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))

for page in sorted((HERE / 'pages').glob('*.ly')):
    subprocess.run([str(lilypond.executable()), '-s', '--png', '-dresolution=205', '-o', str(OUT / page.stem), str(page)], check=True)
if shutil.which('node'):
    # The page with words is a web page. Playwright takes its picture.
    script = "const { chromium } = require('playwright'); (async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1700, height: 2404 } }); await p.goto('file://' + process.argv[1]); await p.screenshot({ path: process.argv[2] }); await b.close(); })();"
    subprocess.run(['node', '-e', script, str((HERE / 'pages/words.html').resolve()), str((OUT / 'words.png').resolve())], check=True)

LOOK = {'carol': (21, 2.5, .4, .7), 'voice': (44, 3, .5, .8), 'words': (66, 2, .4, .8), 'cut': (55, 1, .3, 1.3)}
for name, look in LOOK.items():
    file = OUT / f'{name}.png'
    if not file.exists(): continue
    im = Image.open(file).convert('RGB')
    if name == 'cut': im = im.crop((0, 0, 1490, 1200))
    im = photo(im, *look, slant=.02 if name == 'cut' else .06)
    if name == 'cut': im = im.crop((0, 0, int(im.width * .905), im.height))
    im.save(file)
print(*sorted(file.name for file in OUT.iterdir()))

"""Builds a full-bleed Send ME/U icon master from the round logo: the disc stays in the middle and its own
blue / orange rim colours are extended outwards (by angle) to every edge and corner, so there is no white anywhere."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates

SRC, OUT = sys.argv[1], sys.argv[2]
N = 1024
DISC = float(sys.argv[3]) if len(sys.argv) > 3 else 0.80     # disc diameter as a share of the canvas (keeps glyph inside Android's safe zone)
a = np.array(Image.open(SRC).convert('RGBA')).astype(np.float32)
H, W = a.shape[:2]
ys, xs = np.where(a[..., 3] > 128)
cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
r = ((xs.max() - xs.min()) + (ys.max() - ys.min())) / 4
# flatten onto the disc's own dark centre colour so transparent AA pixels never bring in white/black
premult = a[..., :3] * (a[..., 3:4] / 255)

s = DISC * N / (2 * r)                       # source -> master scale
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
dx, dy = xx - N / 2 + 0.5, yy - N / 2 + 0.5
d = np.hypot(dx, dy) / s                     # distance in SOURCE pixels
th = np.arctan2(dy, dx)

def sample(dist, theta):
    sx = cx + dist * np.cos(theta); sy = cy + dist * np.sin(theta)
    return np.stack([map_coordinates(premult[..., c], [sy, sx], order=1, mode='nearest') for c in range(3)], -1)

# colour of the rim by angle, taken just inside the bevel and smoothed around the circle
K = 1440
ang = np.linspace(-np.pi, np.pi, K, endpoint=False)
prof = np.zeros((K, 3), np.float32)
for rr in np.linspace(0.76, 0.86, 6):
    prof += sample(np.full(K, rr * r), ang)
prof /= 6
# the glass highlight on the rim is pale pink/white; remove that whiteness so corners stay pure blue / orange
prof -= np.clip(prof.min(-1, keepdims=True) - 60, 0, None) * 0.85
prof = gaussian_filter1d(prof, sigma=K / 60, axis=0, mode='wrap')   # smooth, no streaks
ext = np.stack([np.interp(th.ravel(), np.r_[ang, np.pi], np.r_[prof[:, c], prof[0, c]]) for c in range(3)], -1).reshape(N, N, 3)

# outside the disc the colour should still glow toward the corners: soft vignette from rim colour to a deeper tone of itself
# keep the corners vivid (no darkening): lift saturation a little so orange/blue stay clean instead of going brown
g = ext.mean(-1, keepdims=True)
ext = np.clip(g + (ext - g) * 1.18, 0, 255)
ext = np.stack([gaussian_filter(ext[..., c], 6) for c in range(3)], -1)

inner = sample(np.minimum(d, r * 0.995), th)                          # the real logo
t = np.clip((d / r - 0.45) / 0.38, 0, 1)[..., None]; t = t * t * (3 - 2 * t)   # seamless cross-fade 0.45r -> 0.83r
img = inner * (1 - t) + ext * t

# crisp glyph layer: lift the white mail + speed lines out of the source and lay them on top (with a soft shadow), so the
# cross-fade above can never blur or tint them.
mn = np.minimum(np.minimum(inner[..., 0], inner[..., 1]), inner[..., 2])
gm = np.clip((mn - 175) / 55, 0, 1) * (d < r * 0.80)
gm = gaussian_filter(gm, 0.6)
sh = np.roll(gaussian_filter(gm, 14), 9, axis=0) * 0.38
img = img * (1 - sh[..., None])
img = img * (1 - gm[..., None]) + inner * gm[..., None]
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(OUT)
print('disc centre', cx, cy, 'r', r, 'scale', round(s, 3))

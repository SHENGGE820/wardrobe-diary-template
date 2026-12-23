# One tee in three sizes on one man at three weights, drawn from the template's
# own art. body.json (body.py) says how the body changes with weight; the size
# chart says how big the tee is. Two drawn figures are used: "regular" stands for
# 72 kg, "full" for 95 kg (its trunk is within 6% of Anny's); a weight starts from
# the nearer one and is warped the rest of the way.
#   python grid.py <body.json> <out.png> [folder for full-size cells]
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter1d

here = Path(__file__).resolve().parent
layers = here.parent / "layered" / "layers"
raw = here.parent / "layered" / "raw"
data = json.load(open(sys.argv[1]))
out = Path(sys.argv[2])
H_CM = data["height"]
SEX = "f" if data.get("fixed", {}).get("gender") else "m"
WEIGHTS = list(data["bodies"])
# CACO M1HH001 washed wide tee, cm, https://www.caco.com.tw/product/M1HH001/09
SIZES = {
    "M": dict(shoulder=55, chest=56, sleeve=21.5, length=71),
    "L": dict(shoulder=58, chest=59, sleeve=23, length=74),
    "XL": dict(shoulder=61, chest=62, sleeve=24.5, length=77),
}
PAPER = (226, 219, 207)
W, H = 1024, 1536


def rgba(path):
    a = np.array(Image.open(path).convert("RGBA")).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]
    return a


def over(dst, src):
    return src + dst * (1 - src[..., 3:])


# rows and columns of the joints in the drawn man and woman. ARM: a strip whose middle lies
# outside these columns is an arm; FACE: rows between which jaw and neck start to follow the weight
PLACE = dict(
    m=dict(CX=510.5, ARM=(355, 668), SHOULDER=300, ELBOW=545, WRIST=742, HAND=775, WAIST=610, REACH=860, WRISTS=(670, 750), HEAVY=83.5, SHADE=1.0,
           FACE=([0, 130, 175, 205, 232, 262], [0, 0.1, 0.5, 0.75, 1, 1])),
    f=dict(CX=511.0, ARM=(395, 627), SHOULDER=300, ELBOW=522, WRIST=714, HAND=745, WAIST=560, REACH=800, WRISTS=(695, 735), HEAVY=61.5, SHADE=0.3,
           FACE=([0, 208, 218, 236, 252, 262], [0, 0, 0.15, 0.6, 1, 1])),
)[SEX]
CX = PLACE["CX"]
SHOULDER, ARM_ROWS = PLACE["SHOULDER"], [PLACE["SHOULDER"], PLACE["ELBOW"], PLACE["WRIST"]]
rows = np.arange(H)
yy, xx = np.mgrid[0:H, 0:W]
# where things are in each drawing: armpit row, trunk side above it, crotch, and the
# tee's neck points, shoulder seams, sleeve hems, side seams, collar and bottom hem
REGULAR = dict(
    kind="regular", kg="72", ARMPIT=446, INNER=(386, 635), CROTCH=786,
    NECK_Y=243, ARMHOLE_Y=400, HEM_Y=737, CUT_Y=505,
    SEAM={-1: (320, 340), 1: (700, 340)}, NECK={-1: (452, 243), 1: (568, 243)},
    HEM_OUT={-1: (262, 501), 1: (754, 501)}, HEM_IN={-1: (367, 537), 1: (652, 537)}, TUCK={-1: [], 1: []},
    SIDE={-1: [(371, 400), (375, 450), (378, 500), (372, 540), (369, 588), (366, 636), (360, 684), (357, 737)],
          1: [(640, 400), (637, 450), (636, 500), (645, 540), (648, 588), (651, 636), (657, 684), (660, 737)]},
    COLLAR=((510, 282), (480, 276), (540, 276), (460, 262), (560, 262)), HEM_MID=733,
    HEM=((400, 741), (455, 736), (510, 732), (565, 736), (620, 740)), HEM_BOW=1.0,
    # rows: outside the trousers from here on; along the middle; where the sleeve hem can be; ends of the two seam masks. cm around the sleeve opening
    OVER=625, MIDDLE=(345, 400, 480, 560, 640, 700), SEEK=(450, 640), SEAMS=(575, 560), CUFF=44)
FULL = dict(
    kind="full", kg="95", ARMPIT=450, INNER=(372, 648), CROTCH=800,
    NECK_Y=238, ARMHOLE_Y=400, HEM_Y=740, CUT_Y=497,
    SEAM={-1: (308, 328), 1: (715, 328)}, NECK={-1: (446, 238), 1: (577, 238)},
    HEM_OUT={-1: (243, 478), 1: (769, 478)}, HEM_IN={-1: (351, 522), 1: (667, 520)},
    TUCK={-1: [(371, 490), (362, 503)], 1: [(645, 488), (656, 505)]},
    SIDE={-1: [(366, 400), (370, 440), (374, 468), (364, 512), (366, 545), (361, 580), (359, 615), (350, 645), (346, 685), (340, 740)],
          1: [(655, 400), (650, 440), (646, 468), (653, 512), (653, 545), (653, 580), (664, 615), (665, 645), (675, 685), (681, 740)]},
    COLLAR=((510, 277), (480, 273), (540, 273), (462, 261), (560, 261)), HEM_MID=752,
    HEM=((400, 746), (455, 750), (510, 752), (565, 750), (620, 745)), HEM_BOW=0.5,
    OVER=625, MIDDLE=(345, 400, 480, 560, 640, 700), SEEK=(450, 640), SEAMS=(575, 560), CUFF=44)

if SEX == "f":  # the drawn women: regular stands for 48 kg, full for 66 kg at 160 cm
    REGULAR = dict(kind="regular", kg="48", ARMPIT=432, INNER=(408, 616), CROTCH=742, NECK_Y=250, NECK={-1: (459, 250), 1: (566, 250)}, COLLAR=((512, 272),))
    FULL = dict(kind="full", kg="66", ARMPIT=452, INNER=(404, 621), CROTCH=742, NECK_Y=244, NECK={-1: (452, 244), 1: (573, 244)}, COLLAR=((510, 272),))
    # lativ 76521 women's cotton crew-neck tee, https://www.lativ.com.tw/product/765211610
    SIZES = {
        "S": dict(shoulder=36, chest=43, sleeve=16, length=58),
        "M": dict(shoulder=37, chest=45.5, sleeve=16, length=60),
        "L": dict(shoulder=38.5, chest=48.5, sleeve=17, length=62),
        "XL": dict(shoulder=40, chest=51.5, sleeve=18, length=64.5),
    }
# Garment 44, the fitted women's tee. It is drawn close to the body, so shoulder, sleeve and sides
# start from the drawing (DRAWN: the size it stands for) and only add what size and weight change.
# The sides below the sleeve are read from the drawing at the rows in SIDES. BUST: how far the
# drawn vest reaches under the arms, which the tee has to cover.
TEE_F = dict(
    regular=dict(DRAWN="S", BUST={-1: 402, 1: 624}, NECK_Y=250, NECK={-1: (452, 250), 1: (574, 250)}, SEAM={-1: (386, 275), 1: (638, 275)}, ARMHOLE_Y=385, HEM_Y=645, CUT_Y=418,
                 HEM_OUT={-1: (337, 383), 1: (690, 382)}, HEM_IN={-1: (404, 408), 1: (621, 408)}, TUCK={-1: [], 1: []},
                 UNDER={-1: [(404, 385), (404, 397), (405, 408)], 1: [(621, 385), (621, 397), (620, 408)]}, SIDES=(418, 440, 470, 500, 528, 555, 590, 620, 645),
                 COLLAR=((513, 303), (480, 293), (546, 293), (463, 270), (563, 270)), HEM_MID=661, HEM=((420, 654), (465, 660), (512, 661), (560, 660), (606, 653)), HEM_BOW=1.0,
                 OVER=535, MIDDLE=(340, 380, 430, 490, 550, 610), SEEK=(320, 560), SEAMS=(440, 432), CUFF=30),
    full=dict(DRAWN="L", BUST={-1: 394, 1: 631}, NECK_Y=244, NECK={-1: (446, 244), 1: (579, 244)}, SEAM={-1: (385, 272), 1: (637, 272)}, ARMHOLE_Y=385, HEM_Y=668, CUT_Y=424,
              HEM_OUT={-1: (319, 389), 1: (702, 389)}, HEM_IN={-1: (394, 413), 1: (629, 413)}, TUCK={-1: [], 1: []},
              UNDER={-1: [(394, 385), (394, 400), (396, 412)], 1: [(629, 385), (629, 400), (627, 412)]}, SIDES=(423, 450, 480, 510, 540, 570, 605, 640, 668),
              COLLAR=((512, 299), (480, 290), (546, 290), (459, 266), (567, 266)), HEM_MID=688, HEM=((410, 680), (460, 686), (512, 688), (564, 686), (615, 679)), HEM_BOW=1.0,
              OVER=535, MIDDLE=(340, 380, 430, 490, 550, 620), SEEK=(320, 560), SEAMS=(446, 438), CUFF=33),
)


def runs(row):
    d = np.flatnonzero(np.diff(np.r_[0, row.astype(int), 0]))
    return [(d[i], d[i + 1]) for i in range(0, len(d), 2) if d[i + 1] - d[i] > 3]


def shade_of(kind, name):
    """Typical colour of a drawn garment."""
    t = rgba(layers / kind / SEX / (name + ".png"))
    return np.median(t[t[..., 3] > 0.98][:, :3], axis=0)


def fill(a):
    ok = np.isfinite(a)
    return np.interp(rows, rows[ok], a[ok])


def clean_tee(kind):
    """The cut-out layers carry slivers of the drawing they came from; take those off."""
    t = rgba(layers / kind / "m" / "0.png")
    if kind == "regular":
        t[(xx < 368) & (yy < 560) & (yy > 501 + (xx - 262) * 0.343)] = 0
        t[(xx > 651) & (yy < 560) & (yy > 501 + (754 - xx) * 0.353)] = 0
        t[(yy < 246) & ((xx < 455) | (xx > 565))] = 0
    else:
        t[(xx < 352) & (yy < 620) & (yy > 477 + (xx - 243) * 0.407)] = 0
        t[(xx > 667) & (yy < 620) & (yy > 477 + (769 - xx) * 0.412)] = 0
        t[(xx < 359) & (yy > 523) & (yy < 575)] = 0
        t[(yy < 239) & (xx > 440) & (xx < 582)] = 0
        # a piece of the hem is missing on the right: use the left corner, mirrored
        x0, x1, y0, y1 = 606, 690, 700, 756
        mix = np.zeros((H, W), np.float32)
        mix[714:, 625:] = 1
        mix = cv2.GaussianBlur(mix, (0, 0), 3)[y0:y1, x0:x1, None]
        flip = t[y0 + 4:y1 + 4, 1021 - x1 + 1:1021 - x0 + 1][:, ::-1]
        t[y0:y1, x0:x1] = t[y0:y1, x0:x1] * (1 - mix) + flip * mix
        a = (t[..., 3] > 0.5).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)))
        t *= (lab == 1 + np.argmax(st[1:, 4]))[..., None]
        # this layer was cut in coarse steps: redraw its outline smoothly
        blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
        spread = blur(t, 2.5)
        col = np.where(t[..., 3:] > 0.95, t[..., :3], spread[..., :3] / np.maximum(spread[..., 3:], 1e-3))
        a = np.clip((blur((t[..., 3] > 0.5).astype(np.float32), 2.6) - 0.5) * 3.2 + 0.5, 0, 1)[..., None]
        # bright specks where sleeve and body meet: bring them down to the shade around them
        seam = np.zeros((H, W), np.uint8)
        for side in (-1, 1):
            path = [*FULL["SIDE"][side][1:3], *FULL["TUCK"][side], FULL["HEM_IN"][side]]
            cv2.polylines(seam, [np.int32(path)], False, 1, 9)
        seam[: 488] = 0
        seam[518:] = 0
        seam = blur(seam.astype(np.float32), 1.2)[..., None]
        col = col * (1 - seam) + np.minimum(col, blur(np.minimum(col, blur(col, 5)), 3)) * seam
        # and it is the same white tee as on the other figure, so give it the same white
        ref = rgba(layers / "regular" / "m" / "0.png")
        tone = lambda v: np.median(v[300:600, 440:580].reshape(-1, 4)[:, :3], axis=0)
        t = np.dstack([np.clip(col * tone(ref) / tone(t), 0, 1) * a, a]).astype(np.float32)
    edge = cv2.erode(cv2.GaussianBlur(t[..., 3], (0, 0), 1.1), np.ones((2, 2)))
    t *= np.where(t[..., 3:] > 0, np.clip(edge[..., None] * 1.15, 0, 1) / np.maximum(t[..., 3:], 1e-3), 0)
    return np.clip(t, 0, 1).astype(np.float32)


def clean_tee_f(kind):
    """The same for garment 44: only its largest piece, without skin, with a smooth outline."""
    t = rgba(layers / kind / "f" / "44.png")
    col = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    skin = (col[..., 0] - col[..., 2] > 0.17) & ((yy < 330) | (np.abs(xx - CX) > 95))
    a = ((t[..., 3] > 0.5) & ~skin).astype(np.uint8)
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    _, lab, st, _ = cv2.connectedComponentsWithStats(a)
    a = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    n, holes, st, _ = cv2.connectedComponentsWithStats(1 - a, connectivity=4)
    a[np.isin(holes, [i for i in range(1, n) if st[i, 4] < 300])] = 1
    spec, joint = TEE_F[kind], np.zeros((H, W), bool)
    for side in (-1, 1):  # straight sleeve hems, and no slit between sleeve and body above them
        (ox, oy), (ix, iy) = spec["HEM_OUT"][side], spec["HEM_IN"][side]
        near, line = np.abs(xx - (ox + ix) / 2) <= abs(ix - ox) / 2 + 8, oy + (yy - yy) + (xx - ox) * (iy - oy) / (ix - ox)
        a[near & (yy > line) & (yy < line + 60) & (side * (xx - ix) > 0)] = 0
        a[(np.abs(xx - (ox + ix) / 2) <= abs(ix - ox) / 2 - 3) & (yy <= line) & (yy > line - 12)] = 1
        shut = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((1, 25), np.uint8))
        slit = (np.abs(xx - ix) < 16) & (yy > iy - 50) & (yy <= iy)
        a[slit] = shut[slit]
        joint |= (np.abs(xx - ix) < 5) & (yy > iy - 30) & (yy <= iy + 2)
        end = next(q for q in runs(a[iy + 16] > 0) if q[0] < CX < q[1])[side > 0]
        a[(yy > iy) & (yy < iy + 16) & (side * (xx - (ix + (end - ix) * (yy - iy) / 16)) > 0) & (np.abs(xx - ix) < 30)] = 0
    blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
    inner = cv2.erode(a & (t[..., 3] > 0.9) & ~skin & ~joint, np.ones((5, 5), np.uint8)).astype(np.float32)[..., None]
    near, wide = blur(np.dstack([col * inner, inner]), 2.2), blur(np.dstack([col * inner, inner]), 7)
    rim = np.where(near[..., 3:] > 0.03, near[..., :3] / np.maximum(near[..., 3:], 1e-3), wide[..., :3] / np.maximum(wide[..., 3:], 1e-3))
    soft = np.clip((blur(a.astype(np.float32), 2.0) - 0.5) * 2.6 + 0.5, 0, 1)[..., None]
    return np.dstack([np.clip(np.where(inner > 0, col, rim), 0, 1) * soft, soft]).astype(np.float32)


def load(spec, wear=("shoe40", "22") if SEX == "m" else ("shoe85", "65")):
    A = SimpleNamespace(**spec)
    base = rgba(raw / f"base-{SEX}-{A.kind}.png")
    A.solid = base[..., 3] > 0.4
    ys = np.flatnonzero(A.solid.any(1))
    A.TOP, A.SOLE = ys[0], ys[-1]
    A.V = (A.SOLE - A.TOP) / H_CM  # px per cm along the body
    A.figure = base.copy()
    for name in wear:
        cut = layers / A.kind / SEX / (name + "c.png")
        if cut.exists():
            A.figure = A.figure * (1 - rgba(cut)[..., 3:])
        worn = rgba(layers / A.kind / SEX / (name + ".png"))
        if SEX == "f":  # these layers trail hair-thin scraps of the leg's outline
            worn *= cv2.morphologyEx((worn[..., 3] > 0.3).astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))[..., None]
        A.figure = over(A.figure, worn)
    A.tee = clean_tee(A.kind) if SEX == "m" else None  # hers: add_tee
    src = {k: np.full(H, np.nan) for k in ("oL", "iL", "tL", "tR", "iR", "oR", "nL", "nR", "bL", "bR")}
    fig_solid = A.figure[..., 3] > 0.4
    arm = lambda q, y: y < 900 and not PLACE["ARM"][0] <= (q[0] + q[1]) / 2 <= PLACE["ARM"][1]
    for y in rows:
        r, f = runs(A.solid[y]), runs(fig_solid[y])
        if not f:
            continue
        if y < A.ARMPIT:
            src["oL"][y], src["oR"][y] = f[0][0], f[-1][1]
            src["iL"][y] = src["tL"][y] = max(A.INNER[0], f[0][0])
            src["iR"][y] = src["tR"][y] = min(A.INNER[1], f[-1][1])
            src["bL"][y], src["bR"][y] = src["tL"][y], src["tR"][y]
            continue
        left, right = [q for q in f if arm(q, y) and q[0] < CX], [q for q in f if arm(q, y) and q[0] > CX]
        mid = [q for q in f if q not in left and q not in right]
        if left:
            src["oL"][y], src["iL"][y] = left[0][0], left[-1][1]
        if right:
            src["iR"][y], src["oR"][y] = right[0][0], right[-1][1]
        if mid:
            src["tL"][y], src["tR"][y] = mid[0][0], mid[-1][1]
            if len(mid) > 1 and y > A.CROTCH:
                src["nL"][y], src["nR"][y] = mid[0][1], mid[-1][0]
        body = [q for q in r if not arm(q, y)]
        if body:
            src["bL"][y], src["bR"][y] = body[0][0], body[-1][1]
    hands = np.isfinite(src["oL"]) & (rows >= A.ARMPIT)
    A.last_hand = rows[hands & (rows < 900)].max()
    A.src = {k: fill(v) for k, v in src.items()}
    for k in ("nL", "nR"):
        A.src[k][: A.CROTCH + 1] = CX
    A.masks = piece_masks(A) if SEX == "m" else None
    return A


def add_tee(A):
    """Garment 44 on the drawn woman."""
    A.__dict__.update(TEE_F[A.kind])
    A.tee = clean_tee_f(A.kind)
    solid = A.tee[..., 3] > 0.5
    side = {-1: list(A.UNDER[-1]), 1: list(A.UNDER[1])}
    ends = {y: next(q for q in runs(solid[y]) if q[0] < CX < q[1]) for y in range(A.SIDES[0] - 6, A.SIDES[-1] + 1)}
    for y in A.SIDES:
        near = [ends[r] for r in range(y - 6, min(y + 7, A.SIDES[-1] + 1))]
        side[-1].append((float(np.median([q[0] for q in near])), y))
        side[1].append((float(np.median([q[1] for q in near])), y))
    A.SIDE, A.OUT = side, {-1: [], 1: []}
    for k in (-1, 1):  # the outer edge of the sleeve between shoulder and hem
        for y in np.linspace(A.SEAM[k][1], A.HEM_OUT[k][1], 6)[1:-1].astype(int):
            on = np.flatnonzero(solid[y])
            A.OUT[k].append((float(on[0 if k < 0 else -1]), int(y)))
    A.masks = piece_masks(A)
    return A


# ---- body ---------------------------------------------------------------
z_of = lambda A, y: (A.SOLE - np.asarray(y, float)) / A.V
y_of = lambda A, z: A.SOLE - np.asarray(z, float) * A.V


def table(kg, key, col):
    t = np.array(data["bodies"][kg][key])
    return lambda z: np.interp(z, t[:, 0], t[:, col])


def ratio(A, kg, key, col=1, smooth=3.0):
    a, b = np.array(data["bodies"][kg][key]), np.array(data["bodies"][A.kg][key])
    grid = np.arange(max(a[0, 0], b[0, 0]), min(a[-1, 0], b[-1, 0]), (0.05 if key == "arm" else 0.5))
    r = np.interp(grid, a[:, 0], a[:, col]) / np.interp(grid, b[:, 0], b[:, col])
    r = gaussian_filter1d(r, smooth / (0.05 if key == "arm" else 0.5), mode="nearest")
    return lambda z: np.interp(z, grid, r)


def body_plan(A, kg):
    z = z_of(A, rows)
    rt, ra = ratio(A, kg, "trunk"), ratio(A, kg, "arm", 1, 0.15)
    # head keeps its size; only the jaw and neck follow the weight, at half strength on the face
    trunk = rt(z)
    face = np.interp(rows, *PLACE["FACE"])
    trunk = 1 + (trunk - 1) * face
    hip = float(rt(0.5 * H_CM))
    legs = 1 + (hip - 1) * np.interp(z, [4, 14, 0.5 * H_CM], [0, 0.55, 1])
    k = np.clip((rows - (A.CROTCH - 30)) / 70, 0, 1)
    k = k * k * (3 - 2 * k)
    dst = {}
    for s, t, n in ((-1, "tL", "nL"), (1, "tR", "nR")):
        upper = CX + (A.src[t] - CX) * trunk
        lower = A.src[n] + (A.src[t] - A.src[n]) * legs
        dst[t] = upper * (1 - k) + lower * k
        dst[n] = A.src[n]
    # arm: thicker about its own axis, and swung out just enough to clear the trunk
    arm_t = np.interp(rows, ARM_ROWS, [0.15, 1.0, 1.95])
    arm = ra(arm_t) * np.interp(rows, [PLACE["WRIST"], PLACE["HAND"]], [1, 0]) + np.interp(rows, [PLACE["WRIST"], PLACE["HAND"]], [0, 1]) * (1 + (ra(1.95) - 1) * 0.6)
    for s, o, i, t in ((-1, "oL", "iL", "tL"), (1, "oR", "iR", "tR")):
        wide = (A.src[o] - A.src[i]) * arm
        joined = rows < A.ARMPIT
        free = (rows >= A.ARMPIT) & (rows <= A.last_hand)
        shift0 = (dst[t] - A.src[t])[A.ARMPIT]
        need = 0.0
        for y in rows[free][::4]:
            grow = (abs(A.src[o][y] - A.src[i][y]) * (arm[y] - 1)) / 2
            gap = min(abs(A.src[i][y] - A.src[t][y]), 10)
            inner = A.src[i][y] + shift0 - s * grow
            lack = s * (dst[t][y] - inner) + gap
            if y > A.ARMPIT + 25:
                need = max(need, lack / (y - A.ARMPIT + 90))
        swing = shift0 + s * need * np.clip(rows - (A.ARMPIT - 90), 0, None)
        center = (A.src[o] + A.src[i]) / 2 + swing
        dst[i] = np.where(joined, dst[t], center - wide / 2)
        dst[o] = np.where(joined, dst[t] + wide, center + wide / 2)
        for key in (i, o):
            d = dst[key] - A.src[key]
            d = np.where(rows > A.last_hand, d[A.last_hand], d)
            dst[key] = A.src[key] + d
    for key in dst:
        dst[key] = A.src[key] + gaussian_filter1d(dst[key] - A.src[key], 7, mode="nearest")
    return dst


KEYS = ["oL", "iL", "tL", "nL", "nR", "tR", "iR", "oR"]


def warp_points(A, plan, pts):
    res = []
    for x, y in pts:
        r = int(np.clip(round(y), 0, H - 1))
        s, d = control(A, plan, r)
        res.append((np.interp(x, s, d), y))
    return np.array(res)


def control(A, plan, y):
    s = np.array([A.src[k][y] for k in KEYS])
    d = np.array([plan[k][y] for k in KEYS])
    s = np.r_[s[0] - 60, s, s[-1] + 60]
    d = np.r_[d[0] - 60, d, d[-1] + 60]
    keep = np.r_[True, np.diff(s) > 0.5]
    s, d = s[keep], np.maximum.accumulate(d[keep])
    d = d + np.arange(len(d)) * 1e-3
    return np.r_[s[0] - 400, s, s[-1] + 400], np.r_[d[0] - 400, d, d[-1] + 400]


def warp_body(A, plan):
    mx = np.empty((H, W), np.float32)
    x = np.arange(W)
    for y in rows:
        s, d = control(A, plan, y)
        mx[y] = np.interp(x, d, s)
    my = np.repeat(rows[:, None], W, 1).astype(np.float32)
    return np.clip(cv2.remap(A.figure, mx, my, cv2.INTER_CUBIC), 0, 1)


def round_face(pic, amount):
    """Fuller cheeks, jaw and neck, and a soft fold under the chin. Anny's head does not
    change with weight, so unlike the rest of the body these amounts are my estimate."""
    if amount <= 0:
        return pic
    hold = [(470, 131), (497, 132), (520, 132), (545, 131), (483, 124), (532, 122), (496, 158), (520, 158), (508, 150),
            (443, 145), (451, 165), (576, 145), (566, 166), (508, 172), (440, 238), (582, 238), (508, 250), (460, 150), (557, 150)]
    move = [((489, 176), (488.5, 176)), ((528, 175), (528.5, 175)), ((464, 158), (462, 158)), ((554, 158), (556, 158)),
            ((466, 167), (461.5, 168)), ((552, 167), (556.5, 168)), ((468, 178), (463, 180)), ((550, 179), (555, 181)),
            ((474, 190), (469, 192)), ((543, 190), (548, 192)), ((484, 200), (480, 203)), ((531, 202), (535, 205)),
            ((498, 209), (496, 212)), ((520, 209), (521.5, 212)), ((508, 210), (508, 213)),
            ((458, 182), (455, 182)), ((558, 182), (561, 182)), ((467, 197), (463, 199)), ((553, 197), (557, 199)),
            ((466, 214), (461, 214)), ((556, 214), (561, 214)), ((461, 224), (456, 224)), ((560, 224), (565, 224))]
    rim = [(x, y) for x in range(400, 625, 25) for y in (90, 270)] + [(x, y) for x in (400, 624) for y in range(90, 271, 20)]
    S = np.array(hold + [m[0] for m in move] + rim, float)
    D = np.array(hold + [m[1] for m in move] + rim, float)
    D = S + (D - S) * amount
    x0, x1, y0, y1 = 400, 625, 90, 271
    gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
    m = RBFInterpolator(D, S, kernel="thin_plate_spline", smoothing=0.5)(np.c_[gx.ravel(), gy.ravel()].astype(float))
    m = m.reshape(gx.shape + (2,)).astype(np.float32)
    part = np.clip(cv2.remap(pic, m[..., 0], m[..., 1], cv2.INTER_CUBIC), 0, 1)
    # neck: thin out the tendons, then the fold as a soft line with the fuller skin above it
    skin = (part[..., 3] > 0.98) & (part[..., 0] > 0.5)
    neck = cv2.GaussianBlur(((gy > 218) & (gy < 262) & (gx > 462) & (gx < 560) & skin).astype(np.float32), (0, 0), 5)[..., None]
    part = part * (1 - 0.6 * neck * amount) + cv2.GaussianBlur(part, (0, 0), 6) * 0.6 * neck * amount
    t = np.linspace(0, 1, 400)
    fx = (1 - t) ** 2 * 478 + 2 * t * (1 - t) * 508 + t ** 2 * 539
    fy = (1 - t) ** 2 * 209 + 2 * t * (1 - t) * 239 + t ** 2 * 209
    dist = np.sqrt((gx[..., None] - fx) ** 2 + (gy[..., None] - fy) ** 2)
    near, k = dist.min(-1), dist.argmin(-1)
    ends = np.sin(np.pi * np.clip(t[k], 0.02, 0.98)) ** 0.7
    below = 1 / (1 + np.exp(-(gy - fy[k]) / 1.6))
    line = np.exp(-(near / 2.2) ** 2) * 0.17 + np.exp(-(near / 7.0) ** 2) * below * 0.12
    swell = np.exp(-((near - 7) / 5.0) ** 2) * (1 - below) * 0.05
    line, swell = (line * ends * skin * amount)[..., None], (swell * ends * skin * amount)[..., None]
    # rounder cheeks: a little light on their middle, a little shade where they turn away
    cheek = sum(np.exp(-((gx - x) / 13.0) ** 2 - ((gy - 172) / 13.0) ** 2) for x in (482, 535)) * 0.045
    turn = sum(np.exp(-((gx - x) / 6.0) ** 2 - ((gy - 184) / 14.0) ** 2) for x in (469, 549)) * 0.05
    swell = swell + ((cheek - turn) * skin * amount)[..., None]
    rgb = part[..., :3] * (1 - line * np.float32([0.62, 0.95, 1.05])) * (1 + swell)
    res = pic.copy()
    res[y0:y1, x0:x1] = np.dstack([np.clip(rgb, 0, 1), part[..., 3:]])
    return res


# ---- tee ----------------------------------------------------------------
def outline(A, side):
    """Outer contour of shoulder and arm in the source art, from the neck down."""
    base_edge = np.array([(runs(A.solid[y])[0][0] if side < 0 else runs(A.solid[y])[-1][1]) for y in range(A.NECK_Y, 640)], float)
    return np.c_[gaussian_filter1d(base_edge, 2), np.arange(A.NECK_Y, 640)]


def along(path, dist):
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    return np.array([np.interp(dist, seg, path[:, 0]), np.interp(dist, seg, path[:, 1])]).T


def path_pos(path, p):
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    return seg[np.argmin(np.hypot(*(path - p).T))]


def standout(ease):
    """cm the cloth stands off the body on each side. A cylinder would give ease / 2pi;
    past ~15 cm most of the extra falls into folds, so only part of it widens the outline."""
    return max(min(ease, 15) + max(ease - 15, 0) * 0.55, 2.2) / (2 * np.pi)


def hang(x, line, loose, side):
    """A side edge at x, moved out towards the straight line it would hang in, the more the looser it is."""
    return side * max(side * x, side * (x + (line - x) * 0.8 * float(np.clip(loose / 18, 0, 1))))


def tee_points(A, kg, plan, size):
    """Control points (source art -> this body and size) for body, left and right sleeve."""
    s = SIZES[size]
    round_g = 2 * s["chest"]
    trunk_round, front = table(kg, "trunk", 3), table(kg, "trunk", 4)
    width72 = table(A.kg, "trunk", 1)
    rt = ratio(A, kg, "trunk")
    drawn = getattr(A, "DRAWN", None)  # the size a close-fitting drawing stands for
    ref = SIZES[drawn or "M"]
    grow = s["chest"] / ref["chest"]
    # length: the tee hangs from the neck point; chest and belly use some of it up
    z = np.arange(z_of(A, A.NECK_Y), 70, -1.0)
    prof = np.maximum.accumulate(front(z))
    used = np.r_[0, np.cumsum(np.hypot(np.diff(z), np.diff(prof)))]
    hem = float(y_of(A, np.interp(s["length"], used, z)))
    armhole = A.NECK_Y + (A.ARMHOLE_Y - A.NECK_Y) * (1 + (grow - 1) * 1.6)
    low = 0.5 * H_CM  # below the hip the cloth falls straight
    info, pieces = dict(hem=hem), {}
    S, D = [], []

    def edge_at(y, side):
        """Trunk outline of this body, plus the gap its share of the ease leaves."""
        zc = max(float(z_of(A, y)), low)
        ease = round_g - float(trunk_round(zc))
        r = int(np.clip(y, A.ARMPIT + 6, y_of(A, low)))
        key = "bL" if side < 0 else "bR"
        px = (A.src["bR"][r] - A.src["bL"][r]) / float(width72(z_of(A, r)))
        off = standout(ease)
        if drawn:
            # the gap drawn at this height, wider or narrower by what the ease differs from the drawn size on the drawn body
            q = float(np.clip(y, A.SIDE[side][0][1], A.HEM_Y))
            own = np.interp(q, [p[1] for p in A.SIDE[side]], [p[0] for p in A.SIDE[side]])
            drawn_ease = 2 * ref["chest"] - float(table(A.kg, "trunk", 3)(zc))
            off = max(side * (own - A.src[key][int(q)]) / px + off - standout(drawn_ease), 0.35)
        return CX + (A.src[key][r] - CX) * float(rt(zc)) + side * off * px, ease

    corner = {}
    for side in (-1, 1):
        t = "tL" if side < 0 else "tR"
        # shoulder line and seam slide along the body's own outline
        path = outline(A, side)
        new = warp_points(A, plan, path)
        new = np.c_[gaussian_filter1d(new[:, 0], 3), new[:, 1]] + ([side * 1.5, -1.5] if drawn else [side * 5, -3])
        mid = abs(A.NECK[side][0] - CX)
        k0, k1 = path_pos(path, np.array(A.NECK[side])), path_pos(path, np.array(A.SEAM[side]))
        n0 = path_pos(new, warp_points(A, plan, [A.NECK[side]])[0])
        seam_at = s["shoulder"] / 2 * A.V - mid
        if drawn:
            seam_at = path_pos(new, warp_points(A, plan, [A.SEAM[side]])[0]) - n0 + (s["shoulder"] - ref["shoulder"]) / 2 * A.V
        for f in (0, 0.12, 0.3, 0.5, 0.7, 0.85, 1):
            S.append(along(path, k0 + (k1 - k0) * f))
            D.append(along(new, n0 + (seam_at - n0) * f))
        seam = np.array(D[-1])
        # sides of the body, armpit to hem
        eases = []
        for x, y in A.SIDE[side]:
            f = (y - A.ARMHOLE_Y) / (A.HEM_Y - A.ARMHOLE_Y)
            ty = armhole + (hem - armhole) * f
            tx, ease = edge_at(ty, side)
            eases.append(ease)
            if (x, y) in A.SIDE[side][:3] and not drawn:  # tucked behind the sleeve, held in the way it is drawn
                inner = CX + (x - CX) * float(rt(z_of(A, A.ARMPIT + 6)))
                tx = side * min(side * tx, side * inner + max(ease - 19, 0) * 0.45)
            if drawn and ty < A.ARMPIT + 5:
                bust = CX + (A.BUST[side] - CX) * float(rt(z_of(A, A.ARMPIT + 6)))
                tx = side * max(side * tx, side * np.interp(ty, [A.ARMPIT - 30, A.ARMPIT + 5], [bust, tx]))
            if drawn and ty > A.OVER:  # a tight hem follows the legs in, a loose one falls straight
                leg = max(side * plan[t][int(min(ty, H - 1)):int(min(ty, H - 1)) + 36]) + 4  # a waistband may start just below
                part = float(np.clip((0.59 * H_CM - z_of(A, ty)) / (0.045 * H_CM), 0, 1)) * (1 - float(np.clip((ease + 16) / 28, 0.3, 1)))
                tx = side * (leg + (side * tx - leg) * (1 - part))
            if ty > A.OVER:  # always outside the trousers
                tx = side * max(side * tx, leg if drawn else side * plan[t][int(min(ty, H - 1))] + 4 + standout(ease) * A.V * 0.8)
            S.append((x, y))
            D.append((tx, ty))
            if y == A.HEM_Y:
                corner[side] = tx
        # loose cloth hangs from the chest past the waist instead of following it in
        own = range(len(D) - len(A.SIDE[side]) + 2, len(D))
        (x0, y0), (x1, y1) = D[own[0]], D[own[-1]]
        for n, k in enumerate(own[1:-1], 3):
            x, y = D[k]
            D[k] = (hang(x, x0 + (x1 - x0) * (y - y0) / (y1 - y0), eases[n] - 12, side), y)
        pit = np.array(D[-len(A.SIDE[side])])
        info["chest_ease"], info["belly_ease"] = round_g - float(trunk_round(0.72 * H_CM)), min(eases)
        # shoulder seam, shared by body and sleeve
        a0, a1 = np.array(A.SEAM[side], float), np.array(A.SIDE[side][0], float)
        for f in (0.33, 0.66):
            S.append(a0 + (a1 - a0) * f)
            D.append(seam + (pit - seam) * f)
        # sleeve: length from the seam, opening from its own ease around the arm
        o, i = np.array(A.HEM_OUT[side], float), np.array(A.HEM_IN[side], float)
        tilt = (i - o) / np.hypot(*(i - o))
        reach = s["sleeve"] * A.V if not drawn else np.hypot(*(o - a0)) + (s["sleeve"] - ref["sleeve"]) * A.V
        keyo, keyi = ("oL", "iL") if side < 0 else ("oR", "iR")
        best = None
        for y in np.arange(*A.SEEK, 1.0):
            r = int(y)
            u = np.interp(r, ARM_ROWS, [0.15, 1.0, 1.95])
            arm_px = abs(plan[keyo][r] - plan[keyi][r])
            px = abs(A.src[keyo][r] - A.src[keyi][r]) / table(A.kg, "arm", 1)(u)
            ease = A.CUFF * grow - table(kg, "arm", 2)(u)
            opening = arm_px + max(ease / np.pi, 0.5) * px
            c = np.array([(plan[keyo][r] + plan[keyi][r]) / 2 + side * 0.09 * opening, y])
            p, q = c - tilt * opening / 2, c + tilt * opening / 2
            miss = abs(np.hypot(*(p - seam)) - reach)
            if best is None or miss < best[0]:
                best = (miss, p, q, ease, opening / A.V)
        _, p, q, info["sleeve_ease"], info["opening"] = best
        info["sleeve_miss"] = best[0] / A.V
        Ss, Ds = [a0, a0 + (a1 - a0) * 0.33, a0 + (a1 - a0) * 0.66, a1], [seam, seam + (pit - seam) * 0.33, seam + (pit - seam) * 0.66, pit]
        for f in (0.33, 0.66, 1) if not drawn else ():  # outer edge, straight fall as drawn
            Ss.append(a0 + (o - a0) * f)
            Ds.append(seam + (p - seam) * f)
        for u in (*A.OUT[side], o) if drawn else ():  # a close sleeve: along the drawn edge, never inside the arm
            f = (u[1] - a0[1]) / (o[1] - a0[1])
            d = np.array(u) + (seam - a0) * (1 - f) + (p - o) * f
            d[0] = side * max(side * d[0], side * np.interp(d[1], new[:, 1], new[:, 0]) + 1)
            Ss.append(np.array(u, float))
            Ds.append(d if f < 1 else p)
        for f in (0.33, 0.66, 1):  # inner edge
            Ss.append(a1 + (i - a1) * f)
            Ds.append(pit + (q - pit) * f)
        for f in (0.33, 0.66):
            Ss.append(o + (i - o) * f)
            Ds.append(p + (q - p) * f)
        pieces["sleeve" + str(side)] = (np.array(Ss), np.array(Ds))
        info["seam" + ("L" if side < 0 else "R")] = seam
    # centre line, collar and hem
    for x, y in A.COLLAR:
        S.append((x, y))
        D.append(warp_points(A, plan, [(x, y)])[0])
    top = A.COLLAR[0][1]
    for y in A.MIDDLE:
        S.append((CX, y))
        D.append((CX, top + (hem + (A.HEM_MID - A.HEM_Y) * A.HEM_BOW - top) * (y - top) / (A.HEM_MID - top)))
    for x, y in A.HEM:
        S.append((x, y))
        D.append((np.interp(x, [A.SIDE[-1][-1][0], A.SIDE[1][-1][0]], [corner[-1], corner[1]]), hem + (y - A.HEM_Y) * A.HEM_BOW))
    pieces["body"] = (np.array(S, float), np.array(D, float))
    return pieces, info


def piece_masks(A):
    """Cuts the drawn tee along its seams; pieces overlap a little so no gap shows."""
    res = {}
    both = np.zeros((H, W), np.uint8)
    for side in (-1, 1):
        far = 200 if side < 0 else 824
        poly = [A.SEAM[side], *A.SIDE[side][:3], *A.TUCK[side], A.HEM_IN[side], (A.HEM_IN[side][0], A.SEAMS[1]), (far, A.SEAMS[1]), (far, A.SEAM[side][1] - 10), (A.SEAM[side][0] + side * 4, A.SEAM[side][1] - 10)]
        m = np.zeros((H, W), np.uint8)
        cv2.fillPoly(m, [np.int32(poly)], 1)
        both |= m
        res["sleeve" + str(side)] = cv2.dilate(m, np.ones((5, 5), np.uint8))
    under = cv2.dilate(1 - both, np.ones((9, 9), np.uint8))
    under[A.CUT_Y:] = np.minimum(under[A.CUT_Y:], 1 - both[A.CUT_Y:])
    lx, rx = (np.interp(np.arange(H), [p[1] for p in A.SIDE[k]], [p[0] for p in A.SIDE[k]]) for k in (-1, 1))
    band = (yy > A.CUT_Y) & (yy < A.SEAMS[0]) & ((xx < lx[:, None] - 1) | (xx > rx[:, None] + 1))
    under[band] = 0
    res["body"] = under
    return {k: cv2.GaussianBlur(v.astype(np.float32), (0, 0), 0.8)[..., None] for k, v in res.items()}


def shaded_art(A, ease):
    """Folds fade as the cloth is pulled tight and deepen as it hangs loose."""
    a = np.maximum(A.tee[..., 3:], 1e-3)
    col = A.tee[..., :3] / a
    blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
    low = blur(A.tee[..., :3], 22) / (blur(A.tee[..., 3], 22)[..., None] + 1e-3)
    gain = float(np.interp(ease, *(([0, 12, 28, 50], [0.45, 0.75, 1.0, 1.35]) if SEX == "m" else ([-6, 5, 16, 30], [0.8, 1.0, 1.05, 1.15]))))
    return np.dstack([np.clip(low + (col - low) * gain, 0, 1) * A.tee[..., 3:], A.tee[..., 3]]).astype(np.float32)


def warp_piece(art, S, D):
    step = 4
    gx, gy = np.meshgrid(np.arange(0, W + step, step), np.arange(0, H + step, step))
    f = RBFInterpolator(D, S, kernel="thin_plate_spline", smoothing=1.0)
    m = f(np.c_[gx.ravel(), gy.ravel()].astype(float)).reshape(gx.shape + (2,)).astype(np.float32)
    ux, uy = np.meshgrid(np.arange(W, dtype=np.float32) / step, np.arange(H, dtype=np.float32) / step)
    big = cv2.remap(m, ux, uy, cv2.INTER_LINEAR)
    res = np.clip(cv2.remap(art, big[..., 0], big[..., 1], cv2.INTER_CUBIC, borderValue=0), 0, 1)
    # outside the control points a spline is a guess: keep only what lies near them
    hull = np.zeros((H, W), np.uint8)
    cv2.fillPoly(hull, [cv2.convexHull(np.float32(D)).astype(np.int32)], 1)
    res *= cv2.dilate(hull, np.ones((25, 25), np.uint8))[..., None]
    gyx, gyy = np.gradient(big[..., 0]), np.gradient(big[..., 1])
    det = gyx[1] * gyy[0] - gyx[0] * gyy[1]
    inside = res[..., 3] > 0.5
    return res, float(np.percentile(det[inside], 0.1)), int((det[inside] <= 0).sum())


def warp_tee(A, pieces, ease):
    art = shaded_art(A, ease)
    total, low, folded = np.zeros((H, W, 4), np.float32), 9.0, 0
    for name in ("body", "sleeve-1", "sleeve1"):
        res, det, bad = warp_piece(art * A.masks[name], *pieces[name])
        total = over(total, res)
        low, folded = min(low, det), folded + bad
    return total, low, folded


ART = {}


def art_for(kg, tee=False):
    """The drawn figure nearest to this weight; tee: with her tee's own seams (his are part of the figure)."""
    spec, tee = FULL if float(kg) > PLACE["HEAVY"] else REGULAR, tee and SEX == "f"
    if (spec["kind"], tee) not in ART:
        ART[spec["kind"], tee] = add_tee(load(spec)) if tee else load(spec)
    return ART[spec["kind"], tee]


def belly_and_pull(A, art, plan, kg, info, buttons=()):
    """Light on the cloth over the belly, and the creases a tight tee makes.
    Both come from numbers: Anny's front profile and the ease at the belly."""
    front = table(kg, "trunk", 4)
    z = np.arange(z_of(A, A.NECK_Y), 60, -0.5)
    f = gaussian_filter1d(front(z), 5)
    lo, hi = 0.52 * H_CM, 0.67 * H_CM
    apex_z = float(z[np.argmax(np.where((z > lo) & (z < hi), f, 0))])
    sticks_out = float(f.max() - f[(z > 0.70 * H_CM) & (z < 0.76 * H_CM)].max())
    big = np.clip(sticks_out / 0.8, 0, 1)
    if A.kind != "full" or big <= 0:  # the regular drawing already carries its own light
        return art, dict(belly_out=sticks_out, pull=0.0)
    ease = info["belly_ease"]
    # cloth goes over the front, then falls straight (loose) or follows the body back in (tight)
    tuck = float(np.interp(ease, [0, 12], [0.5, 0.0])) * 0.5
    c = f.copy()
    for i in range(1, len(c)):
        c[i] = max(f[i], c[i - 1] - tuck)
    slope = gaussian_filter1d(np.gradient(c, 0.5), 4)
    k = slope / np.sqrt(1 + slope ** 2)
    light = np.interp(rows, y_of(A, z), k)
    light = np.clip(light, -1, 0.05) * 0.7 * PLACE["SHADE"]
    apex = float(y_of(A, apex_z))
    ramp = np.clip((rows - y_of(A, 0.75 * H_CM)) / 110, 0, 1)
    light = light * ramp * ramp * (3 - 2 * ramp) + 0.03 * np.exp(-((rows - apex + 18) / 60.0) ** 2)
    solid = art[..., 3] > 0.5
    left, right = plan["tL"], plan["tR"]
    u = np.clip((xx - CX) / ((right - left)[:, None] / 2), -1, 1)
    field = light[:, None] * np.sqrt(1 - u ** 2)
    # creases: ridges in a small height field, lit from above
    pull = float(np.clip((7 - ease) / 7, 0, 1))
    if pull > 0:
        h = np.zeros((H, W), np.float32)
        # (side, start height from the belly's apex, length, rise toward the middle, strength)
        creases = [(-1, -70, 84, 40, 0.75), (-1, -34, 128, 24, 1.0), (-1, 4, 92, 6, 0.8), (-1, 38, 136, -10, 1.0), (-1, 82, 104, -34, 0.9), (-1, 122, 70, -30, 0.6),
                   (1, -82, 76, 44, 0.7), (1, -46, 108, 30, 0.95), (1, -8, 138, 10, 1.0), (1, 30, 86, -4, 0.8), (1, 66, 126, -26, 1.0), (1, 108, 82, -36, 0.7)]
        creases = [(side, dy, length, rise, a, False) for side, dy, length, rise, a in creases]
        # a buttoned front also pulls outward from each button over the belly
        for b in buttons:
            near = float(np.exp(-((b - apex) / 75) ** 2))
            creases += [(-1, b - 3 - apex, 58, 7, near, True), (1, b + 2 - apex, 66, -6, near, True), (1, b - 5 - apex, 40, 14, 0.7 * near, True), (-1, b + 5 - apex, 44, -12, 0.7 * near, True)]
        for side, dy, length, rise, a, from_button in creases:
            y0 = apex + dy
            if y0 > info["hem"] - 26:
                continue
            row = art[int(y0), :, 3] > 0.5
            on = [q for q in runs(row) if q[0] < CX < q[1]]
            if not on:
                continue
            x0 = on[0][0] + 3 if side < 0 else on[0][1] - 3
            t = np.linspace(0, 1, 70)
            px = CX + side * (13 + length * t) if from_button else x0 - side * length * t
            py = y0 + rise * (t ** 1.4) + 5 * np.sin(np.pi * t)
            amp = a * np.clip(t / 0.08, 0, 1) * (1 - t) ** 0.8
            wide = 3.0 + 3.0 * t
            for x, y, m, w in zip(px, py, amp, wide):
                r = 14
                xi, yi = int(x), int(y)
                gy, gx = np.mgrid[yi - r:yi + r + 1, xi - r:xi + r + 1]
                bump = m * np.exp(-((gx - x) ** 2 + (gy - y) ** 2) / (2 * w * w))
                h[yi - r:yi + r + 1, xi - r:xi + r + 1] = np.maximum(h[yi - r:yi + r + 1, xi - r:xi + r + 1], bump)
        h = cv2.GaussianBlur(h, (0, 0), 1.2)
        field = field + np.gradient(h, axis=0) * 0.95 * pull
    # only the body of the tee, not the sleeves
    trunk = np.zeros((H, W), np.float32)
    for y in rows[int(A.NECK_Y):int(info["hem"]) + 20]:
        trunk[y, int(left[y]) - 14:int(right[y]) + 14] = 1
    trunk = cv2.GaussianBlur(trunk, (0, 0), 4)
    field = np.clip(field * trunk * big, -0.35, 0.14)[..., None]
    rgb = art[..., :3] * (1 + field * np.where(field < 0, np.float32([1.0, 1.0, 0.92]), 1))
    return np.dstack([np.minimum(rgb, art[..., 3:]), art[..., 3]]).astype(np.float32), dict(belly_out=sticks_out, pull=pull)


def cell(kg, size):
    A = art_for(kg, tee=True)
    plan = body_plan(A, kg)
    pic = warp_body(A, plan)
    if A.kind == "full" and SEX == "m":
        pic = round_face(pic, float(np.clip((float(kg) - 72) / 23, 0, 1.3)))
    if size:
        pieces, info = tee_points(A, kg, plan, size)
        art, info["min_det"], info["folded_px"] = warp_tee(A, pieces, info["chest_ease"])
        if SEX == "m":  # her tee is drawn with the folds of a close fit
            art, more = belly_and_pull(A, art, plan, kg, info)
            info.update(more)
        # soft shadow of the cloth on arms and trousers
        a = art[..., 3] > 0.5
        n, _, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8))
        belly, hemrow = int(A.NECK_Y + 45 * A.V), int(info["hem"] - 12)
        w = lambda y: float(np.ptp(np.flatnonzero(a[y])))
        info.update(loose_bits=int((st[1:, 4] < st[1:, 4].max()).sum()), belly_px=w(belly + 40), hem_px=w(hemrow),
                    trousers_px=float((plan["tR"] - plan["tL"])[hemrow]), bottom=int(np.flatnonzero(a.any(1)).max()))
        shade = cv2.GaussianBlur(np.roll(art[..., 3], 7, 0), (0, 0), 6)[..., None] * 0.28 * pic[..., 3:]
        pic = np.dstack([pic[..., :3] * (1 - shade), pic[..., 3]])
        pic = over(pic, art)
    else:
        info = {}
    bg = np.ones((H, W, 3), np.float32) * np.float32(PAPER) / 255
    return pic[..., :3] + bg * (1 - pic[..., 3:]), info


if __name__ == "__main__":
    font = lambda n: ImageFont.truetype("C:/Windows/Fonts/msjhbd.ttc", n)
    x0, x1, s = (190, 832, 0.8) if SEX == "m" else (215, 807, 0.8)
    show = 1150  # down to the shins: the tee is what is being compared
    cw, ch, gap = int((x1 - x0) * s), int(show * s), 58
    left, top = 150, 120
    sheet = Image.new("RGB", (left + cw * len(SIZES) + 20, top + (ch + gap) * len(WEIGHTS)), PAPER)
    d = ImageDraw.Draw(sheet)
    d.text((24, 22), f"同一位 {H_CM:.0f} cm " + ("男生 × 同一件寬版短T" if SEX == "m" else "女生 × 同一件合身圓領T"), font=font(34), fill=(50, 44, 40))
    for c, size in enumerate(SIZES):
        q = SIZES[size]
        d.text((left + cw * c + cw / 2, top - 22), f"{size}　胸寬 {q['chest']}・衣長 {q['length']}", font=font(27), fill=(90, 78, 68), anchor="mm")
    jobs = [(kg, size) for kg in WEIGHTS for size in SIZES]
    with ProcessPoolExecutor(4) as pool:
        done = dict(zip(jobs, pool.map(cell, *zip(*jobs))))
    for r, kg in enumerate(WEIGHTS):
        d.text((left / 2, top + (ch + gap) * r + ch / 2), f"{kg}\n公斤", font=font(32), fill=(50, 44, 40), anchor="mm", align="center")
        for c, size in enumerate(SIZES):
            im, info = done[kg, size]
            full = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8))
            if len(sys.argv) > 3:
                full.crop((x0, 0, x1, H)).save(Path(sys.argv[3]) / f"cell-{kg}-{size}.png")
            sheet.paste(full.crop((x0, 0, x1, show)).resize((cw, ch), Image.LANCZOS), (left + cw * c, top + (ch + gap) * r))
            tag = next(t for lim, t in (((5, "緊"), (13, "合身"), (24, "寬鬆"), (99, "很寬")) if SEX == "m" else ((2.5, "緊"), (10, "合身"), (18, "寬鬆"), (99, "很寬"))) if info["chest_ease"] < lim)
            d.text((left + cw * c + cw / 2, top + (ch + gap) * r + ch + 24), f"胸圍多 {round(info['chest_ease'])} cm・{tag}", font=font(27), fill=(150, 82, 48) if tag == "緊" else (90, 78, 68), anchor="mm")
            print(kg, size, {k: np.round(v, 2).tolist() for k, v in info.items()})
    sheet.save(out)
    # checks: bigger size must be longer and wider, heavier body must not look narrower
    bad = []
    for kg in WEIGHTS:
        q = [done[kg, z][1] for z in SIZES]
        for k in ("bottom", "belly_px", "hem_px"):
            if not all(a[k] < b[k] or a["belly_ease"] < 0 and k != "bottom" and a[k] <= b[k] + 1 for a, b in zip(q, q[1:])):  # cloth stretched over the hips takes their width
                bad.append((kg, k, [x[k] for x in q]))
    for z in SIZES:
        q = [done[kg, z][1] for kg in WEIGHTS]
        slack = 3 if SEX == "f" else 0  # one size of a loose tee is as wide on each of them
        if not (q[0]["belly_px"] <= q[1]["belly_px"] + slack and q[1]["belly_px"] <= q[2]["belly_px"] + slack):
            bad.append((z, "belly by weight", [x["belly_px"] for x in q]))
    for key, (_, i) in done.items():
        if i["folded_px"] or i["loose_bits"] or i["hem_px"] < i["trousers_px"] or i["sleeve_miss"] > 0.3:
            bad.append((key, i["folded_px"], i["loose_bits"], i["hem_px"], i["trousers_px"], i["sleeve_miss"]))
    print("CHECKS", "all passed" if not bad else bad)

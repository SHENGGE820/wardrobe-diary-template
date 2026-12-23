# Long-sleeved tops in three sizes on three body weights: a buttoned shirt, and a
# jacket worn open over the white tee. Bodies and rules come from grid.py; new here
# are sleeves that follow the arm to the wrist, collars, plackets and an open front.
#   python tops.py <body.json> <out.png> shirt|jacket [folder for full-size cells]
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d

import grid as g
from grid import CX, H, H_CM, W, rows, xx, yy

ITEMS = {
    # NET 46309 button-down shirt, https://www.net-fashion.net/product/739248 (length = front)
    "shirt": dict(
        layer="10", title="同一件釘釦領長袖襯衫", open=False, under=0.0,
        sizes={"M": dict(shoulder=48.5, chest=56, waist=54.5, sleeve=61, length=73.5),
               "L": dict(shoulder=49.5, chest=59, waist=58, sleeve=62, length=75.5),
               "XL": dict(shoulder=51.5, chest=63, waist=61.5, sleeve=63.5, length=77.5)},
        # line between sleeve and body, seam top first; the 4th point is the armpit
        regular=dict(edge={-1: [(343, 300), (366, 326), (379, 356), (384, 400), (385, 478)],
                           1: [(679, 300), (654, 326), (641, 356), (636, 400), (632, 490)]},
                     side_end=682, hem=740, cuff=736, collar=[(466, 219), (557, 219), (474, 305), (545, 305), (508, 272)],
                     buttons=[323, 388, 455, 525, 594, 656]),
        full=dict(edge={-1: [(330, 297), (354, 322), (372, 350), (379, 400), (378, 503)],
                        1: [(693, 297), (669, 322), (653, 350), (648, 400), (644, 503)]},
                  side_end=696, hem=747, cuff=724, collar=[(463, 216), (560, 216), (472, 298), (551, 298), (512, 267)],
                  buttons=[316, 384, 455, 527, 599, 667])),
    # NET 732122 shirt-collar shirt for women, https://www.net-fashion.net/product/732122
    "shirt-f": dict(
        layer="52", title="同一件釘釦領長袖襯衫", open=False, under=0.0, cap=0.16, pale=0.8,
        sizes={"S": dict(shoulder=43, chest=50, sleeve=56.5, length=64),
               "M": dict(shoulder=44.5, chest=52.5, sleeve=57, length=65.5),
               "L": dict(shoulder=45.5, chest=55, sleeve=58, length=66.5),
               "XL": dict(shoulder=47, chest=57.5, sleeve=58.5, length=68)},
        regular=dict(edge={-1: [(357, 293), (376, 316), (388, 345), (393, 392), (396, 500), (380, 562)],
                           1: [(667, 293), (649, 314), (638, 343), (633, 392), (634, 500), (644, 566)]},
                     drawn="M", gap={-1: [(371, 588), (363, 620), (354, 650), (347, 668)], 1: [(651, 596), (663, 640), (673, 668)]},
                     side_end=666, hem=737, cuff=722, collar=[(474, 216), (552, 216), (481, 302), (546, 302), (512, 262)],
                     buttons=[320, 387, 456, 526, 595]),
        full=dict(edge={-1: [(340, 312), (358, 332), (371, 356), (376, 400), (374, 500), (352, 612)],
                        1: [(683, 312), (664, 332), (651, 356), (646, 400), (649, 500), (668, 610)]},
                  drawn="L", gap={-1: [(343, 645), (334, 672), (325, 690), (318, 712)], 1: [(676, 642), (686, 672), (694, 690), (701, 712)]},
                  side_end=710, hem=786, cuff=722, collar=[(461, 212), (561, 212), (470, 304), (550, 303), (510, 264)],
                  buttons=[323, 391, 464, 534, 603, 673])),
    # NET 45167 corduroy collar jacket, https://www.net-fashion.net/product/770099
    "jacket": dict(
        layer="8o", title="同一件翻領外套，敞開穿，裡面是白T", open=True, under=0.6,
        sizes={"M": dict(shoulder=51, chest=59.5, sleeve=61.5, length=62),
               "L": dict(shoulder=52, chest=63, sleeve=63, length=65),
               "XL": dict(shoulder=53.5, chest=66, sleeve=64, length=67.5)},
        regular=dict(edge={-1: [(334, 310), (352, 334), (360, 357), (362, 400), (357, 470), (350, 543), (345, 618)],
                           1: [(687, 310), (668, 334), (660, 357), (659, 400), (662, 470), (667, 543), (676, 618)]},
                     side_end=748, hem=764, cuff=740, collar=[(466, 222), (556, 222), (417, 319), (605, 318)], buttons=[]),
        full=dict(edge={-1: [(325, 297), (346, 328), (359, 353), (360, 400), (350, 470), (343, 530), (339, 592)],
                        1: [(700, 300), (679, 328), (667, 358), (665, 400), (667, 477), (673, 537), (677, 583)]},
                  side_end=715, hem=726, cuff=735, collar=[(463, 216), (560, 216), (415, 313), (610, 312)], buttons=[])),
}
ITEM = ITEMS[sys.argv[3]]


def even_edges(a, sp):
    """The cut-out is ragged where arm and body part and along the hem: redraw those edges smoothly."""
    a = a.copy()
    smooth = lambda v, k: gaussian_filter1d(v.astype(float), k, mode="nearest")
    for s in (-1, 1):
        way = np.array(sp["edge"][s][-1:] + sp["gap"][s], float)
        for last, body in ((sp["side_end"] - 4, True), (sp["cuff"] - 14, False)):
            ys, xs = [], []
            for y in range(int(way[1, 1]), last):
                m = int(np.interp(y, way[:, 1], way[:, 0]))
                inward = s < 0 if body else s > 0  # looking right or left from the middle of the gap
                on = np.flatnonzero(a[y, m : m + 60] if inward else a[y, m - 59 : m + 1][::-1])
                if len(on):
                    ys.append(y)
                    xs.append(m + on[0] if inward else m - on[0])
            line = smooth(np.interp(np.arange(ys[0], ys[-1] + 1), ys, xs), 9)
            for y, x in zip(range(ys[0], ys[-1] + 1), np.round(line).astype(int)):
                m = int(np.interp(y, way[:, 1], way[:, 0]))
                if (s < 0) == body:
                    a[y, m : x], a[y, x : x + 14] = 0, 1
                else:
                    a[y, x + 1 : m + 1], a[y, x - 13 : x + 1] = 0, 1
    y0 = sp["side_end"] + 14
    cols = [x for x in range(W) if a[y0:, x].any() and a[y0 - 60 : y0, x].all() and abs(x - CX) < 140]
    low = smooth(np.array([y0 + np.flatnonzero(a[y0:, x])[-1] for x in cols]), 7)
    for x, y in zip(cols, np.round(low).astype(int)):
        a[y - 10 : y + 1, x], a[y + 1 :, x] = 1, 0
    return a


def clean(kind, name):
    """Drop loose bits and the pale or skin-coloured fringe the cut-out layers carry."""
    t = g.rgba(g.layers / kind / g.SEX / (name + ".png"))
    blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
    a = cv2.morphologyEx((t[..., 3] > 0.5).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    flat = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    lum, pale = flat.max(-1), flat.min(-1)
    mid = float(np.median(lum[a > 0]))
    rim = a - cv2.erode(a, np.ones((23, 23), np.uint8))
    sp = ITEM[kind]
    tail = ((yy > sp["side_end"] - 6) & (abs(xx - CX) > 110) & (yy < sp["cuff"] - 25)) | (yy > sp["cuff"] - 7) & (abs(xx - CX) > 170)
    a[(rim > 0) & ((pale > max(0.87, float(np.median(pale[a > 0])) + 0.12)) | (tail & (lum < 0.62 * mid)))] = 0
    paper = np.zeros((H, W), bool)
    if "gap" in sp:  # blue cloth: hair, neck and hand left on its rim are warm; paper shows between arm and body
        warm = (flat[..., 0] - flat[..., 2] > 0.0) & ((yy < sp["collar"][4][1]) | (rim > 0) & ((yy > 300) | (abs(xx - CX) > 60)))
        a[cv2.dilate(warm.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 0
        for s in (-1, 1):
            way = np.array(sp["edge"][s][-2:] + sp["gap"][s], float)
            paper |= (abs(xx - np.interp(rows, way[:, 1], way[:, 0])[:, None]) < 22) & (yy > way[1, 1] - 12) & (yy < sp["cuff"]) & (pale > float(np.median(pale[a > 0])) + 0.12)
        paper = cv2.dilate(paper.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        a[paper] = 0
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(a)
    a = np.isin(lab, [i for i in range(1, n) if st[i, 4] > 4000]).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - a, connectivity=4)  # close pinholes
    a[np.isin(lab, [i for i in range(1, n) if st[i, 4] < 400])] = 1
    a[paper] = 0
    if "gap" in sp:
        a = even_edges(a, sp)
    inner = cv2.erode(a, np.ones((5, 5), np.uint8)).astype(np.float32)[..., None]
    col = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    near, wide = blur(np.dstack([col * inner, inner]), 1.6), blur(np.dstack([col * inner, inner]), 5)
    fill = np.where(near[..., 3:] > 0.02, near[..., :3] / np.maximum(near[..., 3:], 1e-3), wide[..., :3] / np.maximum(wide[..., 3:], 1e-3))
    col = np.where(inner > 0, col, fill)
    soft = np.clip((blur(a.astype(np.float32), 1.6) - 0.5) * 2.4 + 0.5, 0, 1)[..., None]
    if "gap" in sp and kind == "full":  # the two drawings differ in shade: it is one and the same shirt
        col = col * g.shade_of("regular", name) / g.shade_of("full", name)
    return np.dstack([np.clip(col, 0, 1) * soft, soft]).astype(np.float32)


def trace(A, art, sp):
    """Reads the drawn garment's edges row by row, so only the armhole line is marked by hand."""
    hard = art[..., 3] > 0.5
    e = {k: np.full(H, np.nan) for k in ("oL", "iL", "sL", "pL", "pR", "sR", "iR", "oR")}
    lines = {s: np.array(sp["edge"][s], float) for s in (-1, 1)}
    joined = {s: lines[s][-1][1] for s in (-1, 1)}  # last row where sleeve and body still touch
    if "gap" in sp:  # past that row, the line down the middle of the gap between them
        lines = {s: np.array(sp["edge"][s] + sp["gap"][s], float) for s in (-1, 1)}
    for y in range(int(lines[-1][0][1]), sp["hem"] + 1):
        r = g.runs(hard[y])
        if not r:
            continue
        for s, o, i, side in ((-1, "oL", "iL", "sL"), (1, "oR", "iR", "sR")):
            bx = np.interp(y, lines[s][:, 1], lines[s][:, 0])
            touching = any(q[0] < bx - 12 and q[1] > bx + 12 for q in r)
            if touching and joined[s] < y < joined[s] + 60:
                joined[s] = y
            if y <= joined[s]:
                e[o][y] = r[0][0] if s < 0 else r[-1][1]
                e[i][y] = e[side][y] = bx
            else:
                arm = [q for q in r if (q[0] + q[1]) / 2 < bx] if s < 0 else [q for q in r if (q[0] + q[1]) / 2 > bx]
                if arm and y <= sp["cuff"]:
                    e[o][y], e[i][y] = (arm[0][0], arm[-1][1]) if s < 0 else (arm[-1][1], arm[0][0])
                body = [q for q in r if q not in arm]
                if body and y <= sp["side_end"]:
                    e[side][y] = body[0][0] if s < 0 else body[-1][1]
        if ITEM["open"]:
            left, right = [q for q in r if q[1] < CX + 20], [q for q in r if q[0] > CX - 20]
            if left and right:
                e["pL"][y], e["pR"][y] = left[-1][1], right[0][0]
    for o, i in (("oL", "iL"), ("oR", "iR")):  # the ragged last rows of a cuff are no edge
        wide = np.abs(e[o] - e[i])
        torn = (rows > sp["cuff"] - 25) & ~(wide > 0.93 * np.nanmedian(wide[sp["cuff"] - 45 : sp["cuff"] - 25]))
        e[o][torn] = e[i][torn] = np.nan
    for k, v in e.items():
        ok = np.isfinite(v)
        if ok.any():
            e[k] = gaussian_filter1d(np.interp(rows, rows[ok], v[ok]), 2.5, mode="nearest")
    e["joined"] = joined
    return e


CACHE = {}


def art_of(A):
    if A.kind not in CACHE:
        sp = ITEM[A.kind]
        art = clean(A.kind, ITEM["layer"])
        e = trace(A, art, sp)
        yS = {s: sp["edge"][s][0][1] for s in (-1, 1)}
        last = e["joined"]
        cutL = np.where(rows <= last[-1], e["iL"], (e["iL"] + e["sL"]) / 2)[:, None]
        cutR = np.where(rows <= last[1], e["iR"], (e["iR"] + e["sR"]) / 2)[:, None]
        # below the body's side seam only the cuffs are left out there
        cutL = np.where(rows[:, None] > sp["side_end"], np.minimum(cutL, e["iL"][:, None] + 12), cutL)
        cutR = np.where(rows[:, None] > sp["side_end"], np.maximum(cutR, e["iR"][:, None] - 12), cutR)
        arm = {-1: ((xx < cutL) & (yy >= yS[-1] - 1)).astype(np.uint8), 1: ((xx > cutR) & (yy >= yS[1] - 1)).astype(np.uint8)}
        body = 1 - np.maximum(arm[-1], arm[1])
        low = max(last.values())
        lap = cv2.dilate(body, np.ones((9, 9), np.uint8))
        lap[int(low) - 2:] = body[int(low) - 2:]
        if "gap" in sp:  # the sleeve's shadow side must not ride along with the body near their parting
            for s in (-1, 1):
                k = slice(int(last[s]) - 45, H)
                lap[k] = np.where((xx[k] - CX) * s > 0, body[k] * ((xx[k] - np.where(s < 0, cutL, cutR)[k]) * s < -1), lap[k])
        masks = {"body": lap}
        for s in (-1, 1):
            m = cv2.dilate(arm[s], np.ones((3, 3), np.uint8))
            m[int(low) - 2:] = arm[s][int(low) - 2:]
            masks["sleeve%d" % s] = m
        if ITEM["open"]:
            masks["left"], masks["right"] = lap * (xx < CX), lap * (xx >= CX)
            del masks["body"]
        soft = {k: cv2.GaussianBlur(v.astype(np.float32), (0, 0), 0.7)[..., None] for k, v in masks.items()}
        CACHE[A.kind] = (sp, art, e, soft)
    return CACHE[A.kind]


def shade(art, gain):
    a = np.maximum(art[..., 3:], 1e-3)
    col = art[..., :3] / a
    low = cv2.GaussianBlur(art[..., :3], (0, 0), 22) / (cv2.GaussianBlur(art[..., 3], (0, 0), 22)[..., None] + 1e-3)
    return np.dstack([np.clip(low + (col - low) * gain, 0, 1) * art[..., 3:], art[..., 3]]).astype(np.float32)


def points(A, kg, plan, size, face):
    sp, art, e, _ = art_of(A)
    s, ref = ITEM["sizes"][size], ITEM["sizes"]["M"]
    grow = s["chest"] / ref["chest"]
    under = ITEM["under"]  # cm of cloth already on the body below this garment
    trunk_round, front = g.table(kg, "trunk", 3), g.table(kg, "trunk", 4)
    width_ref, rt = g.table(A.kg, "trunk", 1), g.ratio(A, kg, "trunk")
    chest_z, waist_z, low = 0.72 * H_CM, 0.61 * H_CM, 0.5 * H_CM
    V = A.V
    around = lambda z: float(np.interp(z, [low, waist_z, chest_z], 2 * np.array([s["chest"], s.get("waist", s["chest"]), s["chest"]])))

    z = np.arange(g.z_of(A, A.NECK_Y), 60, -1.0)
    prof = np.maximum.accumulate(front(z) + under)
    used = np.r_[0, np.cumsum(np.hypot(np.diff(z), np.diff(prof)))]
    hem = float(g.y_of(A, np.interp(s["length"], used, z)))
    pit_y = sp["edge"][-1][3][1]
    pit_new = A.NECK_Y + (pit_y - A.NECK_Y) * (1 + (grow - 1) * 1.6)
    top = A.COLLAR[0][1]
    down = lambda y: np.interp(y, [0, top, pit_y, sp["hem"], sp["hem"] + 100], [0, top, pit_new, hem, hem + 100])
    info = dict(hem=hem)

    def ease_at(zc):
        return around(zc) - float(trunk_round(zc)) - 2 * np.pi * under

    def side_edge(y, side):
        zc = max(float(g.z_of(A, y)), low)
        ease = ease_at(zc)
        r = int(np.clip(y, A.ARMPIT + 6, g.y_of(A, low)))
        key = "bL" if side < 0 else "bR"
        px = (A.src["bR"][r] - A.src["bL"][r]) / float(width_ref(g.z_of(A, r)))
        off = g.standout(ease)
        if "drawn" in sp:  # start from how far the drawn cloth stands off, then add what size and weight change
            q = int(np.clip(y, pit_y + 12, sp["side_end"] - 4))
            drawn_off = side * (e["sL" if side < 0 else "sR"][q] - A.src[key][q]) / px
            drawn_ease = 2 * ITEM["sizes"][sp["drawn"]]["chest"] - float(g.table(A.kg, "trunk", 3)(zc))
            off = max(drawn_off + off - g.standout(drawn_ease), 0.35)
        x = CX + (A.src[key][r] - CX) * float(rt(zc)) + side * (off + under) * px
        # never inside the trousers it hangs over
        t = "tL" if side < 0 else "tR"
        if y > g.PLACE["WAIST"]:
            x = side * max(side * x, side * plan[t][int(min(y, H - 1))] + 3 + (g.standout(ease) * V * 0.7 if "drawn" not in sp else 2) + under * V * 0.7)
        return x

    body, sleeves = {-1: ([], []), 1: ([], [])}, {}
    for side in (-1, 1):
        S, D = body[side]
        o, i, sk = ("oL", "iL", "sL") if side < 0 else ("oR", "iR", "sR")
        line = [np.array(p, float) for p in sp["edge"][side]]
        # shoulder: the seam slides along the body's own outline to the chart's shoulder width
        solid = A.solid
        edge = np.array([(g.runs(solid[y])[0][0] if side < 0 else g.runs(solid[y])[-1][1]) for y in range(A.NECK_Y, g.PLACE["REACH"])], float)
        path = np.c_[gaussian_filter1d(edge, 2), np.arange(A.NECK_Y, g.PLACE["REACH"])]
        new = g.warp_points(A, plan, path)
        lift = np.array([side * (5 + under * V), -3 - under * V * 0.8])
        new = np.c_[gaussian_filter1d(new[:, 0], 3), new[:, 1]] + lift
        k0, k1 = g.path_pos(path, np.array(A.NECK[side])), g.path_pos(path, line[0])
        n0 = g.path_pos(new, g.warp_points(A, plan, [A.NECK[side]])[0] + lift)
        seam_at = n0 + s["shoulder"] / 2 * V - abs(A.NECK[side][0] - CX)
        # a dropped shoulder falls straight into the sleeve instead of hugging the arm
        past = np.r_[0, np.cumsum(np.hypot(*np.diff(new, axis=0).T))] - g.path_pos(new, g.warp_points(A, plan, [line[0]])[0] + lift)
        new[:, 0] += side * np.clip(past * ITEM.get("cap", 0.0), 0, 9)
        for f in (0.15, 0.4, 0.7, 1):
            S.append(g.along(path, k0 + (k1 - k0) * f) if f < 1 else line[0])
            D.append(g.along(new, n0 + (seam_at - n0) * f))
        seam = np.array(D[-1])
        # armhole: from the seam to the armpit, keeping the drawn curve
        pit = np.array([side_edge(pit_new, side), pit_new])
        drawn_pit = CX + (line[3][0] - CX) * float(rt(g.z_of(A, A.ARMPIT + 6)))
        pit[0] = side * min(side * pit[0], side * drawn_pit + 10 + max(ease_at(chest_z) - 19, 0) * 0.45)
        hole = lambda p: seam + (pit - seam) * np.array([(p[0] - line[0][0]) / (line[3][0] - line[0][0]), (p[1] - line[0][1]) / (line[3][1] - line[0][1])])
        for p in line[1:4]:
            S.append(p)
            D.append(hole(p))
        # side seam down to the hem
        blend = lambda y: np.clip((y - pit_y) / 110, 0, 1)
        follow = lambda y: pit[0] * (1 - blend(y)) + side_edge(float(down(y)), side) * blend(y)
        end = (side_edge(float(down(sp["side_end"])), side), float(down(sp["side_end"])))

        def side_new(y, pit=pit, side=side, follow=follow, end=end):
            yn = float(down(y))
            if not pit[1] < yn < end[1]:
                return follow(y)
            line = pit[0] + (end[0] - pit[0]) * (yn - pit[1]) / (end[1] - pit[1])
            return g.hang(follow(y), line, ease_at(max(float(g.z_of(A, yn)), low)) - 20, side)

        for y in np.linspace(pit_y + 30, sp["side_end"], 9):
            S.append((e[sk][int(y)], y))
            D.append((side_new(y), float(down(y))))

        # sleeve: how far down the arm the chart's length reaches
        wrist = g.path_pos(new, g.warp_points(A, plan, [(path[g.PLACE["WRIST"] - A.NECK_Y][0], g.PLACE["WRIST"])])[0] + lift)
        reach, stop = s["sleeve"] * V, wrist - seam_at
        extra = (reach - stop) / V
        info["sleeve_extra"] = extra
        if extra > 0:  # the hand holds the cuff up; what is left over bunches along the arm
            reach = stop + min(0.6 + 0.12 * extra, 2.2) * V
        cuff_new = float(g.along(new, seam_at + reach)[1])
        yS = line[0][1]
        step = lambda y: seam[1] + (y - yS) * (cuff_new - seam[1]) / (sp["cuff"] - yS)
        arm_u = lambda y: np.interp(y, g.ARM_ROWS, [0.15, 1.0, 1.95])
        w_art, r_art, r_kg = g.table(A.kg, "arm", 1), g.table(A.kg, "arm", 2), g.table(kg, "arm", 2)
        w0, w1 = g.PLACE["WRISTS"]
        w = w0 + int(np.argmin(np.abs(plan[o][w0:w1] - plan[i][w0:w1])))  # the wrist

        def arm_edge(key, rn):
            if rn <= w:
                return plan[key][rn]
            drift = ((plan[o][w] + plan[i][w]) - (plan[o][w - 50] + plan[i][w - 50])) / 100
            return plan[key][w] + drift * (rn - w)
        Ss, Ds = [line[0], *line[1:4]], [seam, *[hole(p) for p in line[1:4]]]
        worst = 9.0
        for y in np.r_[np.linspace(yS + 28, sp["cuff"] - 4, 13)]:
            r, yn = int(y), float(step(y))
            rn = int(np.clip(yn, 0, H - 1))
            u = float(arm_u(y))
            arm_d, arm_n = abs(A.src[o][r] - A.src[i][r]), abs(arm_edge(o, rn) - arm_edge(i, rn))
            free = r > A.ARMPIT + 8
            px = arm_d / float(w_art(u)) if free else V
            out_d = side * (e[o][r] - A.src[o][r])
            clear = (abs(e[o][r] - e[i][r]) - arm_d) / px if free else 2 * max(out_d, 0) / px
            round_d = float(r_art(u)) + np.pi * max(clear, 0)
            change = (round_d * grow - round_d - float(r_kg(u)) + float(r_art(u))) / np.pi * 0.8 * px / 2
            out_n = max(out_d + change, 0.35 * V, abs(lift[0]) * (1 - (y - yS) / 150))
            if y > sp["cuff"] - 45:  # a buttoned cuff does not flare
                out_n = min(out_n, prev + 0.15 * V)
            prev = out_n
            Ss.append((e[o][r], y))
            Ds.append((arm_edge(o, rn) + side * out_n, yn))
            if y <= pit_y or yn < pit[1] + 14:  # the armhole points already hold this spot
                continue
            in_d = -side * (e[i][r] - A.src[i][r]) if free else 0
            x_in = arm_edge(i, rn) - side * max(in_d + change, 0.2 * V if y > e["joined"][side] else -99)
            if y <= e["joined"][side]:  # still lying against the body: meet its edge
                y_body = float(np.interp(yn, down(rows), rows))
                x_in = side_new(y_body) + side * (-7.0 if ITEM["open"] else 1.0)
            if yn > w:
                x_in = -side * max(-side * x_in, -side * plan[i][min(rn + 8, H - 1)] + 0.2 * V)
            Ss.append((e[i][r], y))
            Ds.append((x_in, yn))
            worst = min(worst, abs(Ds[-2][0] - x_in) / V - arm_n / px if free else 9)
        # loose cloth falls in one line from the shoulder; it does not trace every muscle
        Ss, Ds = np.array(Ss, float), np.array(Ds, float)
        at = [0] + [k for k in range(4, len(Ss)) if abs(Ss[k][0] - e[o][int(Ss[k][1])]) < 0.01]
        line_x = gaussian_filter1d(Ds[at, 0], 1.2, mode="nearest")
        least = np.array([arm_edge(o, int(min(v, H - 1))) + side * 0.25 * V for v in Ds[at, 1]])
        line_x = side * np.maximum(side * line_x, side * least)
        Ds[at[1:-1], 0] = line_x[1:-1]
        info["sleeve_slack"] = worst
        info["cuff%d" % side] = cuff_new
        info["pit%d" % side] = (side_new(e["joined"][side]), float(down(e["joined"][side])))
        info["edge%d" % side] = np.array([side_new(v) for v in np.interp(rows, down(rows), rows)])
        sleeves[side] = (np.array(Ss, float), np.array(Ds, float))

    # hem: follow the drawn curve
    hard = art[..., 3] > 0.5
    se = sp["side_end"]
    L, R = e["sL"][se], e["sR"][se]
    Ln, Rn = body[-1][1][-1][0], body[1][1][-1][0]
    across = lambda x: np.interp(x, [L, R], [Ln, Rn])
    # open front: a heavier body spreads it, a bigger size closes it
    half = lambda: float(np.clip(4.5 + 0.5 * ((float(trunk_round(chest_z)) - 95.1) - 2 * (s["chest"] - ref["chest"])) / 4, 1.5, 9)) * V
    cols = (0.12, 0.3, 0.5, 0.7, 0.88) if not ITEM["open"] else (0.1, 0.25, 0.75, 0.9)
    for f in cols:
        x = L + (R - L) * f
        col = np.flatnonzero(hard[:, int(x)])
        side = -1 if x < CX else 1
        body[side][0].append((x, col[-1] - 1))
        body[side][1].append((float(across(x)), float(down(col[-1] - 1))))
    collar_out = 5.0 * face  # the fuller neck of the heavy figure pushes the collar out
    for k, (x, y) in enumerate(sp["collar"]):
        side = -1 if x < CX else 1
        p = g.warp_points(A, plan, [(x, y)])[0]
        if k < 2:
            p = p + [side * collar_out, 0]
        body[side][0].append((x, y))
        body[side][1].append(tuple(p))
    pieces = {"sleeve%d" % k: v for k, v in sleeves.items()}
    if ITEM["open"]:
        for side, name, key in ((-1, "left", "pL"), (1, "right", "pR")):
            S, D = body[side]
            mean = np.mean([abs(e[key][y] - CX) for y in range(450, 700)])
            for y in (296, 340, 400, 460, 520, 580, 640, 700, sp["hem"] - 3):
                x = e[key][y]
                k = np.clip((y - 290) / 150, 0, 1)
                S.append((x, y))
                D.append((x + side * (half() - mean) * k, float(down(y))))
            pieces[name] = (np.array(S, float), np.array(D, float))
        info["opening"] = 2 * half() / V
    else:
        S, D = body[-1][0] + body[1][0], body[-1][1] + body[1][1]
        for y in (320, 370, 430, 490, 550, 610, 670):
            S.append((CX, y))
            D.append((CX, float(down(y))))
        pieces["body"] = (np.array(S, float), np.array(D, float))
        info["buttons"] = [float(down(b)) for b in sp["buttons"]]
    span = [zc for zc in (chest_z, 0.66 * H_CM, waist_z, 0.56 * H_CM, low) if g.y_of(A, zc) < hem - 20]
    info["chest_ease"], info["belly_ease"] = ease_at(chest_z), min(ease_at(q) for q in span)
    info["side"] = {s: (lambda y, s=s: side_edge(y, s)) for s in (-1, 1)}
    return pieces, info


def drop_arms(pic, plan, info, A):
    """Long sleeves cover the arm: take the bare one away so it cannot peek out."""
    pic = pic.copy()
    for side, i, t in ((-1, "iL", "tL"), (1, "iR", "tR")):
        cut = np.where(rows < A.ARMPIT + 4, plan[t], (plan[i] + plan[t]) / 2)
        end = int(info["cuff%d" % side]) - 14
        zone = ((xx < cut[:, None]) if side < 0 else (xx > cut[:, None])) & (yy > A.NECK_Y + 22) & (yy < end)
        pic[zone] = 0
    return pic


def tidy(total, info):
    """Where sleeve and body part, close hairline gaps and drop loose slivers."""
    rgb, a = total[..., :3] / np.maximum(total[..., 3:], 1e-3), total[..., 3].copy()
    disc = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    solid = (a > 0.5).astype(np.uint8)
    want = cv2.morphologyEx(cv2.morphologyEx(solid, cv2.MORPH_CLOSE, disc(13)), cv2.MORPH_OPEN, disc(11))
    want = cv2.morphologyEx(want, cv2.MORPH_CLOSE, disc(13))
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - want, connectivity=4)
    want[np.isin(lab, [i for i in range(1, n) if st[i, 4] < 200])] = 1
    for side in (-1, 1):
        x, y = info["pit%d" % side]
        near = np.exp(-(np.maximum(np.hypot(xx - x, (yy - y) * 0.55) - 24, 0) / 7) ** 2).astype(np.float32)
        box = near > 0.05
        # colourless light specks are paper or tee showing through, never this cloth
        speck = (near > 0.4) & (np.ptp(rgb, axis=-1) < 0.13) & (rgb.min(-1) > ITEM.get("pale", 0.45))
        hole = (box & (cv2.dilate(want, disc(5)) > 0) & ((a < 0.95) | speck)).astype(np.uint8)
        hole = cv2.dilate(hole, disc(5))
        unknown = np.maximum(hole, ((near > 0.001) & (a < 0.95)).astype(np.uint8))  # empty paper is no source of colour
        fixed = cv2.inpaint((np.clip(rgb, 0, 1) * 255).astype(np.uint8), unknown, 4, cv2.INPAINT_TELEA) / 255
        fixed = cv2.GaussianBlur(fixed, (0, 0), 1.0)
        mix = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.0)[..., None]
        rgb = rgb * (1 - mix) + fixed * mix
        soft = np.clip((cv2.GaussianBlur(want.astype(np.float32), (0, 0), 1.2) - 0.5) * 2 + 0.5, 0, 1)
        a = np.where(box, np.clip((a * (1 - near) + soft * near - 0.5) * 2 + 0.5, 0, 1), a).astype(np.float32)
    if "pale" in ITEM:  # pinholes left anywhere along the seams
        n, lab, st, _ = cv2.connectedComponentsWithStats((a < 0.9).astype(np.uint8), connectivity=4)
        hole = cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i, 4] < 150]).astype(np.uint8), disc(5))
        fixed = cv2.inpaint((np.clip(rgb, 0, 1) * 255).astype(np.uint8), np.maximum(hole, (a < 0.5).astype(np.uint8)), 3, cv2.INPAINT_TELEA) / 255
        rgb, a = np.where(hole[..., None] > 0, fixed, rgb), np.maximum(a, hole)
    return np.dstack([rgb * a[..., None], a]).astype(np.float32)


def cell(kg, size):
    A = g.art_for(kg)
    plan = g.body_plan(A, kg)
    pic = g.warp_body(A, plan)
    face = float(np.clip((float(kg) - 72) / 23, 0, 1.3)) if A.kind == "full" and g.SEX == "m" else 0.0
    if face:
        pic = g.round_face(pic, face)
    pieces, info = points(A, kg, plan, size, face)
    _, art, _, masks = art_of(A)
    if ITEM["open"]:
        tp, ti = g.tee_points(A, kg, plan, "M")
        inner, _, _ = g.warp_tee(A, tp, ti["chest_ease"])
        inner, _ = g.belly_and_pull(A, inner, plan, kg, ti)
        inside = (xx > info["edge-1"][:, None] + 4) & (xx < info["edge1"][:, None] - 4) | (yy > info["hem"] - 6)
        inner = inner * inside[..., None]  # it may only show in the opening and below the hem
        sh = cv2.GaussianBlur(np.roll(inner[..., 3], 7, 0), (0, 0), 6)[..., None] * 0.28 * pic[..., 3:]
        pic = g.over(np.dstack([pic[..., :3] * (1 - sh), pic[..., 3]]), inner)
    pic = drop_arms(pic, plan, info, A)
    ease = info["chest_ease"]
    order = ["sleeve-1", "sleeve1", "left", "right"] if ITEM["open"] else ["body", "sleeve-1", "sleeve1"]
    total, low, folded = np.zeros((H, W, 4), np.float32), 9.0, 0
    for name in order:
        gain = np.interp(ease, [0, 10, 28], [0.8, 1.0, 1.12]) if "sleeve" not in name else 1 + 0.02 * np.clip(info["sleeve_extra"], 0, 8)
        res, det, bad = g.warp_piece(shade(art, float(gain)) * masks[name], *pieces[name])
        total = g.over(total, res)
        low, folded = min(low, det), folded + bad
        info["fold_" + name] = bad
    if not ITEM["open"]:
        total, more = g.belly_and_pull(A, total, plan, kg, info, info["buttons"])
        info.update(more)
    total = tidy(total, info)
    a = total[..., 3] > 0.5
    bare = 0  # arm skin left showing beside the sleeve
    for side in (-1, 1):
        i, t = ("iL", "tL") if side < 0 else ("iR", "tR")
        zone = ((xx - np.where(rows < A.ARMPIT + 4, plan[t], (plan[i] + plan[t]) / 2)[:, None]) * side > 0) & (yy > A.NECK_Y + 60) & (yy < info["cuff%d" % side] - 16)
        bare += int((zone & (pic[..., 3] > 0.5) & ~cv2.dilate(a.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)).sum())
        del info["pit%d" % side], info["edge%d" % side]
    info["bare_px"] = bare
    _, _, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8))
    at = int(A.NECK_Y + 40 * A.V)
    info.update(min_det=low, folded_px=folded, loose_bits=int(((st[1:, 4] < 3000) & (st[1:, 4] > 12)).sum()),
                shoulder_px=float(pieces["sleeve1"][1][0][0] - pieces["sleeve-1"][1][0][0]), belly_px=info["side"][1](at) - info["side"][-1](at), bottom=float(info["hem"]))
    del info["side"]
    sh = cv2.GaussianBlur(np.roll(total[..., 3], 6, 0), (0, 0), 6)[..., None] * 0.3 * pic[..., 3:]
    pic = g.over(np.dstack([pic[..., :3] * (1 - sh), pic[..., 3]]), total)
    bg = np.ones((H, W, 3), np.float32) * np.float32(g.PAPER) / 255
    return pic[..., :3] + bg * (1 - pic[..., 3:]), info


def sheet(done, out, title, sizes, head, label, show=(0, 1150), cells=None):
    n_col = len(sizes)
    font = lambda n: g.ImageFont.truetype("C:/Windows/Fonts/msjhbd.ttc", n)
    x0, x1, s, left, top, gap = 190, 832, 0.8, 150, 120, 58
    cw, ch = int((x1 - x0) * s), int((show[1] - show[0]) * s)
    im = Image.new("RGB", (left + cw * n_col + 20, top + (ch + gap) * len(g.WEIGHTS)), g.PAPER)
    d = ImageDraw.Draw(im)
    d.text((24, 22), f"同一位 {H_CM:.0f} cm {'女' if g.SEX == 'f' else '男'}生 × {title}", font=font(34), fill=(50, 44, 40))
    for c, size in enumerate(sizes):
        d.text((left + cw * c + cw / 2, top - 22), head(size, sizes[size]), font=font(27), fill=(90, 78, 68), anchor="mm")
    for r, kg in enumerate(g.WEIGHTS):
        d.text((left / 2, top + (ch + gap) * r + ch / 2), f"{kg}\n公斤", font=font(32), fill=(50, 44, 40), anchor="mm", align="center")
        for c, size in enumerate(sizes):
            full = Image.fromarray((np.clip(done[kg, size][0], 0, 1) * 255).astype(np.uint8))
            if cells:
                full.crop((x0, 0, x1, H)).save(Path(cells) / f"cell-{kg}-{size}.png")
            im.paste(full.crop((x0, show[0], x1, show[1])).resize((cw, ch), Image.LANCZOS), (left + cw * c, top + (ch + gap) * r))
            text, alert = label(done[kg, size][1])
            d.text((left + cw * c + cw / 2, top + (ch + gap) * r + ch + 24), text, font=font(27), fill=(150, 82, 48) if alert else (90, 78, 68), anchor="mm")
    im.save(out)


if __name__ == "__main__":
    jobs = [(kg, size) for kg in g.WEIGHTS for size in ITEM["sizes"]]
    with ProcessPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(cell, *zip(*jobs))))

    def label(i):
        steps = ((0, "扣不起來"), (5, "緊"), (13, "貼身"), (22, "合身"), (32, "寬鬆"), (99, "很寬")) if g.SEX == "f" else ((0, "扣不起來"), (5, "緊"), (13, "貼身"), (28.5, "合身"), (38, "寬鬆"), (99, "很寬")) if not ITEM["open"] else ((5, "緊"), (13, "合身"), (24, "寬鬆"), (99, "很寬"))
        tag = next(t for lim, t in steps if i["chest_ease"] < lim)
        if g.SEX == "f":  # on her the hips are often the tightest place
            if tag not in ("緊", "扣不起來") and i["belly_ease"] < 2:
                tag = "下擺緊" if i["belly_ease"] >= -2 else "下擺扣不起來"
            return f"胸多 {i['chest_ease']:.0f}・臀多 {i['belly_ease']:.0f} cm・{tag}", "緊" in tag or "扣不" in tag
        return f"胸圍多 {i['chest_ease']:.0f} cm・{tag}", tag in ("緊", "扣不起來")

    sheet(done, sys.argv[2], ITEM["title"], ITEM["sizes"], lambda n, q: f"{n}　胸寬 {q['chest']:g}・衣長 {q['length']:g}", label, cells=sys.argv[4] if len(sys.argv) > 4 else None)
    bad = []
    for kg in g.WEIGHTS:
        q = [done[kg, z][1] for z in ITEM["sizes"]]
        for k in ("bottom", "belly_px", "shoulder_px"):
            if any(a[k] >= b[k] for a, b in zip(q, q[1:])):
                bad.append((kg, k, [round(x[k], 1) for x in q]))
    for z in ITEM["sizes"]:
        q = [done[kg, z][1]["belly_px"] for kg in g.WEIGHTS]
        if not q[0] < q[1] < q[2]:
            bad.append((z, "belly by weight", q))
    for key, (_, i) in done.items():
        print(*key, {k: np.round(v, 2).tolist() for k, v in i.items()})
        if i["folded_px"] or i["loose_bits"] or i["bare_px"] or i["sleeve_slack"] < 0.1:
            bad.append((key, "folded", i["folded_px"], "loose", i["loose_bits"], "bare", i["bare_px"], "slack", round(i["sleeve_slack"], 2)))
    print("CHECKS", "all passed" if not bad else bad)

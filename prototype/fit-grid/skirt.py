# A long work skirt in four sizes on one woman at three weights. Same bodies and rules
# as grid.py. New here: a waistband that is too wide slides down until the body stops
# it, and the size advice is checked against real people's own answers.
#   python skirt.py <body-f.json> <out.png> [folder for full-size cells]
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d

import grid as g
from grid import CX, H, H_CM, W, rows, xx, yy

# lativ 69529 stretch work skirt, https://www.lativ.com.tw/product/695290440 (flat widths)
SIZES = {
    "S": dict(waist=30.5, hip=46, length=82),
    "M": dict(waist=32, hip=49, length=82),
    "L": dict(waist=35, hip=52, length=83),
    "XL": dict(waist=38, hip=55, length=83),
}
# the same page: height, weight, waist, hips and the size each of these 14 women settled on
PEOPLE = [(148, 48, 67, 91, "S"), (151, 60, 87, 100, "XL"), (152, 50, 67, 93, "M"), (155, 48, 62, 91, "S"), (159, 52, 66, 93, "M"),
          (159, 54, 71, 93, "M"), (160, 65, 89, 98, "XL"), (161, 50, 65, 91, "S"), (163, 48, 65, 89, "S"), (163, 61, 71, 95, "L"),
          (164, 59, 78, 98, "L"), (164, 69, 86, 100, "XL"), (165, 61, 72, 98, "L"), (170, 55, 67, 94, "M")]
STRETCH = 13  # cm the elastic waist opens before it is tight; fitted to those 14 answers
# drawn: the size each drawing stands for (its hem is 0.95 of that size's hip width in both).
# TOP and HEM are the edges of the drawn cloth, where the cut-out left scraps of tank and skin
SPEC = {
    "regular": dict(drawn="M", pocket=800, TOP=[(417, 541), (460, 546), (512, 549), (565, 546), (609, 541)],
                    HEM=[(292, 1211), (316, 1218), (362, 1227), (445, 1233), (510, 1234), (569, 1233), (659, 1226), (700, 1218), (720, 1211)]),
    "full": dict(drawn="XL", pocket=852, TOP=[(402, 545), (440, 552), (512, 558), (585, 552), (622, 545)],
                 HEM=[(265, 1230), (296, 1243), (332, 1251), (375, 1261), (430, 1265), (510, 1266), (585, 1265), (640, 1261), (680, 1251), (719, 1243), (750, 1230)]),
}
HIP_BELOW = 19.0  # cm from the waistband down to where the chart measures the hips
CACHE = {}


def curve(points):
    p = np.array(points, float)
    return gaussian_filter1d(np.interp(np.arange(W), p[:, 0], p[:, 1]), 6, mode="nearest")


def art_of(kind):
    if kind not in CACHE:
        A = g.load(g.FULL if kind == "full" else g.REGULAR, wear=("shoe84",))
        sp = SPEC[kind]
        t = g.rgba(g.layers / kind / "f" / "73.png")
        top, hem = curve(sp["TOP"]), curve(sp["HEM"])
        a = ((t[..., 3] > 0.5) & (yy > top[None] + 1) & (yy < hem[None])).astype(np.uint8)
        a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
        _, lab, st, _ = cv2.connectedComponentsWithStats(a)
        a = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
        # sides: one smooth line each; the cut-out left paper specks beside the pockets
        e = {}
        y0, y1 = int(sp["TOP"][0][1]) + 5, int(sp["HEM"][0][1]) - 4
        for k, s in (("L", -1), ("R", 1)):
            line = np.array([np.flatnonzero(a[y])[0 if s < 0 else -1] for y in range(y0, y1)], float)
            line = np.interp(np.arange(len(line)), np.arange(6, len(line)), gaussian_filter1d(line[6:], 5, mode="nearest"))
            slope = (line[-1] - line[-40]) / 39
            e[k] = np.interp(rows, np.arange(y0, y1), line) + np.maximum(rows - y1, 0) * slope
        a = ((xx >= e["L"][:, None] + 1) & (xx <= e["R"][:, None] - 1) & (yy > top[None] + 1) & (yy < hem[None])).astype(np.uint8)
        blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
        col = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
        good = cv2.erode(a & (t[..., 3] > 0.9), np.ones((5, 5), np.uint8))
        rim = a - cv2.erode(a, np.ones((13, 13), np.uint8))
        mid = float(np.median(col.min(-1)[a > 0]))
        good[(rim > 0) & (col.min(-1) > mid + 0.2)] = 0
        good[(rim > 0) & (col[..., 0] - col[..., 2] < 0.1) & (yy < 640)] = 0  # grey of the tank
        good[(rim > 0) & (col[..., 0] - col[..., 1] > 0.17) & (yy > 1150)] = 0  # skin of the legs
        good = good.astype(np.float32)[..., None]
        near, wide = blur(np.dstack([col * good, good]), 2.2), blur(np.dstack([col * good, good]), 7)
        fill = np.where(near[..., 3:] > 0.03, near[..., :3] / np.maximum(near[..., 3:], 1e-3), wide[..., :3] / np.maximum(wide[..., 3:], 1e-3))
        col = np.where(good > 0, col, fill)
        soft = np.clip((blur(a.astype(np.float32), 1.4) - 0.5) * 2.4 + 0.5, 0, 1)[..., None]
        if kind == "full":  # the two drawings differ in shade: it is one and the same skirt
            col = col * g.shade_of("regular", "73") / g.shade_of("full", "73")
        CACHE[kind] = (A, np.dstack([np.clip(col, 0, 1) * soft, soft]).astype(np.float32), e, sp, top, hem)
    return CACHE[kind]


def cell(kg, size):
    kind = "full" if float(kg) > g.PLACE["HEAVY"] else "regular"
    A, art, e, sp, top, hem = art_of(kind)
    s, ref = SIZES[size], SIZES[sp["drawn"]]
    plan = g.body_plan(A, kg)
    pic = g.warp_body(A, plan)
    V, mid = A.V, int(CX)
    body = g.table(kg, "trunk", 3)
    width_ref, rt = g.table(A.kg, "trunk", 1), g.ratio(A, kg, "trunk")
    zs = np.arange(0.45 * H_CM, 0.56 * H_CM, 0.5)
    hip_body = float(max(body(z) for z in zs))
    zw = np.arange(0.58 * H_CM, 0.68 * H_CM, 0.25)
    waist_body = float(min(body(z) for z in zw))
    info = dict(waist_gap=2 * s["waist"] - waist_body, hip_ease=2 * s["hip"] - hip_body)
    info["fits"] = info["hip_ease"] > -3 and info["waist_gap"] > -20
    # a waistband wider than the waist drops until the body is as wide as it is
    z_drawn = float(g.z_of(A, top[mid]))
    down_z = np.arange(z_drawn, 0.52 * H_CM, -0.25)
    stop = [z for z in down_z if body(z) >= 2 * s["waist"] - 2]
    drop = min(z_drawn - (stop[0] if stop else down_z[-1]), 8.0) * V  # no lower than the tank's own hem
    info["drop"] = drop / V
    hem_new = top[mid] + drop + s["length"] * V
    info["hem"] = float(hem_new)
    dh = hem_new - hem[mid]
    pocket = sp["pocket"]
    down = lambda y: float(np.interp(y, [500, pocket, hem[mid] - 60, hem[mid]], [500 + drop, pocket + drop, hem_new - 60, hem_new]))

    def around(size, below):
        return float(np.interp(below, [0, HIP_BELOW], [2 * SIZES[size]["waist"], 2 * SIZES[size]["hip"]]))

    y_hip = top[mid] + HIP_BELOW * V  # row of the hip line in the drawing

    def edge(y, side):
        """Where the cloth's side lies once worn, for a row of the drawing above the hip line."""
        yn = down(y)
        z = float(g.z_of(A, yn))
        below = max(y - top[mid], 0) / V
        key = "bL" if side < 0 else "bR"
        rn = int(yn)
        px = (A.src["bR"][rn] - A.src["bL"][rn]) / float(width_ref(z))
        off = g.standout(around(size, below) - float(body(z))) * 0.9
        return CX + (A.src[key][rn] - CX) * float(rt(z)) + side * max(off, 0.35) * px

    S, D = [], []
    ends = {}
    for side, k in ((-1, "L"), (1, "R")):
        upper = np.linspace(sp["TOP"][0][1] + 5, y_hip, 9)
        new = gaussian_filter1d(np.array([edge(y, side) for y in upper]), 0.8, mode="nearest")
        for y, x in zip(upper, new):
            S.append((e[k][int(y)], y))
            D.append((x, down(y)))
        # below the hips it falls straight to a hem as wide as the size makes it
        x_hip, d_hip, d_hem = new[-1], e[k][int(y_hip)], e[k][int(hem[mid])]
        x_hem = CX + (d_hem - CX) * s["hip"] / ref["hip"]
        x_hem = side * max(side * x_hem, side * x_hip + 4 * V)
        for y in np.linspace(y_hip + 40, hem[mid] - 2, 12):
            f = (e[k][int(y)] - d_hip) / (d_hem - d_hip)
            S.append((e[k][int(y)], y))
            D.append((x_hip + (x_hem - x_hip) * f, down(y)))
        ends[side] = x_hem
    # middle: button, fly and seam stay on the centre line; waistband and hem keep their curves
    for y in np.linspace(top[mid] + 4, hem[mid] - 2, 12):
        S.append((CX, y))
        D.append((CX, down(y)))
    for f in (0.12, 0.3, 0.7, 0.88):
        for line, y_ref in ((top + 4, top[mid] + 4), (hem - 2, hem[mid] - 2)):
            r = int(np.clip(y_ref, 0, hem[mid]))
            lo, hi = e["L"][r], e["R"][r]
            x = lo + (hi - lo) * f
            lo_n, hi_n = (ends[-1], ends[1]) if y_ref > 900 else (D[0][0], D[21][0])
            S.append((x, line[int(x)]))
            D.append((lo_n + (hi_n - lo_n) * f, line[int(x)] + (dh if y_ref > 900 else drop)))
    gain = float(np.interp(info["hip_ease"], [0, 8, 20], [0.85, 1.0, 1.1]))
    a = np.maximum(art[..., 3:], 1e-3)
    low = cv2.GaussianBlur(art[..., :3], (0, 0), 22) / (cv2.GaussianBlur(art[..., 3], (0, 0), 22)[..., None] + 1e-3)
    toned = np.dstack([np.clip(low + (art[..., :3] / a - low) * gain, 0, 1) * art[..., 3:], art[..., 3]]).astype(np.float32)
    cloth, info["min_det"], info["folded_px"] = g.warp_piece(toned, np.array(S, float), np.array(D, float))
    solid = cloth[..., 3] > 0.5
    _, _, st, _ = cv2.connectedComponentsWithStats(solid.astype(np.uint8))
    at = lambda y: float(np.ptp(np.flatnonzero(solid[int(y)])))
    info.update(loose_bits=int(((st[1:, 4] < 4000) & (st[1:, 4] > 12)).sum()), hip_px=at(down(y_hip)), hem_px=at(hem_new - 40), peek_px=0)
    if info["fits"]:
        left, right = (plan["iL"] + plan["tL"]) / 2, (plan["iR"] + plan["tR"]) / 2
        arms = ((xx < left[:, None]) | (xx > right[:, None])) & (yy <= A.last_hand + 4)
        front = pic * cv2.GaussianBlur(arms.astype(np.float32), (0, 0), 0.6)[..., None]
        # shorts and thighs may not show beside the cloth; the tank stays down to the waistband
        covered = (np.maximum.accumulate(cloth[..., 3], 0) > 0.9) | ~(cloth[..., 3] > 0.9).any(0)[None]
        zone = ~arms & covered & (yy < hem_new - 60) & (yy > top[mid] + drop - 8)
        info["peek_px"] = int((zone & (pic[..., 3] > 0.5) & ~cv2.dilate(solid.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)).sum())
        pic = pic * np.where(zone, cv2.GaussianBlur(cloth[..., 3], (0, 0), 0.6), 1)[..., None].astype(np.float32)
        shade = cv2.GaussianBlur(np.roll(cloth[..., 3], 12, 0), (0, 0), 7)[..., None] * 0.34 * pic[..., 3:]
        pic = g.over(np.dstack([pic[..., :3] * (1 - shade), pic[..., 3]]), cloth)
        pic = g.over(pic, front.astype(np.float32))
    bg = np.ones((H, W, 3), np.float32) * np.float32(g.PAPER) / 255
    return pic[..., :3] + bg * (1 - pic[..., 3:]), info


def verdict(waist_gap, hip_ease):
    if hip_ease <= -3 or waist_gap <= -20:
        return "穿不下"
    if hip_ease < 0 or waist_gap < -STRETCH:
        return "緊"
    return "合身" if hip_ease <= 12 else "寬鬆" if hip_ease < 18 else "很寬"  # those 14 chose sizes 1 to 12 cm over their hips


def label(i):
    tag = verdict(i["waist_gap"], i["hip_ease"])
    hip = f"臀多 {i['hip_ease']:.0f}" if i["hip_ease"] >= 0 else f"臀少 {-i['hip_ease']:.0f}"
    waist = f"腰鬆 {i['waist_gap']:.0f}" if i["waist_gap"] > 0 else f"腰撐開 {-i['waist_gap']:.0f}"
    if tag == "穿不下":
        waist = waist.replace("撐開", "少")
    if i["drop"] > 3:
        return f"{hip}・{waist}・{tag}・下滑 {i['drop']:.0f} cm", False
    return f"{hip}・{waist} cm・{tag}", tag in ("緊", "穿不下")


def advise(waist, hips):
    """Smallest size that goes on without being tight."""
    good = [z for z, q in SIZES.items() if verdict(2 * q["waist"] - waist, 2 * q["hip"] - hips) not in ("緊", "穿不下")]
    return good[0] if good else None


if __name__ == "__main__":
    sys.argv.insert(3, "shirt-f")  # tops.py reads its item from there; only its sheet() is used
    from tops import sheet
    jobs = [(kg, size) for kg in g.WEIGHTS for size in SIZES]
    with ProcessPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(cell, *zip(*jobs))))
    sheet(done, sys.argv[2], "同一件工裝長裙", SIZES, lambda n, q: f"{n}　腰寬 {q['waist']:g}・臀寬 {q['hip']:g}", label, show=(386, 1536), cells=sys.argv[4] if len(sys.argv) > 4 else None)
    bad = []
    for kg in g.WEIGHTS:
        q = [done[kg, z][1] for z in SIZES if done[kg, z][1]["fits"]]
        for k in ("hip_px", "hem_px"):
            if any(a[k] >= b[k] for a, b in zip(q, q[1:])):
                bad.append((kg, k, [round(x[k], 1) for x in q]))
        if any(a["hem"] > b["hem"] for a, b in zip(q, q[1:])):
            bad.append((kg, "hem", [round(x["hem"], 1) for x in q]))
    for z in SIZES:
        q = [done[kg, z][1]["hip_px"] for kg in g.WEIGHTS if done[kg, z][1]["fits"]]
        if any(a >= b for a, b in zip(q, q[1:])):
            bad.append((z, "hips by weight", q))
    for key, (_, i) in done.items():
        print(*key, {k: np.round(v, 2).tolist() if k != "fits" else v for k, v in i.items()})
        if i["folded_px"] or i["loose_bits"]:
            bad.append((key, "folded", i["folded_px"], "loose", i["loose_bits"]))
    same = [advise(w, h) == z for _, _, w, h, z in PEOPLE]
    print("size advice agrees with", sum(same), "of", len(same), "people; differs for", [(p, advise(p[2], p[3])) for p, ok in zip(PEOPLE, same) if not ok])
    print("CHECKS", "all passed" if not bad else bad)

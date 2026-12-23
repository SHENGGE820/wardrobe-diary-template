# Straight trousers in three or four sizes on three body weights: his casual trousers (garment
# 22) or her jeans (garment 65), by whose body file is given. Same bodies and rules as grid.py.
# Trousers either go on or they do not, so this one also checks the hips.
#   python pants.py <body.json> <out.png> [folder for full-size cells]
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d

import grid as g
from grid import CX, H, H_CM, W, rows, xx, yy

# CACO H1NA046 straight casual trousers, https://www.caco.com.tw/product/H1NA046/11
# flat widths; the waistband is elastic and the cloth is 97% cotton, 3% elastane
SIZES = {
    "M": dict(waist=41, hip=52, thigh=31, length=99, rise=29, hem=18),
    "L": dict(waist=43, hip=55, thigh=32, length=100, rise=30, hem=19),
    "XL": dict(waist=46, hip=57, thigh=34, length=102, rise=32, hem=20),
}
GIVE = 3.0  # cm of hip the 3% elastane can give before the trousers will not pull up
SPEC = {"regular": dict(top=606, crotch=806, hem=(1402, 1402)), "full": dict(top=608, crotch=826, hem=(1394, 1379))}
if g.SEX == "f":
    # lativ 72216 women's high-waisted straight jeans, https://www.lativ.com.tw/product/722160210
    # The chart gives no rise, so the crotch stays where it is drawn.
    SIZES = {
        "S": dict(waist=33, hip=46.5, thigh=27.8, length=101, hem=20.5),
        "M": dict(waist=35.5, hip=49, thigh=29, length=102, hem=21.5),
        "L": dict(waist=38, hip=51.5, thigh=30.2, length=103, hem=22.5),
        "XL": dict(waist=41.5, hip=55, thigh=32, length=104, hem=23.5),
    }
    SPEC = {"regular": dict(top=538, crotch=757, hem=(1404, 1404)), "full": dict(top=547, crotch=766, hem=(1410, 1411))}
    # the hem of the regular drawing has holes: (first row, end of rows, leg from, to, whole piece from, to)
    HOLES = {"regular": ((1389, 1405, 365, 467, 387, 411), (1389, 1405, 546, 646, 549, 577)), "full": ()}
CACHE = {}


def clean_jeans(kind):
    """Garment 65 alone: no vest above the waistband, no background along its edges, whole hems."""
    t = g.rgba(g.layers / kind / "f" / "65.png")
    for y0, y1, x0, x1, a0, a1 in HOLES[kind]:
        for x in range(x0, x1 + 1):
            gone = np.flatnonzero(t[y0:y1, x, 3] < 0.9) + y0
            t[gone, x] = t[gone, a0 + (x - a0) % (a1 - a0)]
    col = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    grey = col[..., 0] - col[..., 2] > -0.05
    a = cv2.morphologyEx((t[..., 3] > 0.5).astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    for x in np.flatnonzero(a.any(0)):
        y = int(np.argmax(a[:, x]))
        while y < SPEC[kind]["top"] + 18 and (grey[y : y + 3, x].any() or not a[y, x]):
            a[y, x] = 0
            y += 1
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    shut = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    a = np.where(np.abs(xx - CX) < 25, a, shut)  # but leave the gap between the legs open
    _, lab, st, _ = cv2.connectedComponentsWithStats(a)
    a = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
    rim = a - cv2.erode(a, np.ones((9, 9), np.uint8)) > 0
    inner = cv2.erode(a & (t[..., 3] > 0.9), np.ones((3, 3), np.uint8)).astype(np.float32)[..., None]
    inner *= 1 - (rim & grey)[..., None].astype(np.float32)
    near, wide = blur(np.dstack([col * inner, inner]), 2.2), blur(np.dstack([col * inner, inner]), 7)
    fill = np.where(near[..., 3:] > 0.03, near[..., :3] / np.maximum(near[..., 3:], 1e-3), wide[..., :3] / np.maximum(wide[..., 3:], 1e-3))
    soft = np.clip((blur(a.astype(np.float32), 1.8) - 0.5) * 2.4 + 0.5, 0, 1)[..., None]
    return a, np.dstack([np.clip(np.where(inner > 0, col, fill), 0, 1) * soft, soft]).astype(np.float32)


def halves(e, sp):
    """Her jeans are moved one leg at a time: drawn apart, worn close together, one spline for both would fold.
    The left piece runs a little past the middle, under the right one."""
    mid = np.where(rows > sp["crotch"], (e["l"] + e["r"]) / 2, CX)[:, None]
    top = yy <= sp["crotch"]
    soft = lambda m: cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2)[..., None]
    return {-1: soft(xx < mid + 30 * top), 1: soft(xx > mid - 10 * top)}


def clean_trousers(kind):
    """Garment 22 alone."""
    t = g.rgba(g.layers / kind / "m" / "22.png")
    a = cv2.morphologyEx((t[..., 3] > 0.5).astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    _, lab, st, _ = cv2.connectedComponentsWithStats(a)
    a = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    # scraps of the grey tank still hang on the waistband: trim each column down to tan cloth
    flat = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    grey = (flat[..., 0] - flat[..., 2] < 0.13)
    for x in np.flatnonzero(a.any(0)):
        y = int(np.argmax(a[:, x]))
        while y < SPEC[kind]["top"] + 8 and (grey[y : y + 3, x].any() or not a[y, x]):
            a[y, x] = 0
            y += 1
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    n, holes, st, _ = cv2.connectedComponentsWithStats(1 - a, connectivity=4)
    a[np.isin(holes, [i for i in range(1, n) if st[i, 4] < 300])] = 1  # pinholes
    blur = lambda v, k: cv2.GaussianBlur(v, (0, 0), k)
    inner = cv2.erode(a & (t[..., 3] > 0.9), np.ones((5, 5), np.uint8)).astype(np.float32)[..., None]
    col = t[..., :3] / np.maximum(t[..., 3:], 1e-3)
    mid = float(np.median(col.min(-1)[a > 0]))  # white slivers left by the cut-out take the cloth's colour
    inner *= 1 - cv2.dilate((col.min(-1) > mid + 0.24).astype(np.uint8), np.ones((3, 3), np.uint8))[..., None].astype(np.float32)
    plain = col[..., 0] - col[..., 2] < 0.08  # grey or black is background, this cloth is tan
    rim = a - cv2.erode(a, np.ones((11, 11), np.uint8)) > 0
    inner *= 1 - (plain & (rim | (col.mean(-1) > 0.35)))[..., None].astype(np.float32)
    near, wide = blur(np.dstack([col * inner, inner]), 2.2), blur(np.dstack([col * inner, inner]), 7)
    fill = np.where(near[..., 3:] > 0.03, near[..., :3] / np.maximum(near[..., 3:], 1e-3), wide[..., :3] / np.maximum(wide[..., 3:], 1e-3))
    col = np.where(inner > 0, col, fill)
    soft = np.clip((blur(a.astype(np.float32), 1.8) - 0.5) * 2.4 + 0.5, 0, 1)[..., None]
    return a, np.dstack([np.clip(col, 0, 1) * soft, soft]).astype(np.float32)


def art_of(kind):
    """Bare-legged figure with shoes, and the trousers as their own cleaned layer."""
    if kind not in CACHE:
        A = g.load(g.FULL if kind == "full" else g.REGULAR, wear=("shoe84",) if g.SEX == "f" else ("shoe40",))
        a, art = clean_jeans(kind) if g.SEX == "f" else clean_trousers(kind)
        sp = SPEC[kind]
        e = {k: np.full(H, np.nan) for k in ("L", "l", "r", "R")}
        for y in range(sp["top"], max(sp["hem"])):
            on = np.flatnonzero(a[y])
            one, two = on[on < CX], on[on > CX]
            split = len(g.runs(a[y] > 0)) > 1 and y > sp["crotch"]
            if len(one) and y < sp["hem"][0] - 3:  # the last few rows are ragged
                e["L"][y] = one[0]
                e["l"][y] = one[-1] if split else np.nan
            if len(two) and y < sp["hem"][1] - 3:
                e["R"][y] = two[-1]
                e["r"][y] = two[0] if split else np.nan
        for k, v in e.items():
            ok = np.isfinite(v)
            e[k] = gaussian_filter1d(np.interp(rows, rows[ok], v[ok]), 3, mode="nearest")
        CACHE[kind] = (A, art, e, sp)
    return CACHE[kind]


def cell(kg, size):
    kind = "full" if float(kg) > g.PLACE["HEAVY"] else "regular"
    A, art, e, sp = art_of(kind)
    s = SIZES[size]
    plan = g.body_plan(A, kg)
    pic = g.warp_body(A, plan)
    if kind == "full" and g.SEX == "m":
        pic = g.round_face(pic, float(np.clip((float(kg) - 72) / 23, 0, 1.3)))
    V = A.V
    trunk_round, width = g.table(kg, "trunk", 3), g.table(kg, "trunk", 1)
    leg_round, leg_w, width_ref = g.table(kg, "leg", 2), g.table(kg, "leg", 1), g.table(A.kg, "trunk", 1)
    rt = g.ratio(A, kg, "trunk")
    z_waist = float(g.z_of(A, sp["top"]))
    zs = np.arange(0.45 * H_CM, 0.56 * H_CM, 0.5)
    hip_body = float(max(trunk_round(q) for q in zs))
    z_hip = float(zs[np.argmax([trunk_round(q) for q in zs])])
    waist_body = float(trunk_round(z_waist)) if g.SEX == "m" else min(float(trunk_round(q)) for q in np.arange(0.55 * H_CM, 0.68 * H_CM, 0.5))  # her jeans sit at the narrowest place
    info = dict(waist_gap=2 * s["waist"] - waist_body, hip_ease=2 * s["hip"] - hip_body)
    # vertical: waistband stays put, crotch hangs by the rise, hem by the length
    crotch = sp["crotch"] + (s["rise"] - SIZES["M"]["rise"] if "rise" in s else 0) * V
    hem = sp["top"] + (s["length"] - 1.0) * V  # the outside seam runs about 1 cm longer than straight down
    hem = min(hem, A.SOLE - 1.2 * V)
    info["hem"] = hem
    z_crotch = float(g.z_of(A, crotch))
    S, D = [], []

    def hip_edge(y, side):
        z = float(g.z_of(A, y))
        cloth = float(np.interp(z, [z_crotch, z_hip, z_waist], [2 * s["hip"], 2 * s["hip"], 2 * s["waist"]]))
        ease = cloth - float(trunk_round(z)) if g.SEX == "m" else float(np.interp(z, [z_hip, z_waist], [info["hip_ease"], info["waist_gap"]]))
        r = int(y)
        key = "bL" if side < 0 else "bR"
        px = (A.src["bR"][r] - A.src["bL"][r]) / float(width_ref(z))
        out = max(ease, 0) / (2 * np.pi) * 0.9 + 0.35  # elastic pulls in no further than its relaxed length
        return CX + (A.src[key][r] - CX) * float(rt(z)) + side * out * px

    apart, both = {}, g.SEX == "m"
    down = lambda y, side: float(np.interp(y, [sp["top"], sp["crotch"], sp["hem"][0 if side < 0 else 1]], [sp["top"], crotch, hem]))
    for side, o, i in ((-1, "L", "l"), (1, "R", "r")):
        for y in np.linspace(sp["top"], sp["crotch"] - 14, 7):
            yn = down(y, side)
            S.append((e[o][int(y)], y))
            D.append((hip_edge(yn, side), yn))
        x_hip = D[-1][0]
        Sl, Dl, widths = ([], [], []) if not both else (S, D, None)
        end = sp["hem"][0 if side < 0 else 1]
        for k, y in enumerate(np.linspace(sp["crotch"] + 22, end - 2, 20)):
            yn = down(y, side)
            r, rn = int(y), int(min(yn, H - 1))
            z = max(float(g.z_of(A, yn)), 14.0)  # above the ankle bone: below it the table measures the foot
            if not both:
                z = min(z, 0.4625 * H_CM)  # right under the crotch the table measures only part of the thigh
            f = np.clip((crotch - yn) / (crotch - hem), 0, 1)
            cloth = 2 * (s["hem"] + (s["thigh"] - s["hem"]) * (1 - f) ** 1.25)
            free = max(cloth - float(leg_round(z)), 0)
            wide = (float(leg_w(z)) + max(free / np.pi * 0.85, 0.5)) * V
            if not both:  # denim falls from the thigh instead of following the leg in at the knee
                widths.append(wide)
                z1, f1 = max(float(g.z_of(A, hem)), 14.0), 2 * s["hem"]
                last = (float(leg_w(z1)) + max((f1 - float(leg_round(z1))) / np.pi * 0.85, 0.5)) * V
                wide = max(wide, wide + 0.75 * (max(widths[:3]) * (1 - f) + last * f - wide))
            # the leg keeps the drawn lean, moved by how far this body's own leg moved
            shift = ((plan["tL"][rn] + plan["nL"][rn]) - (A.src["tL"][r] + A.src["nL"][r])) / 2 if side < 0 else ((plan["tR"][rn] + plan["nR"][rn]) - (A.src["tR"][r] + A.src["nR"][r])) / 2
            mid = (e[o][r] + e[i][r]) / 2 + shift * (1 - f)
            xo, xi = mid + side * wide / 2, mid - side * wide / 2
            blend = np.clip(k / 5, 0, 1)
            xo = x_hip * (1 - blend) + xo * blend
            gap = 1.5 + 16 * f ** 0.8 * np.clip(1.2 - wide / (15 * V), 0.15, 1)
            xi = side * max(side * xi, side * (CX + side * gap))
            q = r if both else min(r, end - 14)  # the rolled hem has round corners: go by the leg above it
            Sl += [(e[o][q], y), (e[i][q], y), ((e[o][q] + e[i][q]) / 2, y)]
            Dl += [(xo, yn), (xi, yn), ((xo + xi) / 2, yn)]
        apart[side] = (Sl, Dl)
    top_mid = float(np.flatnonzero(art[:, int(CX), 3] > 0.5)[0])
    S += [(CX, top_mid), (CX, (sp["top"] + sp["crotch"]) / 2), (CX, sp["crotch"])]
    D += [(CX, sp["top"] + (top_mid - sp["top"])), (CX, (sp["top"] + crotch) / 2), (CX, crotch)]
    gain = float(np.interp(info["hip_ease"], [0, 8, 24], [0.75, 1.0, 1.15]))
    a = np.maximum(art[..., 3:], 1e-3)
    low = cv2.GaussianBlur(art[..., :3], (0, 0), 22) / (cv2.GaussianBlur(art[..., 3], (0, 0), 22)[..., None] + 1e-3)
    toned = np.dstack([np.clip(low + (art[..., :3] / a - low) * gain, 0, 1) * art[..., 3:], art[..., 3]]).astype(np.float32)
    if both:
        cloth, info["min_det"], info["folded_px"] = g.warp_piece(toned, np.array(S, float), np.array(D, float))
    else:
        cloth, info["min_det"], info["folded_px"] = np.zeros((H, W, 4), np.float32), 9.0, 0
        for side, keep in halves(e, sp).items():
            piece, det, bad = g.warp_piece(toned * keep, np.array(S + apart[side][0], float), np.array(D + apart[side][1], float))
            cloth = g.over(cloth, piece)
            info["min_det"], info["folded_px"] = min(info["min_det"], det), info["folded_px"] + bad
        S, D = S + apart[-1][0] + apart[1][0], D + apart[-1][1] + apart[1][1]
    # one clean hem per leg, arched over the instep as it is drawn
    for side in (-1, 1):
        xs = [d[0] for q, d in zip(S, D) if d[1] > hem - 3 and (d[0] - CX) * side > 0]
        lo, hi = min(xs), max(xs)
        u = np.clip((xx - (lo + hi) / 2) / ((hi - lo) / 2), -1.3, 1.3)
        line = hem - 5 + 5 * u**2 - 8 * np.maximum(np.abs(u) - 0.9, 0) * 4
        keep = np.clip(line - yy + 0.5, 0, 1)
        cloth = np.where((((xx - CX) * side > 0) & (yy > hem - 30))[..., None], cloth * keep[..., None], cloth).astype(np.float32)
    solid = cloth[..., 3] > 0.5
    _, _, st, _ = cv2.connectedComponentsWithStats(solid.astype(np.uint8))
    at = lambda y: float(np.ptp(np.flatnonzero(solid[int(y)])))
    leg = lambda y: float((solid[int(y)] & (np.arange(W) < CX)).sum())
    info.update(loose_bits=int(((st[1:, 4] < 4000) & (st[1:, 4] > 12)).sum()), hip_px=at(g.y_of(A, z_hip)), leg_px=leg(crotch + 120), hem_px=leg(hem - 14))
    info["fits"] = info["hip_ease"] > -GIVE and (g.SEX == "m" or info["waist_gap"] > -14)
    if info["fits"]:
        # neither the grey shorts nor bare leg may show beside the cloth; the shoes stay
        left, right = (plan["iL"] + plan["tL"]) / 2, (plan["iR"] + plan["tR"]) / 2
        zone = (yy > sp["top"] + 6) & (yy < hem - 4) & (((xx > left[:, None]) & (xx < right[:, None])) | (yy > A.last_hand + 4))
        below = np.maximum.accumulate(cloth[..., 3], 0) > 0.9  # keep the tank right down to the waistband
        aside = ~(cloth[..., 3] > 0.9).any(0)[None]
        if g.SEX == "f":  # high waist: beside the jeans nothing of the vest or the shorts is left
            there = cloth[..., 3] > 0.9
            aside = aside | ~there & ((np.maximum.accumulate(there, 1) == 0) | (np.maximum.accumulate(there[:, ::-1], 1)[:, ::-1] == 0)) & there.any(1)[:, None]
        zone &= below | aside
        shoe = (yy > hem - 60) & (pic[..., 2] / np.maximum(pic[..., 3], 1e-3) > 0.66)
        pic = pic * np.where(zone & ~shoe, cv2.GaussianBlur(cloth[..., 3], (0, 0), 0.6), 1)[..., None].astype(np.float32)
        pic = g.over(pic, cloth)
    bg = np.ones((H, W, 3), np.float32) * np.float32(g.PAPER) / 255
    return pic[..., :3] + bg * (1 - pic[..., 3:]), info


def label(i):
    if not i["fits"]:
        return (f"臀圍少 {-i['hip_ease']:.0f}" if i["hip_ease"] < 0 else f"腰圍少 {-i['waist_gap']:.0f}") + " cm・穿不下", True
    tag = next(t for lim, t in ((2, "緊"), (12.01, "合身"), (18, "寬鬆"), (99, "很寬")) if i["hip_ease"] < lim)
    if i["waist_gap"] < (-10 if g.SEX == "m" else -4.5):
        tag = "緊"
    waist = f"腰鬆 {i['waist_gap']:.0f}" if i["waist_gap"] > 0 else f"腰撐開 {-i['waist_gap']:.0f}"
    hip = f"臀多 {i['hip_ease']:.0f}" if i["hip_ease"] >= 0 else f"臀少 {-i['hip_ease']:.0f}"
    return f"{hip}・{waist} cm・{tag}", tag == "緊"


if __name__ == "__main__":
    sys.argv.insert(3, "shirt")  # tops.py reads its item from there; only its sheet() is used
    from tops import sheet
    jobs = [(kg, size) for kg in g.WEIGHTS for size in SIZES]
    with ProcessPoolExecutor(3) as pool:
        done = dict(zip(jobs, pool.map(cell, *zip(*jobs))))
    sheet(done, sys.argv[2], "同一件直筒褲（鬆緊腰）" if g.SEX == "m" else "同一件高腰直筒牛仔褲", SIZES, lambda n, q: f"{n}　臀寬 {q['hip']}・褲長 {q['length']}", label, show=(386, 1536), cells=sys.argv[4] if len(sys.argv) > 4 else None)
    bad = []
    for kg in g.WEIGHTS:
        q = [done[kg, z][1] for z in SIZES if done[kg, z][1]["fits"]]
        for k in ("hem", "hip_px", "leg_px", "hem_px"):
            # a thigh that fills both sizes makes the legs equally wide; they may never get narrower
            # and past the soles they cannot get longer
            if any(a[k] > b[k] or (a[k] == b[k] and k != "leg_px" and a["hem"] < b["hem"]) for a, b in zip(q, q[1:])):
                bad.append((kg, k, [round(x[k], 1) for x in q]))
    for key, (_, i) in done.items():
        print(*key, {k: np.round(v, 2).tolist() if k != "fits" else v for k, v in i.items()})
        if i["folded_px"] or i["loose_bits"]:
            bad.append((key, "folded", i["folded_px"], "loose", i["loose_bits"]))
    print("CHECKS", "all passed" if not bad else bad)

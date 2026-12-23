# Packs what the app needs to draw these garments on any height, weight and size:
# the cleaned drawings cut into pieces, their traced edges, and the body tables.
# The app's own port of the drawing rules is mirror/fit-engine.mjs.
#   python export_app.py            writes mirror/fit-data.json and mirror/assets/fit/
#   python export_app.py check DIR  also renders reference layers for test-fit-engine.mjs
import base64
import json
import subprocess
import sys
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
app = here.parent.parent / "mirror"
BODY = {"m": here / "bodies-m.json", "f": here / "bodies-f.json"}
JOBS = [("m", "figure"), ("m", "tee"), ("m", "shirt"), ("m", "jacket"), ("m", "pants"), ("f", "figure"), ("f", "tee-f"), ("f", "shirt-f"), ("f", "pants-f"), ("f", "skirt")]
SCALE = (662, 992)  # the app's figures are the 1024 x 1536 drawings at this size (prototype/layered/export.mjs)
CHECKS = {"tee": [("55", "M"), ("72", "L"), ("95", "M")], "shirt": [("55", "L"), ("72", "M"), ("95", "XL")], "jacket": [("72", "M"), ("95", "L")],
          "pants": [("55", "M"), ("72", "L"), ("95", "XL")], "shirt-f": [("48", "S"), ("57", "M"), ("66", "XL")], "skirt": [("48", "S"), ("57", "L"), ("66", "XL")],
          "tee-f": [("48", "S"), ("57", "M"), ("66", "L")], "pants-f": [("48", "M"), ("57", "S"), ("66", "XL")]}


def worker(sex, item, tmp, checks):
    sys.argv = ["x", str(BODY[sex]), "", item if item in ("shirt", "jacket", "shirt-f") else "shirt" if sex == "m" else "shirt-f"]
    sys.path.insert(0, str(here))
    import cv2
    import numpy as np
    from PIL import Image

    import grid as g

    def small(a):
        """Premultiplied float layer at the app's scale."""
        return np.dstack([np.array(Image.fromarray(a[..., k].astype(np.float32), "F").resize(SCALE, Image.LANCZOS)) for k in range(4)]).clip(0, 1)

    def pack(v):
        """A row-by-row edge: first row, then 1/16 px steps as base64 int16."""
        v = np.asarray(v, float)
        ok = np.flatnonzero(np.isfinite(v))
        return [int(ok[0]), base64.b64encode(np.round(v[ok[0]:ok[-1] + 1] * 16).astype("<i2").tobytes()).decode()]

    def save(name, a, crop=True):
        s = small(a)
        a8 = np.round(s[..., 3] * 255)
        ys, xs = np.flatnonzero((a8 > 3).any(1)), np.flatnonzero((a8 > 3).any(0))
        box = [int(xs[0]), int(ys[0]), int(np.ptp(xs)) + 1, int(np.ptp(ys)) + 1]
        s = s[box[1]:box[1] + box[3], box[0]:box[0] + box[2]]
        rgb = np.where(s[..., 3:] > 0.02, s[..., :3] / np.maximum(s[..., 3:], 1e-3), 0).clip(0, 1)
        rgba = np.round(np.dstack([rgb, s[..., 3]]) * 255).astype(np.uint8)
        Image.fromarray(rgba, "RGBA").save(tmp / (name + ".webp"), quality=90, alpha_quality=95, method=6)
        return box

    plain = lambda q: {str(k): plain(v) for k, v in q.items()} if isinstance(q, dict) else [plain(v) for v in q] if isinstance(q, (list, tuple)) else float(q) if isinstance(q, np.floating) else int(q) if isinstance(q, np.integer) else q
    kinds = {"regular": g.REGULAR, "full": g.FULL}
    out = {}
    if item == "figure":
        manifest = json.load(open(app / "mannequins.json", encoding="utf8"))["types"]
        bare = ("shoe40",) if sex == "m" else ("shoe84",)
        for kind, spec in kinds.items():
            votes = []
            for name in ("0", "22", "10") if sex == "m" else ("52", "65", "73"):
                s = np.round(small(g.rgba(g.layers / kind / sex / (name + ".png")))[..., 3] * 255) > 8
                box = manifest[kind][sex]["layers"][name]
                votes.append((box[0] - int(np.flatnonzero(s.any(0))[0]), box[1] - int(np.flatnonzero(s.any(1))[0])))
            offset = max(set(votes), key=votes.count)
            print(sex, kind, "offset", offset, "from", votes)
            A, B = g.load(spec), g.load(spec, wear=bare)
            r = range(A.NECK_Y, g.PLACE["REACH"])
            edge = np.full((2, g.H), np.nan)
            for y in r:
                q = g.runs(A.solid[y])
                edge[:, y] = q[0][0], q[-1][1]
            keys = ("oL", "iL", "tL", "nL", "nR", "tR", "iR", "oR", "bL", "bR")
            out[kind] = dict(offset=list(offset), top=int(A.TOP), sole=int(A.SOLE), spec=plain(spec),
                             worn={k: pack(A.src[k]) for k in keys}, wornHand=int(A.last_hand),
                             bare={k: pack(B.src[k]) for k in keys if not np.array_equal(A.src[k], B.src[k])}, bareHand=int(B.last_hand),
                             edgeL=pack(edge[0]), edgeR=pack(edge[1]))
        bodies = {}
        for kg, b in g.data["bodies"].items():
            t, l, a = (np.array(b[k]) for k in ("trunk", "leg", "arm"))
            z, zl, u = np.arange(70, g.H_CM - 1, 1.0), np.arange(4, 82, 1.0), np.linspace(0.15, 1.95, 37)
            even = lambda x, q, c: np.round(np.interp(x, q[:, 0], q[:, c]), 2).tolist()
            bodies[kg] = dict(width=even(z, t, 1), round=even(z, t, 3), front=even(z, t, 4), legWidth=even(zl, l, 1), legRound=even(zl, l, 2), armWidth=even(u, a, 1), armRound=even(u, a, 2))
        out = dict(height=g.H_CM, place=plain(g.PLACE), kinds=out, bodies=bodies)
    elif item == "tee":
        for kind, spec in kinds.items():
            A = g.load(spec)
            out[kind] = dict(boxes={n: save(f"tee-{kind}-{n}", A.tee * m) for n, m in A.masks.items()})
        out = dict(kinds=out, sizes=g.SIZES)
    elif item == "tee-f":
        for kind, spec in kinds.items():
            A = g.add_tee(g.load(spec))
            own = {k: v for k, v in g.TEE_F[kind].items() if k not in ("UNDER", "SIDES", "TUCK", "CUT_Y", "SEAMS")}
            out[kind] = dict(spec=plain(dict(own, SIDE=A.SIDE, OUT=A.OUT)), boxes={n: save(f"tee-f-{kind}-{n}", A.tee * m) for n, m in A.masks.items()})
        out = dict(kinds=out, sizes=g.SIZES)
    elif item in ("shirt", "jacket", "shirt-f"):
        import tops
        for kind, spec in kinds.items():
            A = g.load(spec)
            sp, art, e, masks = tops.art_of(A)
            hard = art[..., 3] > 0.5
            L, R = e["sL"][sp["side_end"]], e["sR"][sp["side_end"]]
            hem = []
            for f in (0.12, 0.3, 0.5, 0.7, 0.88) if not tops.ITEM["open"] else (0.1, 0.25, 0.75, 0.9):
                x = L + (R - L) * f
                hem.append([float(x), int(np.flatnonzero(hard[:, int(x)])[-1] - 1)])
            out[kind] = dict(spec=plain(sp), joined=plain(e["joined"]), hemLine=hem, edges={k: pack(v) for k, v in e.items() if k != "joined" and np.isfinite(v).any()},
                             boxes={n: save(f"{item}-{kind}-{n}", art * m) for n, m in masks.items()})
        out = dict(kinds=out, sizes=tops.ITEM["sizes"], open=tops.ITEM["open"], under=tops.ITEM["under"], cap=tops.ITEM.get("cap", 0), pale=tops.ITEM.get("pale", 0))
    elif item in ("pants", "pants-f"):
        import pants
        for kind in kinds:
            A, art, e, sp = pants.art_of(kind)
            out[kind] = dict(spec=plain(sp), topMid=int(np.flatnonzero(art[:, int(g.CX), 3] > 0.5)[0]), edges={k: pack(v) for k, v in e.items()},
                             boxes={n: save(f"{item}-{kind}-{n}", art * m) for n, m in ({"cloth": 1} if item == "pants" else dict(zip(("left", "right"), pants.halves(e, sp).values()))).items()})
        out = dict(kinds=out, sizes=pants.SIZES)
    elif item == "skirt":
        import skirt
        for kind in kinds:
            A, art, e, sp, top, hem = skirt.art_of(kind)
            mid, lines = int(g.CX), []
            for f in (0.12, 0.3, 0.7, 0.88):
                pair = []
                for line, ref in ((top + 4, top[mid] + 4), (hem - 2, hem[mid] - 2)):
                    r = int(np.clip(ref, 0, hem[mid]))
                    x = e["L"][r] + (e["R"][r] - e["L"][r]) * f
                    pair.append([float(x), float(line[int(x)])])
                lines.append([f, *pair])
            out[kind] = dict(spec=dict(drawn=sp["drawn"], pocket=sp["pocket"], top=float(top[mid]), hem=float(hem[mid]), start=sp["TOP"][0][1] + 5), lines=lines,
                             edges={k: pack(v) for k, v in e.items()}, boxes={"cloth": save(f"skirt-{kind}-cloth", art)})
        out = dict(kinds=out, sizes=skirt.SIZES)
    json.dump(out, open(tmp / f"{sex}-{item}.json", "w"))

    if checks and item in CHECKS:  # what the Python rules draw, for the port to be compared with
        done, warp, over = {}, g.warp_piece, g.over
        for kg, size in CHECKS[item]:
            calls = []

            def watch(art, S, D, calls=calls):
                calls.append((np.round(S, 3).tolist(), np.round(D, 3).tolist()))
                return warp(art, S, D)

            seen = []

            def look(dst, src, seen=seen):
                seen.append(src)
                return over(dst, src)

            mod = {"tee": g, "tee-f": g, "pants-f": sys.modules.get("pants"), "pants": sys.modules.get("pants"), "skirt": sys.modules.get("skirt")}.get(item, sys.modules.get("tops"))
            g.warp_piece, g.over = watch, look
            pic, info = mod.cell(kg, size)
            g.warp_piece, g.over = warp, over
            cloth = {"skirt": -2}.get(item, -1)  # the garment is the last layer put on the figure (the skirt has the arms after it)
            s = small(seen[cloth])
            Image.fromarray(np.round(np.dstack([np.where(s[..., 3:] > 0.02, s[..., :3] / np.maximum(s[..., 3:], 1e-3), 0).clip(0, 1), s[..., 3]]) * 255).astype(np.uint8), "RGBA").save(checks / f"{item}-{kg}-{size}.png")
            Image.fromarray(np.round(pic.clip(0, 1) * 255).astype(np.uint8)).resize(SCALE, Image.LANCZOS).save(checks / f"{item}-{kg}-{size}-full.png")
            keep = {k: float(v) for k, v in info.items() if isinstance(v, (int, float, np.floating, np.integer))}
            done[f"{kg}-{size}"] = dict(calls=calls, info=keep)
        json.dump(done, open(checks / f"{item}.json", "w"))


if __name__ == "__main__":
    if sys.argv[1:2] == ["worker"]:
        worker(sys.argv[2], sys.argv[3], Path(sys.argv[4]), Path(sys.argv[5]) if len(sys.argv) > 5 else None)
        sys.exit()
    checks = Path(sys.argv[2]).resolve() if sys.argv[1:2] == ["check"] else None
    if checks:
        checks.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        for some in (JOBS[:4], JOBS[4:7], JOBS[7:]):  # four at a time
            run = [subprocess.Popen([sys.executable, "-W", "ignore", "-X", "utf8", __file__, "worker", sex, item, str(tmp), *([str(checks)] if checks else [])]) for sex, item in some]
            if any([p.wait() for p in run]):
                sys.exit("a worker failed")
        read = lambda n: json.load(open(tmp / (n + ".json")))
        data = dict(scale=[SCALE[0] / 1024, SCALE[1] / 1536], figures={s: read(s + "-figure") for s in "mf"},
                    garments={item: dict(line=sex, **read(f"{sex}-{item}")) for sex, item in JOBS if item != "figure"})
        (app / "assets/fit").mkdir(parents=True, exist_ok=True)
        for old in (app / "assets/fit").glob("*.webp"):
            old.unlink()
        for f in tmp.glob("*.webp"):
            (app / "assets/fit" / f.name).write_bytes(f.read_bytes())
        text = json.dumps(data, separators=(",", ":"))
        (app / "fit-data.json").write_text(text + "\n", encoding="utf8")
        size = sum(f.stat().st_size for f in (app / "assets/fit").glob("*.webp"))
        if checks:  # a short version kept with the project: test-fit-engine.mjs reads it
            short = {}
            for item in CHECKS:
                short[item] = {}
                for name, c in json.load(open(checks / f"{item}.json")).items():
                    calls = c["calls"][3 if item == "jacket" else 0:]  # the tee under the jacket comes first
                    ease = [round(c["info"].get(a, c["info"].get(b)), 2) for a, b in (("chest_ease", "hip_ease"), ("belly_ease", "waist_gap"))]
                    short[item][name] = dict(points=[[[round(v, 1) for v in (*s, *d)] for s, d in zip(S, D)] for S, D in calls], ease=ease)
            (here / "app-check.json").write_text(json.dumps(short, separators=(",", ":")) + "\n", encoding="utf8")
        print(f"fit-data.json {len(text) / 1024:.0f} KB, {len(list((app / 'assets/fit').glob('*.webp')))} pieces {size / 1024:.0f} KB")

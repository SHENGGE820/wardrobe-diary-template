# Measures adult bodies of one height at several weights with Anny
# (NAVER, Apache-2.0; MakeHuman assets CC0) and writes body.json.
#   python body.py <out.json> [height_cm] [kg kg kg ...] [female]
# A weight may carry the waist and hips real people have at it (kg=waist/hip): then the
# body is solved to match those too, for example 48=62/90.5. A third number is their chest;
# it only rescales the girth around the chest (Anny has no control for it), not the shape.
# All sizes in cm. Heights are measured up from the soles.
import json
import sys

import numpy as np
import torch
import trimesh
from scipy.optimize import least_squares
from scipy.spatial import ConvexHull

import anny
from anny.anthropometry import Anthropometry

female = "female" in sys.argv
sys.argv = [a for a in sys.argv if a != "female"]
out = sys.argv[1]
height = float(sys.argv[2]) if len(sys.argv) > 2 else 178.0
weights = [float(k.split("=")[0]) for k in sys.argv[3:]] or [55.0, 72.0, 95.0]
girths = {float(k.split("=")[0]): [float(q) for q in k.split("=")[1].split("/")] for k in sys.argv[3:] if "=" in k}

model = anny.Anny(phenotypes="all", local_changes="default", extrapolate_phenotypes=True).to(dtype=torch.float32)
measure = Anthropometry(model)
identity = torch.eye(4)[None, None].repeat(1, model.bone_count, 1, 1)
# Adult (2/3 is the "young" adult anchor), untrained build: at muscle 0.3 the
# weight axis spans about 55-95 kg at 178 cm without extrapolating. Only height and
# weight are solved for, so the three bodies differ by weight alone.
FIXED = dict(gender=1.0 if female else 0.0, age=2 / 3, muscle=0.3, proportions=0.6, asian=1.0, african=0.0, caucasian=0.0)


def body(h, w, waist=0.0, hips=0.0):
    pheno = {k: 0.5 for k in model.phenotype_labels}
    pheno.update({k: v for k, v in FIXED.items() if k in pheno})
    pheno.update(height=float(h), weight=float(w))
    with torch.no_grad():
        local = {"measure-waist-circ-incr": float(waist), "measure-hips-circ-incr": float(hips)} if waist or hips else None
        o = model(pose_parameters=identity, phenotype_kwargs=pheno, local_changes_kwargs=local)
    return o


def error(p, kg):
    m = measure(body(*p)["rest_vertices"])
    return [float(m["height"]) * 100 - height, (float(m["mass"]) - kg) * 1.0]


bone_of = model.vertex_bone_indices.cpu().numpy()[
    np.arange(model.vertex_bone_weights.shape[0]), model.vertex_bone_weights.cpu().numpy().argmax(1)
]
names = [model.bone_labels[i] for i in bone_of]
ARM = ("upperarm", "lowerarm", "wrist", "finger", "metacarpal", "hand", "shoulder")
LEG = ("upperleg", "lowerleg", "foot", "toe")


def part(name):
    n = name.lower()
    side = "L" if n.endswith(".l") else "R" if n.endswith(".r") else ""
    if any(k in n for k in ARM[:-1]):
        return "arm" + side
    if any(k in n for k in LEG):
        return "leg" + side
    if any(k in n for k in ("head", "neck", "jaw", "eye", "special", "oris", "levator", "temporalis", "tongue", "risorius")):
        return "head"
    return "torso"


parts = np.array([part(n) for n in names])
faces = model.faces.cpu().numpy()


def sub(v, keep):
    f = faces[keep[faces].all(1)]
    return trimesh.Trimesh(v, f, process=False)


def ring(mesh, origin, normal):
    s = trimesh.intersections.mesh_plane(mesh, normal, origin)
    return s.reshape(-1, 3) if len(s) else None


def perimeter(p2):
    return float(ConvexHull(p2).area)


def girth(v, lo, hi, best):
    """Smallest or largest way around the trunk between two heights."""
    torso = sub(v, np.isin(parts, ["torso", "legL", "legR"]))
    return best(perimeter(ring(torso, [0, 0, z], [0, 0, 1])[:, :2]) for z in np.arange(lo * height, hi * height, 1.5))


def error_girths(p, kg):
    # Anny weighs a body as 0.98 kg per litre; living people are nearer 1.035
    o = body(*p)
    m = measure(o["rest_vertices"])
    v = o["rest_vertices"][0].numpy() * 100
    v = v - [0, 0, v[:, 2].min()]
    waist, hips = girths[kg][:2]
    return [float(m["height"]) * 100 - height, float(m["mass"]) - kg * 0.98 / 1.035,
            girth(v, 0.58, 0.68, min) - waist, girth(v, 0.45, 0.56, max) - hips]


result = dict(height=height, model="anny " + anny.__version__, fixed=FIXED, bodies={})
for kg in weights:
    if kg in girths:
        sol = least_squares(error_girths, [0.45, 0.5, -0.2, 0.05], bounds=([0, -0.1, -1.5, -1.5], [1, 1.15, 1.5, 1.5]), args=(kg,), diff_step=0.05, max_nfev=12)
    else:
        sol = least_squares(error, [0.6, 0.5], bounds=([0, -0.1], [1, 1.15]), args=(kg,), diff_step=0.02)
    o = body(*sol.x)
    v = o["rest_vertices"][0].numpy() * 100
    v = v - [0, 0, v[:, 2].min()]
    m = {k: float(x) for k, x in measure(o["rest_vertices"]).items()}
    torso = sub(v, np.isin(parts, ["torso", "legL", "legR", "head"]))
    trunk = []
    for z in np.arange(70, height - 1, 1.0):
        p = ring(torso, [0, 0, z], [0, 0, 1])
        if p is not None and len(p) > 6:
            mid = np.abs(p[:, 0]) < 8  # front profile near the centre line, for how much length the belly takes up
            front = float(-p[mid if mid.any() else slice(None), 1].min())
            trunk.append([float(z), float(np.ptp(p[:, 0])), float(np.ptp(p[:, 1])), perimeter(p[:, :2]), front])
    if len(girths.get(kg, [])) > 2:
        t = np.array(trunk)
        scale = girths[kg][2] / np.interp(0.72 * height, t[:, 0], t[:, 3])
        blend = np.clip((t[:, 0] / height - 0.62) / 0.06, 0, 1)  # none at the waist, all of it from the lower chest up
        trunk = [[*r[:3], r[3] * k, r[4]] for r, k in zip(trunk, 1 + (scale - 1) * blend * blend * (3 - 2 * blend))]
    leg = sub(v, parts == "legL")
    legs = []
    for z in np.arange(4, 82, 1.0):
        p = ring(leg, [0, 0, z], [0, 0, 1])
        if p is not None and len(p) > 6:
            legs.append([float(z), float(np.ptp(p[:, 0])), perimeter(p[:, :2])])
    # arm: width seen from the front, perpendicular to the arm's own axis
    pose = o["rest_bone_poses"][0].numpy() if "rest_bone_poses" in o else o["bone_poses"][0].numpy()
    at = {n: pose[i, :3, 3] * 100 for i, n in enumerate(model.bone_labels)}
    up = next(n for n in model.bone_labels if n.lower().startswith("upperarm") and n.endswith("L"))
    lo = next(n for n in model.bone_labels if n.lower().startswith("lowerarm") and n.endswith("L"))
    wr = next(n for n in model.bone_labels if n.lower().startswith("wrist") and n.endswith("L"))
    floor = o["rest_vertices"][0].numpy()[:, 2].min() * 100
    S, E, W = [at[n] - [0, 0, floor] for n in (up, lo, wr)]
    arm = sub(v, parts == "armL")
    arms = []
    for t in np.linspace(0.15, 1.95, 37):
        a, b, u = (S, E, t) if t <= 1 else (E, W, t - 1)
        d = (b - a) / np.linalg.norm(b - a)
        p = ring(arm, a + (b - a) * u, d)
        if p is None or len(p) < 6:
            continue
        side = np.cross(d, [0, 1, 0])
        side /= np.linalg.norm(side)
        depth = np.cross(d, side)
        q = np.c_[p @ side, p @ depth]
        arms.append([float(t), float(np.ptp(q[:, 0])), perimeter(q)])
    result["bodies"][str(int(kg))] = dict(
        phenotype=dict(height=float(sol.x[0]), weight=float(sol.x[1])), measured=m,
        shoulderJoints=float(2 * abs(S[0])), shoulderHeight=float(S[2]),
        upperArm=float(np.linalg.norm(E - S)), foreArm=float(np.linalg.norm(W - E)),
        trunk=trunk, leg=legs, arm=arms)
    pick = lambda z: min(trunk, key=lambda r: abs(r[0] - z))
    if kg in girths:
        m.update(target_waist=girths[kg][0], target_hips=girths[kg][1], waist=girth(v, 0.58, 0.68, min), hips=girth(v, 0.45, 0.56, max))
        result["bodies"][str(int(kg))]["measured"] = m
        print("  waist %.1f hips %.1f, asked for %.1f and %.1f" % (m["waist"], m["hips"], *girths[kg][:2]))
    print(kg, "phenotype", np.round(sol.x, 3), "height %.1f mass %.1f waist %.1f bmi %.1f" % (
        m["height"] * 100, m["mass"], m["waist_circumference"] * 100, m["bmi"]))
    for label, z in (("chest", 0.72 * height), ("waist", 0.61 * height), ("hip", 0.51 * height)):
        r = pick(z)
        print("  %-5s z=%.0f width %.1f depth %.1f round %.1f" % (label, *r[:4]))
    print("  arm mid width %.1f round %.1f" % tuple(arms[8][1:]), " shoulder joints %.1f" % (2 * abs(S[0])))
json.dump(result, open(out, "w"), indent=1)

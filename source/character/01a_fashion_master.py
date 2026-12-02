"""Fashion-model master: a new MB-Lab body (and matching skeleton) saved separately from ~/amlmodel.blend.

  Blender -b --factory-startup --python live/blender/01a_fashion_master.py -- [--check]

* body: MB-Lab's own morph database (data/morphs/human_male_morphs.json), applied in MB-Lab's rest space: lower torso,
  pectoral and shoulder mass/tone, less chest depth, narrower and lower shoulders (natural slope), less trapezius, a
  longer neck, slimmer upper arms, a relaxed abdomen, slightly leaner legs; same topology, UVs and skin weights;
* skeleton: joints recomputed exactly as MB-Lab does it (centroid of the joint's vertex set + its offset,
  data/joints/human_male_joints*.json), so shoulders, neck and arms pivot where the new anatomy is; bone rolls kept;
* --check: recompute the joints on the unmodified body and report the error against the delivered skeleton
  (validates the method before it is applied);
* output: live/humans/mblab_m_ca01_fashion/amlmodel_fashion.blend (+ fashion_master.json measurements); the original
  master is only read.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE = os.path.dirname(HERE)
ROOT = os.path.dirname(LIVE)
sys.path.insert(0, os.path.join(ROOT, "v6", "pipeline", "lib"))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

import common as C  # noqa: E402
import human as H  # noqa: E402

MBD = os.path.expanduser("~/Library/Application Support/Blender/4.0/scripts/addons/MB-Lab-master/data")
FASHION = {
    "Torso_Mass-Tone_min-min": 0.3,
    "Torso_BreastMass-Mass-Tone_min-min-min": 0.3,    # flatter pectorals
    "Chest_SizeY_min": 0.2,                           # chest depth
    "Shoulders_Mass-Tone_min-min": 0.4,               # deltoid roundness
    "Shoulders_SizeX_min": 0.18,                      # narrower shoulders
    "Shoulders_PosZ_min": 0.4,                        # lower shoulders: natural slope
    "Neck_TrapeziousSize_min": 0.45,
    "Neck_Length_max": 0.35,
    "Neck_Mass-Tone_min-min": 0.25,
    "Arms_UpperarmMass-UpperarmTone_min-min": 0.35,
    "Arms_ForearmMass-ForearmTone_min-min": 0.2,
    "Torso_Dorsi_min": 0.25,
    "Torso_Vshape_min": 0.2,
    "Abdomen_Mass-Tone_min-min": 0.2,                 # relaxed abdomen, less defined
    "Pelvis_GluteusMass-GluteusTone_min-min": 0.12,
    "Legs_UpperlegsMass-UpperlegsTone_min-min": 0.15,
    "Legs_LowerlegsMass-LowerlegsTone_min-min": 0.12,
}
CHECK = "--check" in C.argv()
spec = C.human_spec("mblab_m_ca01")
C.clean_scene()
body, arm = H.load_human(spec)
me = body.data
N = len(me.vertices)
co0 = C.get_co(body)
morphs = json.load(open(os.path.join(MBD, "morphs", "human_male_morphs.json")))
D = np.zeros((N, 3))
if not CHECK:
    for k, c in FASHION.items():
        for idx, dx, dy, dz in morphs[k]:
            D[idx] += c * np.array([dx, dy, dz])
co1 = co0 + D
if me.shape_keys:
    for kb in me.shape_keys.key_blocks:
        a = np.zeros(N * 3)
        kb.data.foreach_get("co", a)
        kb.data.foreach_set("co", (a.reshape(-1, 3) + D).astype(np.float32).ravel())
me.vertices.foreach_set("co", co1.astype(np.float32).ravel())
me.update()
# joints (MB-Lab: centroid of listed vertices + offset), mesh local -> armature space
J = json.load(open(os.path.join(MBD, "joints", "human_male_joints.json")))
O = json.load(open(os.path.join(MBD, "joints", "human_male_joints_offset.json")))
Mb = np.array(body.matrix_world)
Ma_inv = np.linalg.inv(np.array(arm.matrix_world))


def joint(key, X=None):
    if key not in J:
        return None
    p = (co1 if X is None else X)[J[key]].mean(0)
    if key in O:
        p = p + np.array(O[key])
    w = Mb[:3, :3] @ p + Mb[:3, 3]
    return Ma_inv[:3, :3] @ w + Ma_inv[:3, 3]


bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
err = []
for eb in arm.data.edit_bones:
    h, t = joint(eb.name + "_head"), joint(eb.name + "_tail")
    if h is None or t is None:
        continue
    err.append(max(np.linalg.norm(np.array(eb.head) - h), np.linalg.norm(np.array(eb.tail) - t)))
    if not CHECK:
        # move each joint by the shift the morphs cause (keeps the delivered skeleton where MB-Lab's formula and the
        # delivered rig disagree, e.g. helper and end bones)
        dh = h - joint(eb.name + "_head", co0)
        dt = t - joint(eb.name + "_tail", co0)
        z = eb.z_axis.copy()
        eb.head = eb.head + Vector(dh)
        eb.tail = eb.tail + Vector(dt)
        eb.align_roll(z)
bpy.ops.object.mode_set(mode="OBJECT")
err = np.array(err)
rep = {"joints_compared": len(err), "joint_shift_mm": {"median": round(float(np.median(err) * 1000), 2),
                                                        "p95": round(float(np.percentile(err, 95) * 1000), 2),
                                                        "max": round(float(err.max() * 1000), 2)}}
if CHECK:
    print("CHECK", json.dumps(rep))
    raise SystemExit(0)


def hull(P2):
    P = np.unique(np.round(P2, 4), axis=0)
    P = P[np.lexsort((P[:, 1], P[:, 0]))]
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in P:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(tuple(p))
    for p in P[::-1]:
        while len(hi) >= 2 and cr(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(tuple(p))
    Hh = np.array(lo[:-1] + hi[:-1])
    return float(np.linalg.norm(Hh - np.roll(Hh, -1, 0), axis=1).sum())


def measures(X):
    W = X @ Mb[:3, :3].T + Mb[:3, 3]
    jw = lambda k: Mb[:3, :3] @ (X[J[k]].mean(0) + np.array(O.get(k, [0, 0, 0]))) + Mb[:3, 3]
    zc = jw("spine03_head")[2] + 0.06
    s = (np.abs(W[:, 2] - zc) < 0.006) & (np.abs(W[:, 0]) < 0.2)
    out = {"chest_girth_cm": round(hull(W[s][:, :2]) * 100, 1), "chest_depth_cm": round(float(np.ptp(W[s][:, 1]) * 100), 1)}
    out["shoulder_joint_width_cm"] = round(float(np.linalg.norm(jw("upperarm_L_head") - jw("upperarm_R_head")) * 100), 1)
    out["neck_length_cm"] = round(float((jw("head_head")[2] - jw("neck_head")[2]) * 100), 1)
    out["shoulder_height_below_neck_base_cm"] = round(float((jw("neck_head")[2] - jw("upperarm_L_head")[2]) * 100), 1)
    out["height_cm"] = round(float(np.ptp(W[:, 2]) * 100), 1)
    return out


rep.update({"morphs": FASHION, "original": measures(co0), "fashion": measures(co1)})
out_dir = os.path.join(LIVE, "humans", "mblab_m_ca01_fashion")
os.makedirs(out_dir, exist_ok=True)
C.save_json(os.path.join(out_dir, "fashion_master.json"), rep)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "amlmodel_fashion.blend"), relative_remap=False)
print("FASHION", json.dumps({k: v for k, v in rep.items() if k != "morphs"}))

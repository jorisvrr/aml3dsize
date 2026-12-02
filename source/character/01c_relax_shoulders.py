"""Relaxed shoulders: a constant clavicle depression layered onto the retargeted Catwalk Idle (in place, aml_rig.blend).

  Blender -b --factory-startup live/build/aml_rig.blend --python live/blender/01c_relax_shoulders.py -- [--target-deg -12.5]

Diagnosis (docs/shoulders.md): the clip's clavicles are not raised by the retarget (5-9 deg below the chest horizontal,
MB-Lab's own rest is 4.6 deg below), but MB-Lab's shoulder anatomy is square (flat neck-to-deltoid line) and the clip
keeps the clavicles near that neutral, so the figure reads as holding its shoulders up.
Correction: each clavicle is rotated down about the chest by a constant per-side offset so that its mean slope over the
clip becomes --target-deg (the clip's own clavicle motion is kept, only the baseline changes). The upper arm keeps its
world orientation each frame (arm swing and hand path of the clip are kept; the arm root follows the lowered shoulder).
Writes the corrected action into aml_rig.blend (backup of the previous file in build/archive_pre_shoulder_fix_*),
report docs/shoulders_correction.json.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE = os.path.dirname(HERE)
ROOT = os.path.dirname(LIVE)
sys.path.insert(0, os.path.join(ROOT, "v6", "pipeline", "lib"))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import common as C  # noqa: E402

TARGET = float(C.opt("--target-deg", "-12.5", C.argv()))
sc = bpy.context.scene
rig = bpy.data.objects["AML_Rig"]
rig.animation_data.action = bpy.data.actions["catwalk_idle"]
P = rig.pose.bones
FR = range(1, 302)


def elev(side):
    S, A = P[f"{side}Shoulder"], P[f"{side}Arm"]
    up = (P["Neck"].head - P["Spine2"].head).normalized()
    v = (A.head - S.head).normalized()
    return math.degrees(math.asin(max(-1, min(1, v.dot(up)))))


before = {s: [] for s in ("Left", "Right")}
for f in FR[::10]:
    sc.frame_set(f)
    for s in before:
        before[s].append(elev(s))
delta = {s: max(0.0, float(np.mean(v)) - TARGET) for s, v in before.items()}
C.log("clavicle mean elevation", {s: round(float(np.mean(v)), 2) for s, v in before.items()}, "depression", delta)
for s in ("Left", "Right"):
    for n in (f"{s}Shoulder", f"{s}Arm"):
        P[n].rotation_mode = "QUATERNION"
for f in FR:
    sc.frame_set(f)
    for s in ("Left", "Right"):
        S, A = P[f"{s}Shoulder"], P[f"{s}Arm"]
        up = (P["Neck"].head - P["Spine2"].head).normalized()
        v = (A.head - S.head).normalized()
        axis = v.cross(-up).normalized()
        R = Matrix.Rotation(math.radians(delta[s]), 4, axis)
        h = S.head.copy()
        Ms = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ S.matrix
        Ma_rot = A.matrix.to_3x3().normalized().to_4x4()
        new_head = h + (R.to_3x3() @ (A.head - h))
        S.matrix = Ms
        bpy.context.view_layer.update()
        A.matrix = Matrix.Translation(new_head) @ Ma_rot
        bpy.context.view_layer.update()
        S.keyframe_insert("rotation_quaternion", frame=f, group=S.name)
        A.keyframe_insert("rotation_quaternion", frame=f, group=A.name)
        if not A.bone.use_connect:
            A.keyframe_insert("location", frame=f, group=A.name)
after = {s: [] for s in ("Left", "Right")}
neck = []
for f in FR[::10]:
    sc.frame_set(f)
    for s in after:
        after[s].append(elev(s))
    neck.append((P["Head"].head.z - 0.5 * (P["LeftArm"].head.z + P["RightArm"].head.z)) * 100)
rep = {"target_deg": TARGET, "depression_deg": delta,
       "elevation_before": {s: round(float(np.mean(v)), 2) for s, v in before.items()},
       "elevation_after": {s: round(float(np.mean(v)), 2) for s, v in after.items()},
       "elevation_range_after": {s: [round(min(v), 2), round(max(v), 2)] for s, v in after.items()},
       "head_above_shoulder_joints_cm_after_mean": round(float(np.mean(neck)), 2)}
C.save_json(os.path.join(LIVE, "docs", "shoulders_correction.json"), rep)
C.save(os.path.join(LIVE, "build", "aml_rig.blend"))
print("SHOULDERS", rep)

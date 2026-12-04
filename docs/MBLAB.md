# Reference human with MB-Lab

## Setup (one-off, nothing in your own Blender changes)

```sh
blender/mblab/setup40.sh      # Blender 4.0.2 arm64 + MB-Lab 1.8.1, both checksum-verified
```

- **Blender 4.0.2:** MB-Lab 1.8.1 targets Blender 4.0, and your installed 5.3 is not assumed to be compatible. Both copies are verified against these checksums:
  - Blender 4.0.2 (official): `3debdaeb…71d2`
  - MB-Lab 1.8.1 (tag `1_8_1`, commit `063bff0`): `c55bd835…79b2`
- **Install location:** `~/Library/Caches/aml-fitting-room/`, with its own `BLENDER_USER_SCRIPTS` and `BLENDER_USER_CONFIG`. Blender 4.0's embedded Python cannot start from a folder whose path contains `:`, and this project lives in `01:: clients`, so it can't sit under `vendor/`.
- **Launcher:** `blender/mblab/run40.sh` runs this copy headless.

## Build

```sh
blender/mblab/run40.sh blender/mblab/build_mblab_human.py -- [--samples 128] [--no-renders]
```

About 3 minutes on this Mac, including Cycles renders on the Metal GPU. Every step goes through MB-Lab's own code, taken from its source:

| Step | MB-Lab API |
|---|---|
| Session | `scene.mblab_character_name = "m_ca01"`, rig toggles, `bpy.ops.mbast.init_character()` |
| Phenotype | `obj.ethnic = "mediterranid"` (MB-Lab phenotype database) |
| Age / mass / tone | `obj.character_age = -0.25`, `character_mass = -0.30`, `character_tone = 0.30` (MB-Lab transformation database) |
| Face | small offsets on 34 of MB-Lab's morphs (`mblab_humanoid.character_data[...]`, then `update_character`). Listed in `build/mblab/report.json` |
| Proportions | `mblab_humanoid.measure_fitting(...)`, MB-Lab's anthropometric fitting. Moves only the measure-linked body modifiers, so the face survives |
| Skin and eyes | MB-Lab material parameters (melanin, hue, oil, veins, freckles, bump; iris hue, saturation, value), then `update_materials()` |
| Hair | `scene.mblab_hair_color = "Natural Black"`, `bpy.ops.mbast.particle_hair()` (MB-Lab's scalp), trimmed to a 4 mm buzz cut |
| Save | `mblab_humanoid.save_character()` writes `character.json`; the editable session is saved before finalizing |
| Finalize | `bpy.ops.mbast.finalize_character()` with modifiers kept (non-destructive). Prefix `AML_` |

**Skin and eye values.** The final values were chosen from a render sweep.
- Skin hue 0.5 has no pink cast; melanin 0.47 gives a light olive.
- MB-Lab's iris hue cycles green → cyan → blue → pink → yellow. `eyes_value` controls lightness, so dark brown is hue 0.70 at value 0.08.

**Brows and scalp (project addition).** The base texture's brows are faint and thin. The build adds one colour attribute (`AML_tint`) and a few nodes in front of MB-Lab's own albedo input:
- inside a soft band, the texture's own dark brow strands are deepened;
- the scalp under the buzz cut is shaded.

It is non-destructive: delete the nodes to get MB-Lab's look back.

## Results (`build/mblab/`)

| File | Contents |
|---|---|
| `mblab_editable.blend` | MB-Lab session. Open it in the 4.0.2 copy with MB-Lab enabled to keep morphing |
| `character.json` | MB-Lab character file, which re-imports through MB-Lab's Import character |
| `mblab_final_rigged.blend` | Finalized character (see below), plus the neutral studio. The evaluation pose is set on the armature, not applied |
| `renders/` | Full body front, side, back and three-quarter; face front, three-quarter and profile; left hand; two contact sheets |
| `report.json` | Measures before and after, every parameter used |

The finalized character in `mblab_final_rigged.blend` has:
- **Rig:** 71-bone armature with upper-arm, forearm and thigh twist bones.
- **Mesh:** 17,996-vertex body with eyes, cornea, teeth, tongue and nails; 83 shape keys (expressions and correctives).
- **UVs:** `UVMap` plus the eye UV sets.
- **Size:** 175.4 cm.
- **Measured:** chest 96.0, waist 80.0, hip 95.9, shoulder width 32.1 cm.

## Licence: needs a decision before the web viewer uses it

MB-Lab's `license.txt`:
- The code is GPL-3.0 and the database is AGPL-3.0.
- **Models generated with MB-Lab are AGPL-3.0**, because they derive from that database.
- Renders and videos are not derived works, so the author may license them freely, commercially included.

For this project:
- Blender renders, stills and videos of the character are unrestricted.
- Putting the character's mesh in the browser model file means AML would have to offer that mesh under AGPL-3.0.

The live viewer therefore still uses the CC0 MakeHuman human. Switching it to MB-Lab is your call.

## Not yet done with this character

- It is not yet wired into the hoodie pipeline. Doing so needs three things:
  - a body profile from this mesh, run through `profile()` in `blender/fitroom/human.py`;
  - garment weights mapped to MB-Lab's bone names (`spine01-03`, `clavicle_L`, `upperarm_L`, …);
  - a buzz cut that exports. Particle hair doesn't go into a GLB, so it would need a texture or card version.
- Asymmetry: MB-Lab's morphs are symmetric, and I did not add any by sculpting.
- Lips render slightly cool and pale.
- The black briefs are MB-Lab's modesty layer.

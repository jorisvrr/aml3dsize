# Interaction stability (4 December 2026)

What broke and what changed. Copies of the files before this change are in `checkpoints/before_interaction_fix_2026-12-04/`.

## Failures found (real mouse input, `web/scripts/drag-stress.mjs`)

| Gesture | Body / size | Before |
|---|---|---|
| Chest pulled down, up, sideways, zigzag | demo M, 170 S | skin of the chest showed through the hoodie |
| Shoulder pulled out, side view | demo M, 170 S | shoulder skin showed |
| Back pulled down, up, zigzag | demo M, 170 S | back skin showed |
| Hem pulled down and released outside the viewer | demo M | jeans waistband poked through the hoodie |

## Causes

1. The fabric was only kept off the body by a few rough capsules. Pulled fabric could slide sideways over the chest and back, and the drawn surface (which sits only 0 to 3 mm off the skin) went inside the body.
2. The way pulled fabric is drawn could exaggerate tilts at the edge of a pull.
3. Shoulder-top fabric was treated as loose hood fabric and could move too far.
4. There was no hard limit on how far one piece of fabric could move.

## Changes

| File | Change |
|---|---|
| cloth.js | The fabric now collides with points sampled from the actual body and jeans waist, skinned live (so they follow height, build and arm movement). Fabric is never pushed inside them. Sideways sliding is limited by the measured room between fabric and skin at each place. Each piece of fabric has a hard movement limit (5.5 cm, 4.5 cm on the hood, 1.8 cm where pinned). The pull has a soft rubber-band feel and a 6 cm maximum. |
| cloth.js | The drawing tilt is clamped so it cannot exaggerate. |
| ik.js | The arm range scales with arm length and is smaller (swing 48° instead of 60°; hand kept in front of and below set limits). New `releaseAll()`. |
| input.js | Window blur and hidden tab cancel any grab (as do pointer up, pointer cancel and lost capture). |
| fit.js | Changing height, build or size first cancels any active grab. Shoulder collision capsules scale with the body. |
| picker.js | Shoulder collision capsules added. |

The body collision only runs while something is being pulled or the fabric is still returning, so the resting cost is unchanged (about 4 ms of simulation per frame; about 6 ms while pulling).

## Testing

`cd web/scripts && PORT=4173 node --env-file=../../.env drag-stress.mjs <out folder> "-:average:M,170:average:S"`

The body list is `height:build:size`, with `-` meaning the approved mannequin. It saves a held and an after-release picture for every gesture, a video per body and `result.json`.

# Sizing phase: approximate visual fit preview

Not an official À Main Levée product. Not personalised sizing. The page says "Approximate visual fit preview".

## Controls
Height 160-200 cm (solved every 10 cm, blended in between), build slim / average / broad, all six sizes, and "Demo model" to go back to the approved mannequin and size M exactly. Not included: weight, chest and waist inputs. They would need many more solved bodies, and height plus weight does not give a body shape.

## Chart
| | XS | S | M | L | XL | XXL |
|---|---|---|---|---|---|---|
| Chest (cm) | 57 | 61 | 65 | 68 | 71 | 73 |
| Length (cm) | 66 | 67.5 | 68.5 | 70 | 71.5 | 72.5 |

The source only says "Chest" and "Length". 57-73 cm cannot be a full circumference, so chest is read as the flat width of one side. Length is read as shoulder point to the bottom of the rib (assumption). Average body 96 / 82 / 96 cm chest / waist / hip at 175 cm is also an assumption.

## Estimates, not official (k = size steps from M, d = chest - 65)
Shoulder 64 + 2/3 d, hem join 58 + d, hem rib 52 + d, armhole depth 30.5 + 0.9k, half bicep 25 + 0.9k, sleeve with cuff 67 + k, sleeve end 28 + k, cuff 15 + 0.5k. Hood and neck are the same in all sizes. Prints and pocket keep their real size.

## Measured along the cloth
| | 170 cm | 180 cm |
|---|---|---|
| S chest (flat 61) | 60.74 | 61.2 |
| M chest (flat 65) | 64.46 | 64.8 |
| S back length | 71.29 | 71.65 |
| M back length | 72.66 | 72.60 |

The flat pattern is identical on every body. Hanging back length is about 5 % above the chart, because the heavy fabric sags in the model (the approved M does the same, 71.9).

## Limits
- Very tight combinations stretch more than real cotton would (XS up to 63 cm chest on 200 cm broad).
- Broad, from 185 cm up, sizes XS and S: dark patches on the back of the hood where layers cross, and a small skin speck on the shoulder in XS.
- A few other combinations (for example 200 average S) have tiny rough spots at the hood edge.
- At 200 cm the head touches the top of the picture at the starting camera.
- The approved demo model shows a small skin spot inside the elbow when an arm is pulled up. It was there before this phase.
- Arm drag uses correction shapes made for the approved body; on other bodies they are approximate.
- The phone check is simulated (Chrome, touch), not a real phone.

## Rebuild
`visual-match/sizing-tools`: body.py, figs.py, grade.py, shell.py, fit.py, grid.py, hoodpost.py, contact.py, export.py, site.sh (work folder: visual-match/work/sizing).
Checks: web/scripts/fit-check.mjs, arm-fit.mjs, fit-views.mjs, page-check.mjs, gate-check.mjs.

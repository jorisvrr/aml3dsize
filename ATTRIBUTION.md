# Attribution and licences

This repository is a **private concept demo** made for À Main Levée (AML). It is not an official AML product page
and has not been commissioned or endorsed by AML.

## Third-party 3D assets: Creative Commons Attribution 4.0 (CC BY 4.0)

The licence text is in `licenses/CC-BY-4.0.txt` (https://creativecommons.org/licenses/by/4.0/).

| Asset | Title / author / source | Changes made |
|---|---|---|
| Hoodie | "Hoodie" by **ShoyoX**, https://sketchfab.com/3d-models/none-2c674228f1e946b5b8f508f8f818e130 | Refitted and reshaped (dropped shoulder, boxy and cropped body, wider sleeves, compact hood); re-rigged and given corrective shapes; new textures and materials (washed-black cotton); seams closed and a shoulder notch filled. |
| Jeans | "Levi's 501 Denim Pants" by **sivayuce**, https://sketchfab.com/3d-models/levis-501-denim-pants-0ad985ca4f584b42bd2bfe4c009d4a46 | Brand details removed (red tab, decorative stitching); reshaped to a wide straight leg; re-rigged; new denim material. No affiliation with or endorsement by the brand named in the original title. |
| Sneakers | "Common Projects Achilles Low" by **alban**, https://sketchfab.com/3d-models/common-projects-achilles-low-5d7cb3916c074068aa8b69e8225583bf | Mirrored for the second foot, resized and reshaped around the foot, re-rigged, new material set-up. No affiliation with or endorsement by the brand named in the original title. |

## Textures and lighting: CC0 (Poly Haven, https://polyhaven.com/license)

`denim_fabric_03`, `jogging_melange` and `cotton_jersey` (fabric scans) and `studio_small_09` (HDRI).

## Figure: MB-Lab, GNU Affero General Public License 3.0

`web/public/live/character_fashion_w.glb` is a model generated with MB-Lab / ManuelbastioniLAB (the same model as the earlier
`character_fashion.glb`, with its pictures stored as lossless WebP; that file is kept locally, outside this repository).

- **Copyright:** ManuelbastioniLAB, Copyright (C) 2015-2018 Manuel Bastioni.
- **Licence:** as a derived product of the AGPL database, this model is distributed under **AGPL-3.0**
  (`licenses/AGPL-3.0.txt`).
- **Changes:**
  - a fashion-model body built from MB-Lab's own morphs;
  - joints recomputed;
  - re-rigged to a Mixamo-named skeleton;
  - a matte mannequin finish.
- **Editable source:** `source/character/amlmodel_fashion.blend`, with the scripts that made the changes.

Rendered images and videos of the figure are not derived products of the database (MB-Lab licence).

## Animation: Mixamo (Adobe)

"Catwalk Idle" from Mixamo is retargeted to the figure, with the shoulders relaxed, and embedded in
`character_fashion_w.glb`. It is used under Adobe's Mixamo terms, inside this project only. The raw animation file is
not redistributed.

## AML artwork and brand

The À Main Levée name and the tiger back graphic are AML's property, used here from AML's own small preview files.
They appear in the print pictures `web/public/live/tex/print_*.webp`, the loading picture `web/public/page/nolita-tiger-black.webp`,
the site icon `web/public/favicon.ico` (the tiger's head from that picture) and in `docs/demo-recording.mp4`.

**This repository must stay private.** Do not make it public, and do not host the demo publicly, until AML has given
permission for its artwork. The password gate does not change that.

# 21 Meshes in the skill

The skill draws a person and a hand from two rigged models instead of capsules, because blind judges read the capsule figures as dancers and gourds (the mesh spike on 2026-12-07: 0 of 3 named the rig runner, 1 of 2 the rig fist). Everything else (animals) stays a rig.

`trim.ts` turns the two downloaded `.glb` files into the small files the skill ships in `skill/lib/meshes/`:

```sh
bun lab/21-mesh/trim.ts <folder with c3Ibh9I3udk.glb and BEy8jbxm6A.glb>
```

It keeps only the named clips, drops materials, textures, normals and UVs, welds vertices that share a position and skin weights, stores weights as 8-bit, and adds a root node that turns and scales the model to the kit's conventions (feet at y = 0 and 1.77 units tall for the person, the rig's height; the hand palm toward the viewer, fingers up, 1.9 units tall).

| model | source, licence (checked on the creator's page, 2026-12-07) | source file | in the skill | gzip -9 |
|---|---|---:|---:|---:|
| person | "Animated Human" by Quaternius, https://poly.pizza/m/c3Ibh9I3udk, CC0 (the page reads "Public Domain (CC0)"; Quaternius's FAQ says every kit is CC0 or QAL, and the Animated Man packs on quaternius.com are CC0) | 698,560 B, 8 clips | `human.glb` 95,672 B, clips `run` 0.625 s and `walk` 1.0 s | 43,148 B |
| hand | "Rigged Hand" by J-Toastie, https://poly.pizza/m/BEy8jbxm6A, CC BY 3.0 (the page reads "Creative Commons Attribution"; uploaded by the creator) | 91,424 B, 1 clip | `hand.glb` 43,728 B, clip `close` 0.292 s | 25,205 B |

Sizes measured with `ls -l` and `gzip -9 -c | wc -c` on macOS. sha256 of the sources: `ce4d543e82e455d5a1253798c9759f12b9eec74929ddbca464447eeaa3a42c5d` (person), `32705e2ee2badc9df04886cc0705545d6640c34e927d4db67afff2802aec945e` (hand). The credits are in `skill/NOTICE`, the root `NOTICE` and the README.

At draw time `skill/lib/mesh.ts` poses the skeleton (a clip sampled at a phase, or for the hand a pose mixed per bone: `point` is the fist with the index chain taken from the open hand), skins the triangles, and voxelizes them into a 160-cell signed distance grid that the raymarcher reads like any other solid. Measured on an Apple M4 with Bun 1.4: 0.3 to 0.5 s to voxelize, 0.6 to 1.2 s for a still at 120 columns.

Runs on Windows: yes. Plain TypeScript, files read through `new URL(..., import.meta.url)`.

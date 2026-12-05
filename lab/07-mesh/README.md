# 07 Triangle mesh (OBJ) + z-buffer

Rasterise triangles into the same `Field` the SDF writes. The torus with its line, the sphere and the cube are built in code. The heart, the letter, the word and the photo are meshed from their SDF with naive surface nets (a 96 cubed grid, no lookup tables). Every mesh is written to `out/<scene>.obj` and read back through the OBJ parser, so the path a downloaded OBJ would take is the one being tested. Vertex colours (`v x y z r g b`) carry the photo's albedo.

```sh
bun lab/07-mesh/method.ts torus
```

Variants (both on the v0 ramp):

- `smooth`: vertex normals interpolated per pixel.
- `flat`: one normal per triangle. Facets show on the torus and the sphere, and the cube is unchanged.

Good at: speed. <!-- f:mesh -->2.8 to 38<!-- /f --> ms per render (table below), so 24 frames of a spinning torus take about 0.3 s (see `11-animation`). It also takes any OBJ a user brings.

Bad at: no shadows or ambient occlusion (that would need a shadow map), so the hole of the torus is flatter than in the SDF render. Meshing from an SDF costs 160 ms for the heart and bevels on the letter come out rough at 96 cubed.

## Timings

The mesh is built once and cached, so these numbers are the rasteriser plus the mapper.

<!-- timings -->
| variant (ms) | torus | sphere | cube | heart | logo | word | photo |
|---|---:|---:|---:|---:|---:|---:|---:|
| smooth | 11 | 8.4 | 5.6 | 7.3 | 5.6 | 3.3 | 6.2 |
| flat | 38 | 8.1 | 9.1 | 6.8 | 4.1 | 2.8 | 3.9 |

Best of 7 renders after 2 warm-ups (median and slowest are in `lab/timings.json` under `spread`; load average 5.98 when measured), timed with `performance.now()` around `variant.render(scene)`, each method in its own Bun process (`bun lab/07-mesh/method.ts --timings`, run by `bun lab/gallery.ts`; numbers in `lab/timings.json`). 64 columns. Apple M4 (darwin arm64), Bun 1.4.4.
<!-- /timings -->

## Runs on Windows

Runs on Windows: yes. Plain TypeScript on Bun with `node:path` and no shell commands; `bun test lab/portability.test.ts` guards it. Not yet run on a Windows machine. OBJ files are read and written with `node:path`.

## Verdict

Not the core source, because a model writes an SDF more easily than a mesh. Keep the rasteriser as the animation path: same field, <!-- f:sdfOverMesh -->31<!-- /f --> times faster (<!-- f:mesh64 -->11<!-- /f --> against <!-- f:sdf64 -->348<!-- /f --> ms per torus frame, `11-animation/fps-torus.json`).

# asciikit

Shaded ASCII art from a few lines of code: 3D shapes lit by a point light and drawn with the ramp ` .:-=+*#%@` in graded grey on a dark field.

The skill is `ascii`, in [`skill/`](skill/). You ask for a picture in Thai or English. The model writes a short scene from solids, and the kit lights it, draws it and exports it as text, ANSI, HTML, SVG or PNG. `lab/` holds the research that chose the method; the plan and its recommendation are in [`docs/plans/asciikit.md`](docs/plans/asciikit.md).

## Install

Claude Code reads skills from `~/.claude/skills`. Clone the repository and link its `skill` folder there:

```sh
git clone https://github.com/GA-MO/asciikit.git
mkdir -p ~/.claude/skills
ln -s "$PWD/asciikit/skill" ~/.claude/skills/ascii
```

On Windows (PowerShell, from the folder you cloned into):

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
New-Item -ItemType Junction -Path "$HOME\.claude\skills\ascii" -Target "$PWD\asciikit\skill"
```

The Windows commands follow PowerShell's documented `New-Item -ItemType Junction`; they have not been run on a Windows machine yet. If `~/.claude/skills/ascii` already exists, move it away first, or the link lands inside it. Type `/ascii` or ask for a picture. A `git pull` in the clone updates the linked skill. For one repository only, copy the folder to `.claude/skills/ascii` in that repository.

The scripts need Node 22.18 or later (Node runs the `.ts` files as they are) or Bun. Nothing to install. A browser (Chrome, Edge or Chromium, found on its own) is needed only for screenshots and for reading JPEG or WebP photos.

## Use

Ask in Claude Code, in any language: `draw a rocket as shaded ASCII art`. The skill writes the scene, renders it, checks it, screenshots it and pastes the art. By hand:

```sh
node ~/.claude/skills/ascii/scripts/render.ts ~/.claude/skills/ascii/examples/rocket.ts --bg auto --motion --out rocket-out
node ~/.claude/skills/ascii/scripts/check.ts my-scene.ts
node ~/.claude/skills/ascii/scripts/screenshot.ts rocket-out/rocket.html
node ~/.claude/skills/ascii/scripts/render.ts ~/Pictures/pear.jpg --bg auto   # a picture of your own, in half blocks
```

`skill/SKILL.md` is the full guide: the scene API, the lights, art direction per subject, what reads at 64 columns, what it cannot draw, and every option. `skill/examples/` has six scenes, each briefed like an art direction (subject, view, light, mood) and drawn at its own columns and frame shape: a retro rocket lifting off in a portrait frame (the main one), a ringed planet, a humpback whale, a neon OPEN sign that glows and haloes, a still life with a glass ball on a floor, and a die. Between them they use every solid but the pyramid, every combiner and transform, point and even light, edges, glow, glass, gloss, the ground, scene tone, `cols` and `aspect`. A scene can also be drawn in half blocks (`look: "blocks"`) and through a wider lens (`fov`). On the light field a picture is printed rather than inverted: the ground stays blank paper with its shadow in thin `. : -`, and glass prints as an outline. `bun test skill` fails if they stop covering that, or if a published file holds anything but English. The plain test scenes (the lab's torus, sphere, cube, heart, letter mark and word, the prompt test's cat, cup, house and others, the gem with the pyramid and the pear photo in half blocks) live in `skill/tests/scenes/`.

## Numbers

Recognition by a model that saw only `skill/`. A fresh agent got a copy of `skill/` and three Thai prompts it had not seen (an elephant side-on with a long trunk, a wooden chair with a backrest, an open umbrella). It wrote one scene each by following `SKILL.md`. Another fresh agent saw only the three dark screenshots, shuffled, with no prompts, and named each. We ran this five times on 2026-12-05, each time with a new writer and a new judge, after `SKILL.md` took the previous writer's notes; the fifth run used the current base, examples and keys.

| run | renders per scene (elephant, chair, umbrella) | errors on a first render | judge's answers | named |
|---|---|---:|---|---:|
| 1 | 6, 3, 3 | 0 | an elephant seen from the side (probably), a wooden chair at a three-quarter angle (sure), an open umbrella with a hooked handle (probably) | 3 of 3 |
| 2 | 6, 2, 2 | 0 | an elephant seen from the side (probably), a wooden chair from a three-quarter angle (probably), an open umbrella with a J-hook handle (sure) | 3 of 3 |
| 3 | 3, 2, 2 | 0 | an elephant seen side-on (sure), a dining chair with a slatted ladder back (probably), an open umbrella with a J-shaped crook handle (sure) | 3 of 3 |
| 4 | 4, 1, 3 | 0 | an elephant seen from the side (probably), a ladder-back dining chair (sure), a mushroom with a domed cap, "could also be an umbrella" (probably) | 2 of 3 |
| 5 | 5, 1, 2 | 0 | an elephant seen from the side (probably), a ladder-back chair in three-quarter view (sure), an open umbrella with a J-shaped hook handle (sure) | 3 of 3 |

Fifteen pictures from five writers (14 named) is a small sample: it shows a new writer gets a recognisable picture from the guide alone, not a recognition rate.

Against the versions it replaces, judged blind. `lab/20-bench` renders the v0 prototype's ring, saturn and heart and the lab's seven recommended scenes (dark and light) next to the skill's own drawing of the same scene at the same size, shuffles each pair, and asks a fresh judge which is the better shaded ASCII picture. Two judges on 2026-12-05: the skill won 12 of 17 pairs and tied 5 with each, no loss; the ties were pictures the judges called practically identical. A second set of 14 pairs puts the skill against the best cards of `lab/gallery.html` (the still life with glass, the 12 solids, the matte, glossy and glass balls, the ring in half blocks, the extruded ARC and others): after half blocks for 3D scenes, `.gloss()`, glass that shows what is behind it, a lens angle and square-cut letters, the skill won all 14 with both judges. `bun test lab/20-bench` fails if a recorded verdict is a loss, and checks the measured causes of the earlier losses (glyph greys, the ramp, framing). Details and the before/after numbers are in [`lab/20-bench/README.md`](lab/20-bench/README.md).

Looks, judged blind. A fresh agent playing an art director scored each example's dark screenshot 1 to 10 for "would I put this on the landing page" (8: yes, it goes on the page), after scoring the reference picture the project's look comes from on the same scale. Six rounds ran on 2026-12-05, each with a new judge; round 6 followed the base fixes above:

| picture | score | the judge's main note |
|---|---:|---|
| the reference | 8 | contrast on the lit rim, the shadow side nearly empty |
| rocket | 6 | the closest to a hero; the flame reads as more hull, the shadow side is an even dot grid |
| planet | 5 | the ring reads as a filled disc, the globe too small |
| whale | 5 | a straight, plank-like body; the belly a mid-grey dot field |
| neon | 4 | legible but flat lettering, no sense of tubes |
| die | 4 | pips read as rings and cut-outs |

The still life came after round 6 and has not been scored. None of the examples reaches the reference's 8 yet. Every round's judge named the same gap: the skill fills shadows with an even texture of dots where the reference leaves them nearly empty.

Render time, measured with `bun lab/skill-timings.ts` on 2026-12-05. Each example is drawn once to warm up, then 5 times; the table gives the best, timed with `performance.now()` around `draw()` in one process per runtime, at each example's own columns (90 to 150). Motion is one run of `spin()` for 24 frames, which includes building the mesh. Apple M4 (darwin arm64), Node 22.23.4, Bun 1.4.4. The load average was 8.59 before and 11.04 after, so other work shared the machine and the numbers are slower than on an idle one (the previous run, at a load average of 5, drew the same five older examples in 2.2 to 7.9 s).

| example | still, Node (ms) | still, Bun (ms) | 24 motion frames, Node (ms) | 24 motion frames, Bun (ms) |
|---|---:|---:|---:|---:|
| die | 4351 | 4188 | 4113 | 2055 |
| neon | 11966 | 7241 | 831 | 528 |
| planet | 5171 | 7022 | 3531 | 4475 |
| rocket | 8417 | 6807 | 5529 | 1648 |
| still-life | 8621 | 6794 | 1524 | 1124 |
| whale | 5228 | 3339 | 1834 | 960 |

The kit has no runtime dependencies: `skill/lib` imports only `node:zlib` (PNG) and its own files, and `skill/scripts` adds `node:fs`, `node:path`, `node:url`, `node:os` and `node:child_process`. `bun test lab/portability.test.ts` fails on any Bun-only API, `bun:` import, enum, namespace, parameter property or extensionless relative import in `skill/`, and on any import from `lab/`.

## Look at the lab

Open [`lab/gallery-lite.html`](lab/gallery-lite.html) in a browser: one card per experiment, with links to a page per experiment (`lab/gallery-<nn>.html`). [`lab/gallery.html`](lab/gallery.html) has every experiment on every scene on one page (about 3 MB).

Each experiment lives in `lab/<nn>-<name>/` with a README that says what it tries, how to run it, what it is good and bad at, and the times measured, with how they were measured.

## Develop

Needs [Bun](https://bun.sh) and Chrome, Edge or Chromium (found automatically; set `ASCIIKIT_BROWSER` to point at another). Runs on Windows, macOS and Linux.

```sh
bun install
bun test skill lab                               # the skill's tests, then the lab's
bunx tsc --noEmit -p . && bunx tsc --noEmit -p skill
node skill/scripts/render.ts skill/examples --bg auto --out out   # every example, every format
bun lab/02-shape/method.ts torus                 # any experiment: <scene|all> [variant], writes its out/
bun lab/19-tone/render.ts heart --bg light       # the lab's tone and background options
bun lab/gallery.ts && bun lab/readme-timings.ts  # rebuild the galleries and the README timing tables
```

The lab's photo scene draws a generated pear. Set `ASCIIKIT_PHOTO` to a PNG or JPEG of your own to try another; no test photos are committed, only our own renders.

## License

MIT, see [LICENSE](LICENSE).

# asciikit

Shaded ASCII art from a few lines of code: 3D shapes lit by a point light and drawn with the ramp ` .:-=+*#` in graded grey on a dark field.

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
```

`skill/SKILL.md` is the full guide: the scene API, the lights, art direction per subject, what reads at 64 columns, what it cannot draw, and every option. `skill/examples/` has five scenes, each briefed like an art direction (subject, view, light, mood) and drawn at its own columns and frame shape: a retro rocket lifting off in a portrait frame (the main one), a ringed planet, a humpback whale, a neon OPEN sign that glows and haloes, and a die. Between them they use every solid but the pyramid, every combiner and transform, point and even light, edges, glow, scene tone, `cols` and `aspect`. `bun test skill` fails if they stop covering that, or if a published file holds anything but English. The plain test scenes (the lab's torus, sphere, cube, heart, letter mark and word, the prompt test's cat, cup, house and others, the gem with the pyramid and the pear photo in half blocks) live in `skill/tests/scenes/`.

## Numbers

Recognition by a model that saw only `skill/`. A fresh agent got a copy of `skill/` and three Thai prompts it had not seen (an elephant side-on with a long trunk, a wooden chair with a backrest, an open umbrella). It wrote one scene each by following `SKILL.md`. Another fresh agent saw only the three dark screenshots, shuffled, with no prompts, and named each. We ran this four times on 2026-12-05, each time with a new writer and a new judge, after `SKILL.md` took the previous writer's notes; the fourth run used the current examples and keys.

| run | renders per scene (elephant, chair, umbrella) | errors on a first render | judge's answers | named |
|---|---|---:|---|---:|
| 1 | 6, 3, 3 | 0 | an elephant seen from the side (probably), a wooden chair at a three-quarter angle (sure), an open umbrella with a hooked handle (probably) | 3 of 3 |
| 2 | 6, 2, 2 | 0 | an elephant seen from the side (probably), a wooden chair from a three-quarter angle (probably), an open umbrella with a J-hook handle (sure) | 3 of 3 |
| 3 | 3, 2, 2 | 0 | an elephant seen side-on (sure), a dining chair with a slatted ladder back (probably), an open umbrella with a J-shaped crook handle (sure) | 3 of 3 |
| 4 | 4, 1, 3 | 0 | an elephant seen from the side (probably), a ladder-back dining chair (sure), a mushroom with a domed cap, "could also be an umbrella" (probably) | 2 of 3 |

Twelve pictures from four writers (11 named) is a small sample: it shows a new writer gets a recognisable picture from the guide alone, not a recognition rate.

Against the versions it replaces, judged blind. `lab/20-bench` renders the v0 prototype's ring, saturn and heart and the lab's seven recommended scenes (dark and light) next to the skill's own drawing of the same scene at the same size, shuffles each pair, and asks a fresh judge which is the better shaded ASCII picture. Two judges on 2026-12-05: the skill won 12 of 17 pairs and tied 5 with each, no loss; the ties were pictures the judges called practically identical. `bun test lab/20-bench` fails if a recorded verdict is a loss, and checks the measured causes of the earlier losses (glyph greys, the ramp, framing). Details and the before/after numbers are in [`lab/20-bench/README.md`](lab/20-bench/README.md).

Looks, judged blind. A fresh agent playing an art director scored each example's dark screenshot 1 to 10 for "would I put this on the landing page" (8: yes, it goes on the page), after scoring the reference picture the project's look comes from on the same scale. Five rounds ran on 2026-12-05, each with a new judge, the examples reworked between rounds. Round 5:

| picture | score | the judge's main note |
|---|---:|---|
| the reference | 8 | soft ramp from a bright rim to dots, lots of dark space |
| rocket | 6 | clear silhouette and flame; shadow-side fins too faint, highlights stop at grey `*` |
| neon | 6 | most legible and highest contrast; flat lettering |
| whale | 5 | reads as a long body with a raised tail; head and belly too faint |
| die | 5 | three face tones read; outline reads as a shield, pips not countable |
| planet | 4 | the globe is too dim against the ring |

None of the examples reached the reference's 8. Across rounds the judges asked for fewer, larger characters (the reference is about 45 columns wide), highlights that reach `#` only on one rim, and shadows that fall to dots.

Render time, measured with `bun lab/skill-timings.ts`. Each example is drawn once to warm up, then 5 times; the table gives the best, timed with `performance.now()` around `draw()` in one process per runtime, at each example's own columns (90 to 150). Motion is one run of `spin()` for 24 frames, which includes building the mesh. Apple M4 (darwin arm64), Node 22.23.4, Bun 1.4.4. The load average was 5.21 before and 5.96 after, so other work shared the machine.

| example | still, Node (ms) | still, Bun (ms) | 24 motion frames, Node (ms) | 24 motion frames, Bun (ms) |
|---|---:|---:|---:|---:|
| die | 2055 | 1889 | 1643 | 1616 |
| neon | 6243 | 4334 | 611 | 354 |
| planet | 4631 | 3371 | 1884 | 2391 |
| rocket | 5319 | 5338 | 1944 | 1790 |
| whale | 3653 | 3138 | 1043 | 649 |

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

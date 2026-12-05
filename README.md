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

`skill/SKILL.md` is the full guide: the scene API, the lights, art direction per subject, what reads at 64 columns, what it cannot draw, and every option. `skill/examples/` has eight scenes, each briefed like an art direction (subject, view, light, mood), that between them use everything the kit can do: a retro rocket lifting off (the main one), an espresso with steam, a ringed planet, a cut gem, a humpback whale, an arcade cabinet, a neon sign and a pear photographed in half blocks. `bun test skill` fails if an example stops covering a solid, combiner, transform or light style, or if a published file holds anything but English. The plain test scenes (the lab's torus, sphere, cube, heart, letter mark and word, and the prompt test's cat, cup, house and others) live in `skill/tests/scenes/`.

## Numbers

Recognition by a model that saw only `skill/`. A fresh agent got a copy of `skill/` and three Thai prompts it had not seen (an elephant side-on with a long trunk, a wooden chair with a backrest, an open umbrella). It wrote one scene each by following `SKILL.md`. Another fresh agent saw only the three dark screenshots, shuffled, with no prompts, and named each. We ran this three times on 2026-12-05, each time with a new writer and a new judge, after `SKILL.md` took the previous writer's notes; the third run used the current examples.

| run | renders per scene (elephant, chair, umbrella) | errors on a first render | judge's answers | named |
|---|---|---:|---|---:|
| 1 | 6, 3, 3 | 0 | an elephant seen from the side (probably), a wooden chair at a three-quarter angle (sure), an open umbrella with a hooked handle (probably) | 3 of 3 |
| 2 | 6, 2, 2 | 0 | an elephant seen from the side (probably), a wooden chair from a three-quarter angle (probably), an open umbrella with a J-hook handle (sure) | 3 of 3 |
| 3 | 3, 2, 2 | 0 | an elephant seen side-on (sure), a dining chair with a slatted ladder back (probably), an open umbrella with a J-shaped crook handle (sure) | 3 of 3 |

Nine pictures from three writers is a small sample: it shows a new writer gets a recognisable picture from the guide alone, not a recognition rate.

Render time, measured with `bun lab/skill-timings.ts`. Each example is drawn once to warm up, then 5 times; the table gives the best, timed with `performance.now()` around `draw()` in one process per runtime, at 64 columns. Motion is one run of `spin()` for 24 frames, which includes building the mesh. Apple M4 (darwin arm64), Node 22.23.4, Bun 1.4.4. The load average was 4.06 before and 4.88 after, so other work shared the machine.

| example | still, Node (ms) | still, Bun (ms) | 24 motion frames, Node (ms) | 24 motion frames, Bun (ms) |
|---|---:|---:|---:|---:|
| arcade | 435 | 365 | 567 | 536 |
| espresso | 1183 | 947 | 1297 | 1419 |
| gem | 668 | 776 | 886 | 1083 |
| neon | 1745 | 1335 | 443 | 350 |
| pear | 41 | 77 | n/a | n/a |
| planet | 674 | 653 | 810 | 857 |
| rocket | 794 | 655 | 1039 | 607 |
| whale | 662 | 595 | 390 | 302 |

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

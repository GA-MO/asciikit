<p align="center">
  <img src="docs/img/steel-ship.png" alt="A polished steel rocket lifting off, drawn in shaded ASCII" width="240">
  <img src="docs/img/fox.png" alt="A sitting fox, drawn in shaded ASCII" width="240">
  <img src="docs/img/owl.png" alt="An owl on a branch, drawn in shaded ASCII" width="240">
</p>

<h1 align="center">asciikit</h1>

<p align="center"><b>Describe a thing. Get shaded ASCII art you can paste anywhere.</b><br>
A skill for any coding agent. It turns one sentence into a 3D scene, lights it, and draws it with <code> .:-=+*#%@</code> in graded grey. Text, ANSI, HTML, SVG or PNG, or a moving clip for a web page (<code>&lt;ascii-art&gt;</code>) or a terminal player. No dependencies.<br>
<a href="#gallery">Gallery</a> · <a href="#install">Install</a> · <a href="#use">Use</a> · <a href="#the-kit">The kit</a> · <a href="#numbers">Numbers</a></p>

It is not an image generator and not a hosted service. You describe the subject, the view, the light and the mood. The `asciikit` skill writes a short scene from simple solids, and the kit frames it, lights it with a point light and draws every cell. The same scene draws again, exactly, on Windows, macOS and Linux. The pictures above are three scenes from this repo, drawn by the kit into `docs/img/`.

Two things people miss. The light is part of the sentence: ask for a hard side light or a soft even one and the picture changes, it does not come out evenly lit. And the skill is a folder with a `SKILL.md`, so any agent that reads skills can run it, not only Claude Code.

## Gallery

Every image here is a scene in this repo, drawn by `scripts/readme-img.ts` on 2026-12-05. The [showcase page](site/) plays them in the browser, dark and light, including one that changes shape and one that turns.

<table>
  <tr>
    <td width="50%"><img src="docs/img/dagger.png" alt="An ornate dagger lying diagonally, a bright highlight down the blade" width="100%"></td>
    <td width="50%"><img src="docs/img/elephant.png" alt="An elephant walking, with a fanned ear and curled trunk" width="100%"></td>
  </tr>
</table>

One form changing into the next. `skill/examples/morph.ts` exports `scene` as a function of time, so the ball swells into a ring, the ring folds into a rounded cube, and the cube melts back. `--motion` plays that instead of a turn:

<table>
  <tr>
    <td width="25%"><img src="docs/img/morph-0.png" alt="A glossy ball" width="100%"></td>
    <td width="25%"><img src="docs/img/morph-1.png" alt="The same form as a tilted ring" width="100%"></td>
    <td width="25%"><img src="docs/img/morph-2.png" alt="The ring folding toward a rounded cube" width="100%"></td>
    <td width="25%"><img src="docs/img/morph-3.png" alt="The cube melting back toward a ball" width="100%"></td>
  </tr>
</table>

## Ask for the light

The same skull, four sentences. Only the light and the tone change. Say "lit softly and evenly" or "one hard light from the left, the other half in black shadow" and that is what you get. There is no settings panel.

<table>
  <tr>
    <td width="25%"><img src="docs/img/light-soft.png" alt="The skull lit softly and evenly from the front" width="100%"></td>
    <td width="25%"><img src="docs/img/light-side.png" alt="The skull under a hard light from the left, half in shadow" width="100%"></td>
    <td width="25%"><img src="docs/img/light-top.png" alt="The skull under a spotlight from above, the face in shadow" width="100%"></td>
    <td width="25%"><img src="docs/img/light-edge.png" alt="The skull almost a silhouette, one edge lit" width="100%"></td>
  </tr>
  <tr>
    <td>Soft and even</td>
    <td>Hard side light</td>
    <td>Overhead</td>
    <td>Edge light</td>
  </tr>
</table>

The scenes are `site/light/scenes/`. The prompts, shortened from the files:

> A human skull seen almost face-on, lit softly and evenly from the front like an overcast studio. Low contrast, no hard shadows.

> The same human skull struck by one hard light low from the left: the near half carved bright, the other half falling into deep black shadow.

## Install

```sh
npx skills add GA-MO/asciikit
```

That is the whole install for most agents. The [skills CLI](https://github.com/vercel-labs/skills) finds the `asciikit` skill, asks which agents should get it, and asks whether to install it for you (`-g`) or for the current project. It needs Node 22.20 or later. To skip the questions: `npx skills add GA-MO/asciikit -g -a claude-code codex cursor -y`. The CLI sends anonymous usage data unless you set `DISABLE_TELEMETRY=1`.

*Measured* on 2026-12-05, in an empty home folder: `npx skills add GA-MO/asciikit --list` finds one skill, `asciikit`. Adding it with `-g -a claude-code codex cursor gemini-cli github-copilot opencode -y` wrote `~/.agents/skills/asciikit` and linked `~/.claude/skills/asciikit` to it. `node ~/.agents/skills/asciikit/scripts/render.ts ~/.agents/skills/asciikit/examples/die.ts` then drew the die and wrote its five files, on Node 22.23, with nothing else installed.

| Agent | `-a` | With `-g`, lands in |
|---|---|---|
| Claude Code | `claude-code` | `~/.claude/skills/asciikit`, linked to the folder below |
| Codex, Cursor, Gemini CLI, GitHub Copilot, opencode | `codex`, `cursor`, `gemini-cli`, `github-copilot`, `opencode` | `~/.agents/skills/asciikit` |

Antigravity reads `.agents/skills` only inside a project, so install it there or copy the folder. Update with `npx skills update`.

### Claude Code plugin, if you want updates delivered

```sh
claude plugin install asciikit --marketplace GA-MO/asciikit
```

*Measured*: `claude plugin validate .` passes on this repo's `.claude-plugin/marketplace.json`. This adds the `asciikit` marketplace and installs `asciikit` from it (Claude Code 2.1.275 or later; inside a session, `/plugin marketplace add GA-MO/asciikit`, then `/plugin install asciikit@asciikit`). Use either this or `npx skills add` in Claude Code, not both, or you end up with two copies. Auto-update is off for a marketplace you add yourself: turn it on in `/plugin`, or run `claude plugin update asciikit@asciikit`.

### Claude app (claude.ai and the desktop app)

1. Turn on code execution: Settings > Capabilities > Code execution and file creation. On Team and Enterprise plans, an owner turns on Skills under Organization settings.
2. Download `asciikit.zip` from the latest release. `bun scripts/zip.ts` builds the same file from a clone. *Measured* on 2026-12-08 with `bun scripts/zip.ts`: 242,398 bytes, 82 files; the two bundled 3D models are 139,400 bytes of that before compression.
3. Open Customize > Skills, click `+`, then upload `asciikit.zip`, and turn `asciikit` on.

### By hand

Clone and link, or copy, for every agent, including Windows: [docs/install.md](docs/install.md).

Rendering needs Node 22.18 or later (Node runs the `.ts` files as they are) or Bun. Nothing to install. A browser (Chrome, Edge or Chromium, found on its own) is needed only for screenshots and for reading JPEG or WebP photos.

## Use

Ask your agent for a picture in plain words, in any language:

> Draw a steel rocket lifting off, seen from below, a hard light from the left and a bright plume, as shaded ASCII art.

The skill reads `skill/SKILL.md`, writes a scene, renders it, screenshots it and pastes the art. Name the light. "Lit evenly from the front, low contrast" and "one hard light from the left, half of it in deep shadow" draw two different pictures of the same thing.

To render an example yourself:

```sh
node skill/scripts/render.ts skill/examples/fox.ts --bg auto --out out
node skill/scripts/render.ts skill/examples/morph.ts --motion --out out
node skill/scripts/check.ts skill/examples/fox.ts
node skill/scripts/screenshot.ts out/fox.html
```

`--bg auto` writes a dark and a light copy. On a light background the picture is printed, not inverted: a floor stays blank paper and glass prints as an outline.

### On a web page

```sh
node skill/scripts/render.ts skill/examples/horse.ts --formats json --motion --bg auto --out site-assets
```

writes `horse.json` (every frame, for a dark and a light page) and copies the player `ascii-art.js` beside it. Then, in any page:

```html
<script type="module" src="ascii-art.js"></script>
<ascii-art src="horse.json"></ascii-art>
```

The player is one file with no dependencies: 11,959 bytes, 4,261 gzip (`wc -c` and `gzip -9 -c | wc -c`, 2026-12-08). The element fills its box, plays only while it is on screen, shows the first frame to a viewer who asks for reduced motion, and follows their light or dark setting (`theme="dark"` or `"light"` fixes one). A missing or broken clip shows why in the box and in the console. The horse clip, 110 columns by 24 frames for both backgrounds, is 694,853 bytes and 46,494 gzip; one background or fewer `--frames` makes it smaller. `bun test skill/tests/web.test.ts` checks all of that in headless Chrome.

### In a terminal

```sh
node skill/bin/asciikit.mjs skill/examples/horse.ts       # draw the scene, then play it
node skill/bin/asciikit.mjs site-assets/horse.json --light --seconds 5
node skill/bin/asciikit.mjs site-assets                   # every clip in a folder
```

`--light` is for a terminal with a light background, `--seconds` stops it (otherwise Ctrl-C), `--cols` and `--frames` size a scene. It runs on Node 22.18 or later and on Bun (`bun skill/bin/asciikit.mjs`); a clip also played on Node 22.15, which cannot run a `.ts` scene and says so. `skill/` is also an npm package whose `package.json` names the `asciikit` command, so `npx --yes ./skill <scene>` works from a clone. It is not on the npm registry yet: `npx asciikit` will work once it is published there, and until then that name belongs to nobody, so do not run it.

## The kit

`skill/lib/` builds and draws a scene and has no dependencies beyond Node. A scene file imports only from `skill/lib/scene.ts`:

```ts
import { capsule, sphere, union, type Scene } from "./skill/lib/scene.ts";

export const prompt = "A small bird on a branch, seen from the side, lit from the upper left.";

export const scene: Scene = {
  parts: [union(sphere(1), capsule([0, 0, 0], [1.4, 0.4, 0], 0.15))],
  light: "upper-left",
  cols: 80,
};
```

Horses, deer, big cats, eagles, swans, people and hands come ready to pose: `quadruped("horse", { pose: "gallop", phase })`, `bird("eagle", { pose: "glide" })`, `human({ pose: "wave" })`, and two real 3D models, `mesh("human", { pose: "run" })` and `mesh("hand", { pose: "fist" })`. Each takes a `view` and refuses the angles where its outline stops reading, with the reason.

`node skill/scripts/render.ts` writes txt, ANSI, HTML, SVG and PNG, and with `--formats json` a clip for the players above. `export const scene = (t) => ({ parts })` makes a scene that changes with time, and `--motion` plays it. `skill/SKILL.md` is the whole guide: the solids, the lights (`upper-left`, `side`, `top`, `front-flat`, `faces`, `close`), gloss, glass, glow, the ground, and what still reads at 64 columns.

## What is in `skill/examples/`

Fourteen scenes. Each `prompt` reads like an art direction: subject, view, light, mood. Between them they use every solid but the pyramid, every combiner including `blend()`, the figures, gloss, glass, glow, the ground, edges, and both point and even light. `bun test skill` fails if they stop covering that.

| Scene | What it is |
|---|---|
| `rocket.ts` | A retro rocket lifting off, portrait frame, a glowing flame |
| `steel-ship.ts` | A polished steel ship lifting off, a bright edge and a dark side |
| `planet.ts` | A ringed planet, cloud bands, a wide frame |
| `whale.ts` | A whale, side view |
| `stag.ts` | A porcelain stag from the deer figure, one foreleg raised, steel antlers growing and shrinking |
| `horse.ts` | A bronze stallion galloping in a circle, mane and tail streaming |
| `hand.ts` | A hand from the bundled hand model closing into a fist and opening again |
| `launch.ts` | A launch vehicle climbing across a wide frame, a plume with shock diamonds and a contrail |
| `fox.ts` | A fox sitting, three-quarter view |
| `dagger.ts` | An ornate dagger, wide frame, a highlight down the blade |
| `neon.ts` | An OPEN sign in glowing letters |
| `still-life.ts` | A glass ball, a glossy egg and a cube on a floor |
| `die.ts` | A die, three faces, pips cut in |
| `morph.ts` | A ball that becomes a ring, then a rounded cube, then a ball again |

The pyramid and the photo mode have plain scenes in `skill/tests/scenes/`. The owl and the elephant on this page live in `site/gallery/scenes/`, and the four skulls in `site/light/scenes/`.

## Numbers

Recognition by a model that saw only `skill/`. A fresh agent got a copy of `skill/` and three Thai prompts it had not seen (an elephant side-on, a wooden chair, an open umbrella), wrote one scene each, and another fresh agent named the three pictures from the screenshots alone. Five runs on 2026-12-05, a new writer and a new judge each time:

| run | renders per scene (elephant, chair, umbrella) | errors on a first render | named |
|---|---|---:|---:|
| 1 | 6, 3, 3 | 0 | 3 of 3 |
| 2 | 6, 2, 2 | 0 | 3 of 3 |
| 3 | 3, 2, 2 | 0 | 3 of 3 |
| 4 | 4, 1, 3 | 0 | 2 of 3 |
| 5 | 5, 1, 2 | 0 | 3 of 3 |

Naming the figures. Each picture was drawn by `skill/scripts/render.ts` at 120 columns (`bun lab/20-bench/panel.ts`), and ten fresh judges per picture, each shown only that one screenshot, said what it shows. Answers and scenes are in [`lab/20-bench/naming.json`](lab/20-bench/naming.json); `bun test lab/20-bench` fails if a picture drops below 8 of 10.

| picture | who wrote the scene | named |
|---|---|---:|
| a horse galloping | us, 2026-12-07 | 10 of 10 |
| a deer standing | us | 10 of 10 |
| a person running (mesh) | us | 10 of 10 |
| a fist (mesh) | us | 10 of 10 |
| a fist (rig of rounded parts) | us | 0 of 10, all said a foot |
| a chrome stallion mid-gallop | a writer that read only `SKILL.md`, 2026-12-08 | 9 of 10 |
| a runner, side view (Thai prompt) | the same writer | 9 of 10 |
| a raised fist | the same writer | 10 of 10 |

Fifteen pictures from five writers (14 named) is a small sample: it shows a new writer gets a recognisable picture from the guide alone, not a recognition rate.

Against the versions it replaces, judged blind. Two judges on 2026-12-05: the skill won 12 of 17 pairs against the v0 prototype and the lab's recommended scenes and tied 5, with no loss. A second set of 14 pairs against the best cards of `lab/gallery.html` went to the skill with both judges, after half blocks, gloss, glass that shows what is behind it, a lens angle and square-cut letters. `bun test lab/20-bench` fails if a recorded verdict is a loss. Details are in [`lab/20-bench/README.md`](lab/20-bench/README.md).

Looks, judged blind the same day. A fresh agent scored each example's dark screenshot from 1 to 10 for "would I put this on the landing page", after scoring the reference picture at 8. Six rounds, a new judge each time; the still life came after round 6 and has not been scored, and neither have the steel ship, the dagger, the fox or the morph.

| picture | score | the judge's main note |
|---|---:|---|
| the reference | 8 | contrast on the lit rim, the shadow side nearly empty |
| rocket | 6 | the closest to a hero; the flame reads as more hull |
| planet | 5 | the ring reads as a filled disc |
| whale | 5 | a straight, plank-like body |
| neon | 4 | legible but flat lettering |
| die | 4 | pips read as rings and cut-outs |

Render time of the six older examples, best of 5 after one warm-up, `performance.now()` around `draw()`, one process per runtime. Apple M4, Node 22.23.4, Bun 1.4.4, measured with `bun lab/skill-timings.ts` on 2026-12-05. The load average was 8.59 before and 11.04 after, so other work shared the machine.

| example | still, Node (ms) | still, Bun (ms) | 24 motion frames, Node (ms) | 24 motion frames, Bun (ms) |
|---|---:|---:|---:|---:|
| die | 4351 | 4188 | 4113 | 2055 |
| neon | 11966 | 7241 | 831 | 528 |
| planet | 5171 | 7022 | 3531 | 4475 |
| rocket | 8417 | 6807 | 5529 | 1648 |
| still-life | 8621 | 6794 | 1524 | 1124 |
| whale | 5228 | 3339 | 1834 | 960 |

The showcase build draws each new picture once per background and logs the time. One run of `bun site/build.ts` on the same machine, 2026-12-05, Bun 1.4.4, 3 min 54 s for the whole build:

| picture | dark (ms) | light (ms) |
|---|---:|---:|
| steel ship | 8068 | 8238 |
| morph, one frame (36 frames follow) | 894 | 960 |
| fox | 7607 | 6822 |
| dagger | 2544 | 2617 |
| owl | 17709 | 17868 |
| knot, one frame (36 frames follow) | 10259 | 10353 |
| elephant | 21035 | 20569 |
| padlock | 2106 | 2095 |

The kit has no runtime dependencies: `skill/lib` imports only `node:zlib`, `node:fs`, `node:path`, `node:url` and its own files. `bun test lab/portability.test.ts` fails on any Bun-only API in `skill/` or `site/`.

## The lab

`lab/` is the research that chose the method: one folder per experiment, each with its own README, timings and pictures. [`lab/gallery-lite.html`](lab/gallery-lite.html) shows one card per experiment. The plan is in [`docs/plans/asciikit.md`](docs/plans/asciikit.md).

## Develop

Needs [Bun](https://bun.sh) and Chrome, Edge or Chromium (found automatically; set `ASCIIKIT_BROWSER` to point at another). Runs on Windows, macOS and Linux.

```sh
bun install
bun test skill lab                               # the skill's tests, then the lab's
bunx tsc --noEmit -p . && bunx tsc --noEmit -p skill
node skill/scripts/render.ts skill/examples --bg auto --out out
bun site/build.ts && PORT=4300 bun site/serve.ts # the showcase, at http://127.0.0.1:4300/
bun scripts/readme-img.ts                        # rewrite docs/img/
```

The lab's photo scene draws a generated pear. Set `ASCIIKIT_PHOTO` to a PNG or JPEG of your own to try another; no test photos are committed.

Pushing a tag that starts with `v` (for example `git tag v1.0.0 && git push origin v1.0.0`) runs `.github/workflows/release.yml`, which builds `asciikit.zip` and attaches it to that tag's release.

## License

MIT. See [LICENSE](LICENSE).

The kit bundles two 3D models in `skill/lib/meshes/`, trimmed to the clips it uses (see [`NOTICE`](NOTICE)):

- "Animated Human" by Quaternius, CC0 1.0 (public domain), https://poly.pizza/m/c3Ibh9I3udk
- "Rigged Hand" by J-Toastie, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), https://poly.pizza/m/BEy8jbxm6A, converted and trimmed by asciikit. A picture drawn from `mesh("hand")` is an adaptation of it: credit the model where you publish one.

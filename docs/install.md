# Install asciikit by hand

`npx skills add GA-MO/asciikit` in the [README](../README.md#install) covers most agents. Use this page when you want a git clone you can `git pull`, a copy committed to one repo, or an agent the CLI does not place where the agent reads.

`asciikit` is an Agent Skill: the `skill/` folder with its `SKILL.md`. Install it as a folder named `asciikit`, because several tools require the folder name to match the skill's `name`. Nothing else needs installing: the scripts run on Node 22.18 or later, or Bun, and import nothing outside the folder. A browser (Chrome, Edge or Chromium) is used only for screenshots and for reading JPEG or WebP photos. The paths below are the ones the [isokit install guide](https://github.com/GA-MO/isokit/blob/main/docs/install.md) checked against each tool's official docs on 2026-11-10; the asciikit rows marked *measured* were run on 2026-12-05.

## Claude Code

```sh
git clone https://github.com/GA-MO/asciikit.git
mkdir -p ~/.claude/skills
ln -s "$PWD/asciikit/skill" ~/.claude/skills/asciikit
```

On Windows (PowerShell, from the folder you cloned into):

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
New-Item -ItemType Junction -Path "$HOME\.claude\skills\asciikit" -Target "$PWD\asciikit\skill"
```

If `~/.claude/skills/asciikit` already exists, move it away first, or the link lands inside it. Type `/asciikit`, or ask for a picture. A `git pull` in the clone updates a linked skill. For one repo only, copy the folder to `.claude/skills/asciikit` and commit it.

For updates without a clone, install the plugin instead: `claude plugin install asciikit --marketplace GA-MO/asciikit`. *Measured*: `claude plugin validate .` passes on the repo's `.claude-plugin/marketplace.json`.

## Claude app (claude.ai and the desktop app)

The README's steps upload the `asciikit.zip` attached to each release. To build the same file from a clone, run `bun scripts/zip.ts` (or `node scripts/zip.ts`) at the repo root. It writes `asciikit.zip` from the committed `skill/` folder with `asciikit/` at its top level, fails if `SKILL.md` is missing, and prints the file count and the size. *Measured* on 2026-12-05: it packed the then-committed `skill/` (52 files, 86,934 bytes) and every entry sat under `asciikit/`.

## Codex, Cursor, Gemini CLI, GitHub Copilot, opencode, goose, Amp, Junie

All of them read `~/.agents/skills`:

```sh
git clone --depth 1 https://github.com/GA-MO/asciikit.git
mkdir -p ~/.agents/skills
cp -R asciikit/skill ~/.agents/skills/asciikit
```

Restart the agent if `asciikit` doesn't show. For one repo, use `.agents/skills/asciikit` in that repo. *Measured*: `npx skills add GA-MO/asciikit -g -a claude-code codex cursor gemini-cli github-copilot opencode -y` in an empty home folder wrote `~/.agents/skills/asciikit` and linked `~/.claude/skills/asciikit` to it, and `node ~/.agents/skills/asciikit/scripts/render.ts ~/.agents/skills/asciikit/examples/die.ts` drew the die and wrote its five files with Node 22.23.

- Cursor: open Customize in the sidebar and go to Skills, or type `/` in Agent chat. For one repo, `.cursor/skills/asciikit` works too.
- Gemini CLI: run `/skills reload`, then `/skills list`.
- GitHub Copilot: `~/.copilot/skills/asciikit` works too. For the cloud agent, commit the skill to `.github/skills/asciikit` or `.agents/skills/asciikit`.
- opencode also reads `~/.config/opencode/skills` and `~/.claude/skills`.

## Antigravity

Antigravity reads `.agents/skills` only inside a workspace, so `npx skills add GA-MO/asciikit -g` does not reach it. Install for every workspace by copying the folder to `~/.gemini/config/skills/asciikit`, or run `npx skills add GA-MO/asciikit -a antigravity` in one workspace.

## Kiro

Kiro reads `~/.kiro/skills`, in the IDE only:

```sh
mkdir -p ~/.kiro/skills
cp -R asciikit/skill ~/.kiro/skills/asciikit
```

## Committing it to a repo

Copy the folder into the repo's skills folder for your agent and commit it, so everyone on the repo gets it:

```sh
git clone --depth 1 https://github.com/GA-MO/asciikit.git ../asciikit
mkdir -p .agents/skills
cp -R ../asciikit/skill .agents/skills/asciikit
```

## Update a copy

Copy it over again after a `git pull` in the clone: `cp -R asciikit/skill/. ~/.agents/skills/asciikit/`. A linked skill (Claude Code above) updates with the `git pull` alone. An install made with the skills CLI updates with `npx skills update`.

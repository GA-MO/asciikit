// skill/lib/clip.ts
var CLIP_MODES = ["dark", "light"];
var CLIP_LEVELS = 16;
var CLIP_FPS = { min: 1, max: 60 };
var CLIP_LIMITS = { cols: 320, rows: 640, frames: 240 };
var MAX_CELLS = CLIP_LIMITS.cols * CLIP_LIMITS.rows;
var MAX_FRAMES = CLIP_LIMITS.frames;
var BLANK = ".";
var LEVEL = /^[0-9a-f.]*$/;
var HEX = /^#[0-9a-f]{6}$/i;

class ClipError extends Error {
}
var HOW = "Export a clip with: node <skill>/scripts/render.ts <scene.ts> --formats json (add --motion for the moving version)";
var isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var show = (x) => typeof x === "string" ? JSON.stringify(x.length > 40 ? `${x.slice(0, 40)}...` : x) : Array.isArray(x) ? "a list" : x === null ? "null" : typeof x === "object" ? "an object" : String(x);
function parseClip(x, where = "clip") {
  const bad = (msg) => {
    throw new ClipError(`${where}: ${msg}. ${HOW}`);
  };
  if (!isObj(x))
    return bad(`is ${show(x)}, not an asciikit clip object`);
  if (x["asciikit"] !== 1)
    return bad(x["asciikit"] === undefined ? `has no "asciikit": 1 field, so it is not an asciikit clip` : `is clip version ${show(x["asciikit"])}; this player reads version 1, so update the player or export again`);
  const whole = (k, min, max) => {
    const v = x[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
      return bad(`"${k}" must be a whole number from ${min} to ${max}, got ${show(v)}`);
    return v;
  };
  const cols = whole("cols", 1, CLIP_LIMITS.cols), rows = whole("rows", 1, CLIP_LIMITS.rows);
  if (cols * rows > MAX_CELLS)
    bad(`${cols} × ${rows} cells is more than ${MAX_CELLS}`);
  const fps = x["fps"];
  if (typeof fps !== "number" || !Number.isFinite(fps) || fps < CLIP_FPS.min || fps > CLIP_FPS.max)
    bad(`"fps" must be a number from ${CLIP_FPS.min} to ${CLIP_FPS.max}, got ${show(fps)}`);
  const look = x["look"];
  if (look !== "glyphs" && look !== "blocks")
    return bad(`"look" must be "glyphs" or "blocks", got ${show(look)}`);
  const title = typeof x["title"] === "string" ? x["title"] : "";
  const c = x["cell"];
  if (!isObj(c))
    return bad(`"cell" must be { advance, spacing, line }, got ${show(c)}`);
  const metric = (k) => {
    const v = c[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 4)
      return bad(`"cell.${k}" must be a number from 0 to 4, got ${show(v)}`);
    return v;
  };
  const cell = { advance: metric("advance"), spacing: metric("spacing"), line: metric("line") };
  const rawModes = x["modes"];
  if (!isObj(rawModes))
    return bad(`"modes" must be an object with "dark" and/or "light", got ${show(rawModes)}`);
  const extra = Object.keys(rawModes).filter((k) => !CLIP_MODES.some((m) => m === k));
  if (extra.length)
    bad(`"modes" has an unknown key ${show(extra[0])}; it takes "dark" and "light"`);
  const modes = {};
  let count = -1;
  for (const mode of CLIP_MODES) {
    const raw = rawModes[mode];
    if (raw === undefined)
      continue;
    const at = `modes.${mode}`;
    if (!isObj(raw))
      return bad(`"${at}" must be { field, ink, frames }, got ${show(raw)}`);
    const field = raw["field"], ink = raw["ink"], frames = raw["frames"];
    if (typeof field !== "string" || !HEX.test(field))
      bad(`"${at}.field" must be a colour like "#1c1c1c", got ${show(field)}`);
    if (!Array.isArray(ink) || ink.length !== CLIP_LEVELS || !ink.every((h) => typeof h === "string" && HEX.test(h)))
      return bad(`"${at}.ink" must be ${CLIP_LEVELS} colours like "#5a5a5a"`);
    if (!Array.isArray(frames) || frames.length === 0 || frames.length > MAX_FRAMES)
      return bad(`"${at}.frames" must be a list of 1 to ${MAX_FRAMES} frames, got ${Array.isArray(frames) ? `${frames.length} frames` : show(frames)}`);
    if (count >= 0 && frames.length !== count)
      bad(`"modes.dark" has ${count} frames but "${at}" has ${frames.length}; both must have the same number`);
    count = frames.length;
    const parsed = frames.map((f, i) => {
      const fat = `${at}.frames[${i}]`;
      if (!isObj(f))
        return bad(`"${fat}" must be { text, fg }, got ${show(f)}`);
      const text = f["text"], fg = f["fg"], bg = f["bg"] ?? null;
      if (typeof text !== "string")
        return bad(`"${fat}.text" must be a string`);
      const lines = text.split(`
`);
      if (lines.length !== rows || lines.some((l) => [...l].length !== cols))
        bad(`"${fat}.text" must be ${rows} lines of ${cols} characters`);
      const levels = (v, k) => {
        if (typeof v !== "string" || v.length !== cols * rows || !LEVEL.test(v))
          return bad(`"${fat}.${k}" must be ${cols * rows} characters, each 0 to f or "${BLANK}"`);
        return v;
      };
      return { text, fg: levels(fg, "fg"), bg: bg === null ? null : levels(bg, "bg") };
    });
    modes[mode] = { field: String(field), ink: ink.map(String), frames: parsed };
  }
  if (count < 0)
    bad(`"modes" holds neither "dark" nor "light"`);
  return { asciikit: 1, title, look, cols, rows, fps: Number(fps), cell, modes };
}
function pickMode(clip, want) {
  const exact = clip.modes[want];
  if (exact)
    return { mode: want, layer: exact };
  const other = want === "dark" ? "light" : "dark";
  const layer = clip.modes[other];
  if (!layer)
    throw new ClipError("the clip has no frames");
  return { mode: other, layer };
}
function rowRuns(clip, frame, row) {
  const line = [...frame.text.split(`
`)[row] ?? ""], out = [];
  for (let c = 0;c < clip.cols; c++) {
    const i = row * clip.cols + c, f = frame.fg[i] ?? BLANK, b = frame.bg?.[i] ?? BLANK;
    const fg = f === BLANK ? -1 : parseInt(f, 16), bg = b === BLANK ? -1 : parseInt(b, 16), ch = line[c] ?? " ";
    const last = out.at(-1);
    if (last && last.fg === fg && last.bg === bg)
      last.text += ch;
    else
      out.push({ text: ch, fg, bg });
  }
  return out;
}

// skill/web/ascii-art.ts
var MONO = `Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;
var esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function frameHtml(clip, mode, index) {
  const { layer } = pickMode(clip, mode), frame = layer.frames[index % layer.frames.length];
  const rows = [];
  for (let r = 0;r < clip.rows; r++)
    rows.push(rowRuns(clip, frame, r).map((run) => {
      if (run.fg < 0 && run.bg < 0)
        return esc(run.text);
      const style = `${run.fg >= 0 ? `color:${layer.ink[run.fg]}` : ""}${run.bg >= 0 ? `;background:${layer.ink[run.bg]}` : ""}`;
      return `<i style="${style}">${esc(run.text)}</i>`;
    }).join(""));
  return rows.join(`
`);
}

class AsciiArt extends HTMLElement {
  static observedAttributes = ["src", "theme", "frame"];
  #root = this.attachShadow({ mode: "open" });
  #clip = null;
  #frame = 0;
  #timer = 0;
  #visible = null;
  #load = 0;
  #src = null;
  #started = false;
  #cache = new Map;
  #seen = new IntersectionObserver((entries) => {
    this.#visible = entries.at(-1)?.isIntersecting ?? this.#visible;
    this.#sync();
  });
  #still = matchMedia("(prefers-reduced-motion: reduce)");
  #dark = matchMedia("(prefers-color-scheme: dark)");
  #onMedia = () => this.#sync();
  connectedCallback() {
    this.#visible = null;
    this.#seen.observe(this);
    this.#still.addEventListener("change", this.#onMedia);
    this.#dark.addEventListener("change", this.#onMedia);
    if (!this.#started || this.getAttribute("src") !== this.#src)
      this.#fetch();
    else
      this.#sync();
  }
  disconnectedCallback() {
    this.#visible = false;
    this.#seen.disconnect();
    this.#still.removeEventListener("change", this.#onMedia);
    this.#dark.removeEventListener("change", this.#onMedia);
    this.#stop();
  }
  attributeChangedCallback(name, before, after) {
    if (before === after || !this.isConnected)
      return;
    if (name === "src")
      this.#fetch();
    else
      this.#sync();
  }
  get mode() {
    const theme = this.getAttribute("theme");
    const want = theme === "dark" || theme === "light" ? theme : this.#dark.matches ? "dark" : "light";
    return this.#clip ? pickMode(this.#clip, want).mode : want;
  }
  async#fetch() {
    const src = this.getAttribute("src"), load = ++this.#load;
    this.#started = true;
    this.#src = src;
    this.#stop();
    this.#clip = null;
    this.#cache.clear();
    this.#root.innerHTML = "";
    this.#set("loading");
    if (!src)
      return this.#fail('ascii-art: add a src attribute that points to a clip, for example <ascii-art src="horse.json">');
    let raw;
    try {
      const res = await fetch(src);
      if (load !== this.#load)
        return;
      if (!res.ok)
        return this.#fail(`ascii-art: ${src} answered ${res.status} ${res.statusText}. Check the path; it is relative to the page`);
      const body = await res.text();
      if (load !== this.#load)
        return;
      raw = JSON.parse(body);
    } catch (e) {
      if (load !== this.#load)
        return;
      return this.#fail(`ascii-art: ${src} could not be read as JSON (${e instanceof Error ? e.message : String(e)}). Export it again with render.ts --formats json`);
    }
    try {
      this.#clip = parseClip(raw, src);
    } catch (e) {
      return this.#fail(`ascii-art: ${e instanceof Error ? e.message : String(e)}`);
    }
    this.#frame = 0;
    this.#paint();
    this.#sync();
    this.dispatchEvent(new Event("load"));
  }
  #fail(message) {
    this.#stop();
    this.#root.innerHTML = `<style>:host{display:block}p{margin:0;font:12px/1.4 ${MONO};color:#b33;white-space:pre-wrap}</style><p role="alert"></p>`;
    const p = this.#root.querySelector("p");
    if (p)
      p.textContent = message;
    this.#set("error");
    console.error(message);
    this.dispatchEvent(new CustomEvent("error", { detail: message }));
  }
  #set(state) {
    this.dataset["state"] = state;
  }
  #paint() {
    const clip = this.#clip;
    if (!clip)
      return;
    const mode = this.mode, layer = pickMode(clip, mode).layer, width = clip.cols * (clip.cell.advance + clip.cell.spacing);
    if (!this.#root.querySelector("pre")) {
      this.#root.innerHTML = `<style>:host{display:block;container-type:inline-size}pre{margin:0;font-family:${MONO};font-size:calc(100cqi / ${width.toFixed(3)});letter-spacing:${clip.cell.spacing}em;line-height:${clip.cell.line};white-space:pre;overflow:hidden}i{font-style:normal}</style><pre role="img"></pre>`;
    }
    const pre = this.#root.querySelector("pre");
    if (!pre)
      return;
    pre.style.background = this.hasAttribute("transparent") ? "transparent" : layer.field;
    pre.setAttribute("aria-label", clip.title || "ASCII art");
    const key = `${mode}:${this.#frame}`;
    let html = this.#cache.get(key);
    if (html === undefined) {
      html = frameHtml(clip, mode, this.#frame);
      this.#cache.set(key, html);
    }
    pre.innerHTML = html;
    this.dataset["mode"] = mode;
    this.dataset["frame"] = String(this.#frame);
  }
  #sync() {
    const clip = this.#clip;
    if (!clip || !this.isConnected)
      return;
    const frames = pickMode(clip, this.mode).layer.frames.length;
    const held = this.#held(frames);
    if (held !== null) {
      this.#stop();
      this.#frame = held;
      this.#paint();
      this.#set("held");
      return;
    }
    if (this.#still.matches || frames < 2) {
      this.#stop();
      this.#frame = 0;
      this.#paint();
      this.#set("still");
      return;
    }
    if (!(this.#visible ?? this.#onScreen())) {
      this.#stop();
      this.#paint();
      this.#set("paused");
      return;
    }
    this.#paint();
    this.#set("playing");
    if (this.#timer)
      return;
    this.#timer = window.setInterval(() => {
      this.#frame = (this.#frame + 1) % frames;
      this.#paint();
    }, 1000 / clip.fps);
  }
  #held(frames) {
    const raw = this.getAttribute("frame");
    if (raw === null || raw.trim() === "")
      return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      console.error(`ascii-art: frame must be a whole number from 0 to ${frames - 1}, got ${JSON.stringify(raw)}; playing instead`);
      return null;
    }
    return Math.max(0, Math.min(frames - 1, Math.round(n)));
  }
  #onScreen() {
    const r = this.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }
  #stop() {
    if (this.#timer)
      window.clearInterval(this.#timer);
    this.#timer = 0;
  }
}
if (!customElements.get("ascii-art"))
  customElements.define("ascii-art", AsciiArt);

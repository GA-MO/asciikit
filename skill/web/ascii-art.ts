import { parseClip, pickMode, rowRuns, type Clip, type ClipMode } from "../lib/clip.ts";

const MONO = `Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type State = "loading" | "playing" | "still" | "paused" | "held" | "error";

function frameHtml(clip: Clip, mode: ClipMode, index: number): string {
  const { layer } = pickMode(clip, mode), frame = layer.frames[index % layer.frames.length]!;
  const rows: string[] = [];
  for (let r = 0; r < clip.rows; r++)
    rows.push(
      rowRuns(clip, frame, r)
        .map((run) => {
          if (run.fg < 0 && run.bg < 0) return esc(run.text);
          const style = `${run.fg >= 0 ? `color:${layer.ink[run.fg]}` : ""}${run.bg >= 0 ? `;background:${layer.ink[run.bg]}` : ""}`;
          return `<i style="${style}">${esc(run.text)}</i>`;
        })
        .join(""),
    );
  return rows.join("\n");
}

class AsciiArt extends HTMLElement {
  static observedAttributes = ["src", "theme", "frame"];
  #root = this.attachShadow({ mode: "open" });
  #clip: Clip | null = null;
  #frame = 0;
  #timer = 0;
  #visible: boolean | null = null;
  #load = 0;
  #src: string | null = null;
  #started = false;
  #cache = new Map<string, string>();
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
    if (!this.#started || this.getAttribute("src") !== this.#src) void this.#fetch();
    else this.#sync();
  }

  disconnectedCallback() {
    this.#visible = false;
    this.#seen.disconnect();
    this.#still.removeEventListener("change", this.#onMedia);
    this.#dark.removeEventListener("change", this.#onMedia);
    this.#stop();
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null) {
    if (before === after || !this.isConnected) return;
    if (name === "src") void this.#fetch();
    else this.#sync();
  }

  get mode(): ClipMode {
    const theme = this.getAttribute("theme");
    const want: ClipMode = theme === "dark" || theme === "light" ? theme : this.#dark.matches ? "dark" : "light";
    return this.#clip ? pickMode(this.#clip, want).mode : want;
  }

  async #fetch() {
    const src = this.getAttribute("src"), load = ++this.#load;
    this.#started = true;
    this.#src = src;
    this.#stop();
    this.#clip = null;
    this.#cache.clear();
    this.#root.innerHTML = "";
    this.#set("loading");
    if (!src) return this.#fail("ascii-art: add a src attribute that points to a clip, for example <ascii-art src=\"horse.json\">");
    let raw: unknown;
    try {
      const res = await fetch(src);
      if (load !== this.#load) return;
      if (!res.ok) return this.#fail(`ascii-art: ${src} answered ${res.status} ${res.statusText}. Check the path; it is relative to the page`);
      const body = await res.text();
      if (load !== this.#load) return;
      raw = JSON.parse(body);
    } catch (e) {
      if (load !== this.#load) return;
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

  #fail(message: string) {
    this.#stop();
    this.#root.innerHTML = `<style>:host{display:block}p{margin:0;font:12px/1.4 ${MONO};color:#b33;white-space:pre-wrap}</style><p role="alert"></p>`;
    const p = this.#root.querySelector("p");
    if (p) p.textContent = message;
    this.#set("error");
    console.error(message);
    this.dispatchEvent(new CustomEvent("error", { detail: message }));
  }

  #set(state: State) {
    this.dataset["state"] = state;
  }

  #paint() {
    const clip = this.#clip;
    if (!clip) return;
    const mode = this.mode, layer = pickMode(clip, mode).layer, width = clip.cols * (clip.cell.advance + clip.cell.spacing);
    if (!this.#root.querySelector("pre")) {
      this.#root.innerHTML = `<style>:host{display:block;container-type:inline-size}pre{margin:0;font-family:${MONO};font-size:calc(100cqi / ${width.toFixed(3)});letter-spacing:${clip.cell.spacing}em;line-height:${clip.cell.line};white-space:pre;overflow:hidden}i{font-style:normal}</style><pre role="img"></pre>`;
    }
    const pre = this.#root.querySelector("pre");
    if (!pre) return;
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
    if (!clip || !this.isConnected) return;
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
    if (this.#timer) return;
    this.#timer = window.setInterval(() => {
      this.#frame = (this.#frame + 1) % frames;
      this.#paint();
    }, 1000 / clip.fps);
  }

  #held(frames: number): number | null {
    const raw = this.getAttribute("frame");
    if (raw === null || raw.trim() === "") return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      console.error(`ascii-art: frame must be a whole number from 0 to ${frames - 1}, got ${JSON.stringify(raw)}; playing instead`);
      return null;
    }
    return Math.max(0, Math.min(frames - 1, Math.round(n)));
  }

  #onScreen(): boolean {
    const r = this.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  }

  #stop() {
    if (this.#timer) window.clearInterval(this.#timer);
    this.#timer = 0;
  }
}

if (!customElements.get("ascii-art")) customElements.define("ascii-art", AsciiArt);

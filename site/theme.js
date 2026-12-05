export function themeSwitch(el, labels) {
  document.documentElement.classList.add("boot");
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove("boot")));
  const q = new URLSearchParams(location.search).get("bg");
  let mode = q === "light" ? 1 : q === "dark" ? 0 : matchMedia("(prefers-color-scheme: light)").matches ? 1 : 0;
  el.innerHTML = `<span class="knob"></span>` + labels.map((l, i) => `<button type="button" data-i="${i}">${l}</button>`).join("");
  const knob = el.querySelector(".knob"), buttons = [...el.querySelectorAll("button")];
  const listeners = [];
  const apply = (instant) => {
    document.documentElement.dataset.theme = mode ? "light" : "dark";
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === mode)));
    const b = buttons[mode];
    if (instant) knob.style.transition = "none";
    knob.style.width = b.offsetWidth + "px";
    knob.style.transform = `translateX(${b.offsetLeft - 3}px)`;
    if (instant) requestAnimationFrame(() => (knob.style.transition = ""));
    listeners.forEach((f) => f(mode));
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => { if (mode !== i) { mode = i; apply(false); } }));
  document.fonts.ready.then(() => apply(true));
  apply(true);
  return { get mode() { return mode; }, on: (f) => listeners.push(f) };
}

const now = () => (window.__clock ? window.__clock() : performance.now());
const instant = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function tween(get, ms = 450) {
  let from = get(), to = from, start = -1e9;
  return {
    set(v) { from = this.value; to = v; start = now(); },
    get value() {
      const k = instant() ? 1 : Math.min(1, (now() - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      return from + (to - from) * e;
    },
  };
}

export function topBar() {
  const top = document.querySelector(".top");
  const f = () => top.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", f, { passive: true });
  f();
}

async function writeClipboard(text) {
  try {
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(() => no(new Error("clipboard timed out")), 500))]);
    return true;
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
    area.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export function copyButtons(root = document) {
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    const src = document.getElementById(b.dataset.copy);
    const text = typeof src?.copyText === "function" ? src.copyText() : src?.textContent ?? "";
    b.textContent = (await writeClipboard(text)) ? "Copied" : "Blocked";
    b.dataset.done = "";
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.textContent = b.dataset.label; delete b.dataset.done; }, 1600);
  });
}

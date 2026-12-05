import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browserPath, run } from "./platform.ts";

const DIR = join(import.meta.dir, "out");

export async function chromeEval(name: string, script: string, budgetMs = 8000): Promise<string> {
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, `${name}-${process.pid}.html`);
  await Bun.write(file, `<!doctype html><meta charset="utf-8"><body><script>(async()=>{let r;try{r=JSON.stringify({ok:await (async()=>{${script}})()})}catch(e){r=JSON.stringify({err:String(e&&e.stack||e)})}const p=document.createElement('pre');p.id='result';p.textContent=btoa(unescape(encodeURIComponent(r)));document.body.append(p)})()</script>`);
  const timing = budgetMs > 0 ? [`--virtual-time-budget=${budgetMs}`] : [];
  let out = "";
  try {
    out = await run([browserPath(), "--headless=new", "--disable-gpu", "--allow-file-access-from-files", ...timing, "--dump-dom", pathToFileURL(file).href], `headless browser for ${name}`);
  } finally {
    rmSync(file, { force: true });
  }
  const m = /<pre id="result">([^<]*)<\/pre>/.exec(out);
  if (!m?.[1]) throw new Error(`chrome produced no result for ${name}`);
  const parsed: unknown = JSON.parse(Buffer.from(m[1], "base64").toString("utf8"));
  if (typeof parsed !== "object" || parsed === null) throw new Error(`chrome result for ${name} is not an object`);
  if ("err" in parsed) throw new Error(`chrome script ${name} failed: ${String(parsed.err)}`);
  if (!("ok" in parsed)) throw new Error(`chrome result for ${name} has no value`);
  return JSON.stringify(parsed.ok);
}

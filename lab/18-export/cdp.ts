import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { browserPath } from "../core/platform.ts";

const OUT = join(import.meta.dir, "out");

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

export async function evalRealTime(script: string, timeoutMs: number): Promise<unknown> {
  const profile = join(OUT, `profile-${process.pid}-${Date.now()}`);
  mkdirSync(profile, { recursive: true });
  const proc = Bun.spawn([browserPath(), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdout: "ignore", stderr: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  try {
    const started = Date.now();
    while (!existsSync(portFile) || readFileSync(portFile, "utf8").split("\n").length < 2) {
      if (Date.now() - started > 15000) throw new Error("the browser did not open its debugging port within 15 s");
      await Bun.sleep(50);
    }
    const port = readFileSync(portFile, "utf8").split("\n")[0]!.trim();
    const list: unknown = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = Array.isArray(list) ? list.find((t: unknown) => isRecord(t) && t["type"] === "page") : undefined;
    const wsUrl = isRecord(page) ? page["webSocketDebuggerUrl"] : undefined;
    if (typeof wsUrl !== "string") throw new Error("the browser has no page to run the script in");
    return await new Promise<unknown>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`the browser script took longer than ${timeoutMs} ms`));
      }, timeoutMs);
      ws.onerror = () => reject(new Error("lost the connection to the browser"));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: `(async()=>{${script}})()`, awaitPromise: true, returnByValue: true } }));
      ws.onmessage = (ev) => {
        const msg: unknown = JSON.parse(String(ev.data));
        if (!isRecord(msg) || msg["id"] !== 1) return;
        clearTimeout(timer);
        ws.close();
        const result = isRecord(msg["result"]) ? msg["result"] : {};
        if (isRecord(result["exceptionDetails"])) {
          const ex = result["exceptionDetails"]["exception"];
          reject(new Error(`browser script failed: ${isRecord(ex) ? String(ex["description"]) : JSON.stringify(result["exceptionDetails"])}`));
          return;
        }
        resolve(isRecord(result["result"]) ? result["result"]["value"] : undefined);
      };
    });
  } finally {
    proc.kill();
    await proc.exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

export const SPACE = "asciikit webgl fps";
export const ORIGIN = "http://127.0.0.1:4104";

export async function serverUp(): Promise<void> {
  const ok = await fetch(`${ORIGIN}/14-webgl/index.html`).then((r) => r.ok, () => false);
  if (!ok) throw new Error(`nothing serves lab/ at ${ORIGIN}. Start it first: bun lab/14-webgl/serve.ts`);
}

export async function baton(script: string, timeoutMs: number): Promise<unknown> {
  const baton = Bun.which("baton");
  if (!baton) throw new Error("the baton CLI is not on PATH; it drives the real Chrome for this measurement");
  const proc = Bun.spawn([baton, "run", "--timeout", String(timeoutMs)], { stdin: new TextEncoder().encode(script), stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`baton run failed with exit code ${code}: ${err.trim().slice(0, 600)}`);
  const line = out.trim().split("\n").filter((l) => l.startsWith("{")).at(-1);
  if (!line) throw new Error(`baton printed no JSON result:\n${out.slice(0, 600)}`);
  const parsed: unknown = JSON.parse(line);
  return parsed;
}

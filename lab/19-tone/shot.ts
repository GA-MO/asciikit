import { pathToFileURL } from "node:url";
import { browserPath, run } from "../core/platform.ts";
import type { Mode } from "./spec.ts";

const SCHEME: Record<Mode, number> = { dark: 0, light: 1 };

export async function shot(html: string, png: string, scheme: Mode, w: number, h: number, scale = 1): Promise<void> {
  await run(
    [browserPath(), "--headless=new", "--hide-scrollbars", `--blink-settings=preferredColorScheme=${SCHEME[scheme]}`, `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, `--screenshot=${png}`, pathToFileURL(html).href],
    `headless screenshot of ${html}`,
  );
}

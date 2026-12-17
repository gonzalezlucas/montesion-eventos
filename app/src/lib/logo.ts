import "server-only";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const CUSTOM_LOGO = path.join(DATA_DIR, "logo.png");
const DEFAULT_LOGO = path.join(process.cwd(), "public", "logo.png");

export async function logoBuffer(): Promise<Buffer> {
  return readFile(existsSync(CUSTOM_LOGO) ? CUSTOM_LOGO : DEFAULT_LOGO);
}

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BRAND } from "./brand.ts";

// Anaiza Nest speaks in its own name (started in 2026): no other company and no older trading history anywhere in the shop's words, its source or its docs.
// Another company's name (any spelling and case; "Steadfast signs" is not it) or that older year. Written so this file does not match itself.
const CLAIM = /\bfast[\s-]?signs|since\s+20(?:03)|trading\s+(?:in\s+bangladesh\s+)?since|20(?:03)/i;

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SKIP_DIRS = new Set(["node_modules", "out", ".next", ".git", "screenshots"]);
const BINARY = /\.(png|jpe?g|webp|gif|ico|svg|woff2?|ttf|otf|pdf|zip|map|tsbuildinfo)$/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : files(path);
    return BINARY.test(name) || name === "package-lock.json" ? [] : [path];
  });
}

describe("the brand speaks only for Anaiza Nest", () => {
  it("has no other company or older history in the brand wording", () => {
    for (const text of [BRAND.oneLine, BRAND.short, BRAND.promise, ...Object.values(BRAND.supporting)]) {
      assert.doesNotMatch(text, CLAIM);
    }
    assert.match(BRAND.short, /in store in Dhaka\.$/);
  });

  it("has it nowhere in the source, the scripts, the public folder or the docs", () => {
    const checked = ["src", "scripts", "public", "docs", "deploy"].flatMap((dir) => files(join(ROOT, dir)));
    checked.push(...["README.md", "AGENTS.md", "CLAUDE.md", ".env.example", ".env.production", "package.json", "next.config.ts"].map((name) => join(ROOT, name)));

    for (const path of checked) {
      assert.doesNotMatch(readFileSync(path, "utf8"), CLAIM, path);
    }
    assert.ok(checked.length > 100, `${checked.length} files checked`);
  });
});

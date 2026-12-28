import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { oneLine } from "../scripts/print.mjs";

const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const CLI_STRINGS = fileURLToPath(new URL("../../../packages/loupe/dist/proposal/strings.js", import.meta.url));

describe("a printed line", () => {
  it("stays one line, and is otherwise the text it was given", () => {
    assert.equal(oneLine("apps/web\nshop\r\n\tb\u2028c\u001b"), "apps/web\\nshop\\r\\n\\tb\\u2028c\\u001b");
    const plain = "Loupe upgrade — apps/web (café, 日本, 👩‍💻): 0.0.1 → 0.2.0 \\ 100%";
    assert.equal(oneLine(plain), plain);
  });

  it("has the escapes of the CLI's oneLine, for every character", async () => {
    assert.ok(existsSync(CLI_STRINGS), "build the CLI first: pnpm --filter @danarocha/loupe build");
    const cli = await import(pathToFileURL(CLI_STRINGS).href);
    for (let code = 0; code <= 0xffff; code += 1) {
      const char = String.fromCharCode(code);
      if (oneLine(char) !== cli.oneLine(char)) assert.fail(`U+${code.toString(16)}: ${oneLine(char)}, the CLI ${cli.oneLine(char)}`);
    }
  });

  it("is printed by print.mjs alone: no other script calls console", () => {
    for (const file of readdirSync(SCRIPTS)) {
      if (file !== "print.mjs") assert.doesNotMatch(readFileSync(path.join(SCRIPTS, file), "utf8"), /\bconsole\b/, file);
    }
  });
});

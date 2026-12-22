#!/usr/bin/env bash
# Packs @danarocha/loupe, installs the tarball into a throwaway project and
# runs its bin: the path a product takes, which tests against `src` never do.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
pkg="$root/packages/loupe"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

expected="$(node -p "require('$pkg/package.json').version")"
tarball="$(cd "$pkg" && npm pack --pack-destination "$work" --silent | tail -n 1)"

mkdir "$work/consumer"
cd "$work/consumer"
npm init -y >/dev/null
npm install --no-audit --no-fund "$work/$tarball" >/dev/null

actual="$(./node_modules/.bin/loupe --version)"
if [ "$actual" != "$expected" ]; then
  echo "loupe --version printed '$actual', expected '$expected'" >&2
  exit 1
fi
echo "packed bin prints $actual"

# The two schemas a caller reads ship in the tarball, at the paths `exports` names.
for schema in proposal.schema.json result.schema.json; do
  if ! node -e 'require.resolve(process.argv[1])' "@danarocha/loupe/$schema" 2>/dev/null; then
    echo "the packed tarball has no @danarocha/loupe/$schema" >&2
    exit 1
  fi
done
echo "packed tarball ships proposal.schema.json and result.schema.json"

# `check --json` as a process: the whole of standard output is one Result that passes the schema it ships with,
# whatever the CLI or its bin wrote: on a check that passes, on a flag it refuses, and on an error it did not expect.
write_repo() { # <folder> [extra files as JSON]
  node -e '
  const fs = require("fs"), path = require("path");
  const files = {
    "package.json": { name: "root", private: true },
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\n",
    "apps/web/package.json": { name: "web", dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" } },
    "apps/web/tsconfig.json": {},
    "apps/web/app/page.tsx": "import { Button } from \"@repo/design-system/components/ui/button\";\n",
    "apps/web/node_modules/next/package.json": { name: "next", version: "16.3.6" },
    "apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js": "exports.version = \"19.3.0-canary-cbb046ab-20260731\";\n",
    "packages/design-system/package.json": { name: "@repo/design-system", dependencies: { "@base-ui/react": "^1.6.0", "class-variance-authority": "^0.7.1" } },
    "packages/design-system/components.json": { aliases: { ui: "@repo/design-system/components/ui" } },
    "packages/design-system/tsconfig.json": {},
    "packages/design-system/components/ui/button.tsx": "export function Button() {}\n",
  };
  Object.assign(files, JSON.parse(process.argv[2] || "{}"));
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(process.argv[1], file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content));
  }
' "$1" "${2:-}"
  git -C "$1" init -q -b main
  git -C "$1" -c user.name=t -c user.email=t@t add -A
  git -C "$1" -c user.name=t -c user.email=t@t commit -q -m start
}
repo="$work/repo"
write_repo "$repo"
check_json() { # <expected outcome> <expected exit code> <args…>
  local outcome="$1" code="$2"
  shift 2
  local status=0
  (cd "$repo" && "$work/consumer/node_modules/.bin/loupe" check --json "$@") >"$work/result.json" 2>"$work/result.err" || status=$?
  if [ "$status" != "$code" ]; then
    echo "packed loupe check --json $* exited $status, expected $code" >&2
    cat "$work/result.err" >&2
    exit 1
  fi
  (cd "$pkg" && node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { Ajv2020 } from "ajv/dist/2020.js";
    import addFormats from "ajv-formats";
    const [file, schemaFile, outcome] = process.argv.slice(1);
    const text = readFileSync(file, "utf8");
    let result;
    try { result = JSON.parse(text); } catch { console.error(`standard output is not one JSON document:\n${text}`); process.exit(1); }
    // As src/result.fixture.ts reads it.
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(readFileSync(schemaFile, "utf8")));
    if (!validate(result)) { console.error(JSON.stringify(validate.errors, null, 2)); process.exit(1); }
    if (result.outcome !== outcome) { console.error(`outcome ${result.outcome}, expected ${outcome}`); process.exit(1); }
    // The keys an untested question asks to accept, for the next run.
    const untested = result.questions.find((q) => q.id === "untested");
    console.log(untested ? untested.options.map((o) => o.value).join(",") : "");
  ' "$work/result.json" "$work/consumer/node_modules/@danarocha/loupe/result.schema.json" "$outcome")
}
# Which items are untested depends on the Node this runs on: on one Loupe hasn't been proven with, the check asks
# first, and its own question names what to accept.
untested=""
if ! untested="$(check_json ok 0 --app apps/web 2>/dev/null)"; then
  untested="$(check_json needs-answer 1 --app apps/web)"
  check_json ok 0 --app apps/web --accept-untested "$untested" >/dev/null
fi
check_json refused 1 --app >/dev/null
# An error nobody expected: the ledger's folder is a file, so writing the yes fails. A Babel config makes an
# untested item on any Node, so there is a yes to write.
repo="$work/broken"
write_repo "$repo" '{"apps/web/.babelrc": "{}\n", "packages/loupe": "not a folder\n"}'
keys="$(check_json needs-answer 1 --app apps/web)"
check_json failed 1 --app apps/web --accept-untested "$keys" >/dev/null
if [ "$(grep -c "EEXIST" "$work/result.err")" != 1 ]; then
  echo "packed check --json printed the failure's message other than once:" >&2
  cat "$work/result.err" >&2
  exit 1
fi
echo "packed check --json writes one Result to standard output: ok${untested:+ after needs-answer ($untested)}, refused at a flag, and failed at an error, its message printed once"

# `meta` loads ts-morph and the TypeScript 6 alias lazily; only an installed
# tarball shows they resolve outside this workspace.
./node_modules/.bin/loupe meta \
  --tsconfig "$root/fixture/design-system/tsconfig.json" \
  --include components \
  --out "$work/meta"
status="$(node -p "require('$work/meta/components/ui/button.tsx.json').exports.Button.props.variant.status")"
if [ "$status" != "verified" ]; then
  echo "packed loupe meta read Button.variant as '$status', expected 'verified'" >&2
  exit 1
fi
echo "packed meta reads Button.variant as verified"

# `generate` from the installed tarball, into a throwaway Product layer inside the
# fixture (it must sit in the repo), then `--check` against what it wrote.
layer="$root/fixture/app/.loupe-packed"
trap 'rm -rf "$work" "$layer"' EXIT
(cd "$root" && "$work/consumer/node_modules/.bin/loupe" generate \
  --out fixture/app/.loupe-packed \
  --design-system fixture/design-system \
  --app fixture/app \
  --specifier @/.loupe-packed >/dev/null)
(cd "$root" && "$work/consumer/node_modules/.bin/loupe" generate --check --out fixture/app/.loupe-packed >/dev/null)
# The Adapter carries the component's prop metadata, so the Toolbar can tell
# editable props from inspect-only ones in the browser.
grep -qF 'createAdapter("Button", Button$original, { props: {' "$layer/adapters/ds/ui/button.tsx"
variant="$(node -e '
  const line = require("fs").readFileSync(process.argv[1], "utf8").split("\n").find((l) => l.includes("createAdapter(\"Button\""));
  const props = JSON.parse(line.slice(line.indexOf("{ props: ") + 9, line.lastIndexOf(" });")));
  console.log(`${props.variant.editable} ${props.variant.status}`);
' "$layer/adapters/ds/ui/button.tsx")"
if [ "$variant" != "true verified" ]; then
  echo "packed generate wrote Button.variant as '$variant', expected 'true verified'" >&2
  exit 1
fi
echo "packed generate writes the Button Adapter with its prop metadata and --check passes"

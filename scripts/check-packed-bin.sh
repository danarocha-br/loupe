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

# `check`, `init` and `remove --json` as processes: the whole of standard output is one Result that passes the
# schema it ships with, whatever the CLI, its bin or a child process wrote: on a run that passes, on a flag it refuses,
# and on an error it did not expect.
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
loupe_json() { # <command> <expected outcome> <expected exit code> <args…>
  local command="$1" outcome="$2" code="$3"
  shift 3
  local status=0
  (cd "$repo" && "$work/consumer/node_modules/.bin/loupe" "$command" --json "$@") >"$work/result.json" 2>"$work/result.err" || status=$?
  if [ "$status" != "$code" ]; then
    echo "packed loupe $command --json $* exited $status, expected $code" >&2
    cat "$work/result.err" >&2
    exit 1
  fi
  (cd "$pkg" && node --input-type=module -e '
    import { readFileSync } from "node:fs";
    import { Ajv2020 } from "ajv/dist/2020.js";
    import addFormats from "ajv-formats";
    const [file, schemaFile, command, outcome] = process.argv.slice(1);
    const text = readFileSync(file, "utf8");
    let result;
    try { result = JSON.parse(text); } catch { console.error(`standard output is not one JSON document:\n${text}`); process.exit(1); }
    // As src/result.fixture.ts reads it.
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(readFileSync(schemaFile, "utf8")));
    if (!validate(result)) { console.error(JSON.stringify(validate.errors, null, 2)); process.exit(1); }
    if (result.command !== command) { console.error(`command ${result.command}, expected ${command}`); process.exit(1); }
    if (result.outcome !== outcome) { console.error(`outcome ${result.outcome}, expected ${outcome}`); process.exit(1); }
    // The keys an untested question asks to accept, for the next run.
    const untested = result.questions.find((q) => q.id === "untested");
    console.log(untested ? untested.options.map((o) => o.value).join(",") : "");
  ' "$work/result.json" "$work/consumer/node_modules/@danarocha/loupe/result.schema.json" "$command" "$outcome")
}
check_json() { loupe_json check "$@"; }
once() { # <command> <text>: the run's standard error holds <text> on exactly one line
  if [ "$(grep -c -- "$2" "$work/result.err")" != 1 ]; then
    echo "packed $1 --json printed \"$2\" other than once:" >&2
    cat "$work/result.err" >&2
    exit 1
  fi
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
once check EEXIST
echo "packed check --json writes one Result to standard output: ok${untested:+ after needs-answer ($untested)}, refused at a flag, and failed at an error, its message printed once"

# `init --json`, then `remove --json`, on a repo Loupe installs into whole: an app that lists react, runs `next dev`,
# and has a next.config.ts and a root layout init can edit.
app_files='{
  "apps/web/package.json": { "name": "web", "scripts": { "dev": "next dev" }, "dependencies": { "next": "16.3.6", "react": "19.2.4", "@repo/design-system": "workspace:*" } },
  "apps/web/next.config.ts": "import type { NextConfig } from \"next\";\n\nconst nextConfig: NextConfig = {};\n\nexport default nextConfig;\n",
  "apps/web/app/layout.tsx": "import type { ReactNode } from \"react\";\n\nexport default function RootLayout({ children }: { children: ReactNode }) {\n  return (\n    <html lang=\"en\">\n      <body>{children}</body>\n    </html>\n  );\n}\n"
}'
repo="$work/installed"
write_repo "$repo" "$app_files"
loupe_json init refused 1 --bogus >/dev/null
init_keys=""
if ! init_keys="$(loupe_json init ok 0 --app apps/web 2>/dev/null)"; then
  init_keys="$(loupe_json init needs-answer 1 --app apps/web)"
  loupe_json init ok 0 --app apps/web --accept-untested "$init_keys" >/dev/null
fi
git -C "$repo" -c user.name=t -c user.email=t@t add -A
git -C "$repo" -c user.name=t -c user.email=t@t commit -q -m init
# doctor before pnpm install: the layer resolves nothing yet, so it needs attention, with the install next.
loupe_json doctor needs-attention 1 >/dev/null
# remove runs `pnpm install`: a stand-in, first on the PATH, that writes a progress line to standard output as pnpm
# does. Under --json that line must reach standard error, once, and standard output must stay the Result's.
mkdir "$work/bin"
printf '#!/bin/sh\necho "Progress: resolved 1, reused 1, downloaded 0, added 0, done"\n' >"$work/bin/pnpm"
chmod +x "$work/bin/pnpm"
PATH="$work/bin:$PATH" loupe_json remove ok 0 >/dev/null
once remove "Progress: resolved 1"
if [ -e "$repo/packages/loupe/loupe.ledger.json" ]; then
  echo "packed remove --json said ok and left the ledger" >&2
  exit 1
fi
echo "packed init, doctor and remove --json write one Result to standard output: init ok${init_keys:+ after needs-answer ($init_keys)} and refused at a flag, doctor needs-attention, remove ok with pnpm's output on standard error"

# An error nobody expected, for each: init, where the Product layer's folder is a file, and remove, where it can't be
# written (the superuser writes anywhere, so there it is left out).
repo="$work/init-broken"
write_repo "$repo" "$(node -e 'const f = JSON.parse(process.argv[1]); f["packages/loupe"] = "not a folder\n"; console.log(JSON.stringify(f))' "$app_files")"
# The keys the first init asked to accept, on this Node: none where it asked nothing.
loupe_json init failed 1 --app apps/web ${init_keys:+--accept-untested "$init_keys"} >/dev/null
once init EEXIST
failed_runs="init"
if [ "$(id -u)" != 0 ]; then
  repo="$work/installed"
  git -C "$repo" -c user.name=t -c user.email=t@t reset -q --hard
  chmod 555 "$repo/packages/loupe"
  status=0
  # In a subshell, so a check that fails still makes the folder writable again before the script stops.
  (PATH="$work/bin:$PATH" loupe_json remove failed 1 >/dev/null) || status=$?
  chmod 755 "$repo/packages/loupe"
  [ "$status" = 0 ] || exit "$status"
  once remove EACCES
  failed_runs="init and remove"
fi
echo "packed $failed_runs --json fail at an error with one Result, the message printed once"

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

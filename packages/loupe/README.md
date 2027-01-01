# @danarocha/loupe

A dev-only toolbar for inspecting and overriding the props of real components in
a running Next.js app, then copying a Proposal for a coding agent or an engineer. This package
holds the Toolbar, the dev loader, the Adapter runtime and the `loupe` CLI,
which makes every write to the product.

**Designers: install it with the Installer plugin, not by hand.** The
[guide](https://github.com/danarocha-br/loupe#readme) covers installing, using,
removing and upgrading Loupe, and troubleshooting. This README is the CLI
reference.

## Compatibility

> Loupe 0.x supports: Next.js 16.3 with the App Router and Turbopack in
> development, on Node 22 or Bun; a pnpm workspace (an npm one is not tested
> yet) or a single app with no workspace; TypeScript; one design system kept as
> a workspace package with its source (shadcn on Base UI; an app's own
> components are not tested yet).

The package's peer ranges are what its code needs: `next` `^16.0.0` (the loader's
Turbopack rule needs the `development` condition, new in Next 16.0) and `react`
and `react-dom` `^19.0.0` (the React internals it reads are React 19's; it uses
no API newer than 19.0). Under the App Router the React that runs is the one
Next bundles.

`loupe check` grades each part of a repo as supported, not tested yet (needs a
yes) or not supported (nothing is installed). The
[guide](https://github.com/danarocha-br/loupe#is-your-setup-supported) has the
full table.

## Running the CLI

The product pins Loupe exactly, as a dev dependency of the app and of the
Product layer, so the CLI that writes the Product layer always matches the
runtime that reads it. `loupe init` adds both itself, so before the install, run
the exact release with `pnpm dlx`:

```bash
pnpm dlx @danarocha/loupe@<version> check --app apps/app
pnpm dlx @danarocha/loupe@<version> init --app apps/app
pnpm install
```

The `pnpm install` is needed because `init` never writes the lockfile.

Run from a repo, `pnpm dlx` takes that repo's own settings. Its `.npmrc` or
`pnpm-workspace.yaml` can name the registry the release comes from, and pnpm can
run the repo's own code before Loupe starts. So run it only in a repo whose code
you trust, as you would `pnpm install`.

Once installed, the CLI lives in the app, not at the repo root. Run it from the
app's folder, or from the root with `pnpm -C`:

```bash
pnpm -C apps/app exec loupe --version
```

The examples below are run from the app's folder (`cd apps/app`). Every command
finds the repo root on its own.

### In an npm workspace

Loupe installs with the repo's own package manager, pnpm or npm, and what it
prints names that one's commands: the root `package.json`'s `packageManager`
field decides, else the one lockfile at the root (a `pnpm-workspace.yaml`
counts for pnpm). Where they disagree, or nothing says, `check` and `init`
refuse the repo and say what to fix. An npm workspace is not tested yet, so
`init` asks for a yes. The examples here are pnpm's; under npm:

- **the first run**: don't use `npx` in the repo. It takes the repo's own
  settings, as `pnpm dlx` does. Install the exact release into a new folder
  outside the repo, and run that copy from the repo. From the repo root, with no
  `../loupe-release` there yet (else use another name):

  ```bash
  npm install --prefix ../loupe-release --ignore-scripts @danarocha/loupe@<version>
  ```

  ```bash
  node ../loupe-release/node_modules/@danarocha/loupe/dist/bin.js check --app apps/app
  ```

  `--prefix` puts the install beside the repo, and npm then reads neither the
  repo's `.npmrc` nor a global one: a registry or proxy it needs goes in your
  own `.npmrc`. Run `init` the same way, and delete the folder once the app has
  its own copy.

- **the install after it** is `npm install`, and the lockfile is
  `package-lock.json`, or `npm-shrinkwrap.json` where the repo has one;
- **once installed**, from the repo root:
  `npm exec --no -w apps/app -- loupe --version`. Keep the `--no`: without it,
  npm offers to fetch an unrelated package called `loupe` when Loupe isn't
  installed.

npm keeps Loupe in the root's `node_modules`, not in the app's. Halfway through
an upgrade there are two copies, the new one in the app's.

### In a single app

A repo with no workspace, its one app at the top, as `create-next-app` and
`shadcn init` leave it, gets the Product layer as a folder inside the app,
`loupe/`, beside the Next config and never under `src/`. Its design system is
the app's own components, which aren't tested yet, so `init` asks for a yes to
those. What is different there:

- **the folder has no `package.json`.** The app depends on `@danarocha/loupe`
  alone, an exact `devDependency`. The Next config imports `withLoupe` from
  `./loupe/next.cjs` (a CommonJS config requires the same path), and the root
  layout imports the mount from `@danarocha/loupe/mount`;
- **the ledger is `loupe/loupe.ledger.json`.** Every command looks for one there
  and in `packages/loupe`, and the one it finds is where Loupe is. It refuses to
  run on two;
- **Adapters are imported by an alias, `#loupe`**, which `loupe/next.cjs` sets up
  under `next dev`, in Turbopack and webpack. No file of the app's names it;
- **the commands take no app folder**: `npm exec --no -- loupe doctor`, or
  `pnpm exec loupe doctor`;
- **Tailwind reads the folder**, as it reads every file in the app, so the
  production CSS could gain a few unused classes named like a prop's values;
- **something else named `loupe` at the app's root** is never touched: `init`
  refuses, and asks you to move or rename it.

Remove Loupe before you restructure the repo, and install it again after. An app
moved to a subfolder isn't found, and one that becomes part of a workspace keeps
its folder until you do.

## The compatibility check

Check the repo against the compatibility statement before anything else.
It writes nothing, except a yes to untested items, which it keeps in
`packages/loupe/loupe.ledger.json` (`loupe/loupe.ledger.json` in a single app) so
a rerun doesn't ask again:

Before the install the app has no copy yet, so run it from the repo root with
`pnpm dlx`, in a repo you trust (above). `--app` is relative to the repo root:

```bash
pnpm dlx @danarocha/loupe@<version> check
pnpm dlx @danarocha/loupe@<version> check --app apps/app
```

Without `--app`, it asks which app when there are several. Once installed,
`pnpm exec loupe check` in the app's folder reruns it.

Every question the check asks has a flag, which answers it so it isn't asked:

- `--app <dir>`: the app, when the workspace has several; `.` names an app at
  the repo root, as the Result names it;
- `--design-system <dir>`: the design system, when the app depends on several;
- `--accept-untested <items>`: the untested items you say yes to, by key,
  comma-separated (`runtime,bundler`). The yes names what was seen: an untested
  item not accepted before that the list leaves out stops the check, which then
  writes nothing. There is no blanket yes. The keys are `next`, `router`,
  `bundler`, `runtime`, `workspace`, `typescript` and `designSystem`. A key for
  an item that isn't untested here is ignored, with a line on standard error,
  so a fixed command line keeps working once an item is tested; a key that
  names no item is refused, and nothing is written.

`init` takes the same three flags.

### The Result: `--json`

With `--json`, `check`, `init`, `doctor` and `remove` return a Result:
standard output carries exactly one JSON document, and the lines each prints
otherwise go to standard error, unchanged, with the output of what it runs
(the install for `remove`, `next build` for `doctor --build`). None asks: a
question nobody answered comes back in the Result. `check` writes only with
`--accept-untested`, recording the yes as the prompt's yes does; `init` stops
at an open question before it writes. Exit codes don't change.

```bash
pnpm dlx @danarocha/loupe@<version> check --json --app apps/app --accept-untested runtime
```

The package ships the Result's schema, `result.schema.json`
(`@danarocha/loupe/result.schema.json`). A Result holds:

- `formatVersion` (1), `loupeVersion` and `command`;
- `outcome`, one of `ok`, `needs-answer`, `unsupported`, `refused`,
  `manual-step`, `needs-attention`, `generate-failed` and `failed` (`check`
  returns the first four; `init` all of them; `doctor` and `remove` `ok`,
  `refused` and `needs-attention`; each can return `failed`), and with
  `refused` alone a `reason`: `uncommitted-files`, `unusable-ledger`,
  `other-version` (a ledger or a pin from another Loupe version), `bad-flag`,
  `outside-git`, `outside-repo` (an app or a file that leads out of the repo)
  or `not-installed` (`doctor` with no install to check).
  `failed` means the command stopped on an error it didn't expect: the message
  is on standard error, the exit code is 1, and the Result doesn't say what was
  written (`details` is null), so look at the repo before you rerun;
- `questions`: each open question's `id` (`app`, `design-system` or
  `untested`), the `flag` that answers it and its `options`, the app that uses
  the design system most marked `likeliest`;
- `next`: the next steps, each by its `kind`: `install` with the command to
  run (the repo's own package manager installing: `argv`, the program and
  then its arguments, and `cwd`, the folder to run it in, from the repo
  root), `loupe` with its `args`, `edit` with a `file` and a `snippet` (what
  to change there, with the code), `commit` with `files`. Run an `install`
  step's `argv` as it is, in its `cwd`, and never name a package manager
  yourself. A Result from a Loupe too old to carry the command has neither
  field: such a Loupe installs only with pnpm, so run `pnpm install` at the
  repo root;
- `installCommand`: the same command (`argv` and `cwd`), whether or not a step
  asks for it, for when you changed a `package.json` yourself. It is absent
  when the command stopped before it read the repo, when it failed, and when
  Loupe can't tell which package manager the repo uses, or doesn't install with
  it (`check` says which). It is absent too from a Loupe too old to carry it:
  there, run `pnpm install` at the repo root;
- `details`, the command's own. `check`'s: the `app` and `designSystem` chosen,
  every graded item (`key`, `grade`, `label`, `seen`, its `detail` and `fix`,
  and whether an untested one was `acceptedBefore`), the `react` Next bundles,
  the `uncommitted` files that would stop `init` (null outside a git
  repository, and when git couldn't list the changes: not known either way),
  and the files it wrote (`written`). `init`'s: the same `app`,
  `designSystem`, `items`, `uncommitted` and `written`, the `ledgerVersion`
  it found (null on a first install), the `upgrade` (`from`, `to`, and
  whether it `finished`), the files it `leftAsIs` because they changed since
  it wrote them, and what `generate` did (`ok`, the files `changed`, the ones
  `refused`; null when it didn't run). `doctor`'s: the `app`, the `items`,
  its `problems` and `warnings` (each an `area`, one of `check`, `versions`,
  `touch-points`, `product-layer`, `resolution` and `build`, and its `text`),
  and whether it ran the `build`. `remove`'s: the `app`, the files it
  `reverted` and `deleted`, the ones it `kept` and why, the install's exit
  code (`install`, null when it didn't run) and `uncommitted`.
- `olderCopy`, in no Result the CLI writes. The Installer plugin's runner sets
  it to `true` on the Result it writes itself for a Loupe older than the first
  release with `--json`. Its `outcome` comes from the exit code alone, so what
  `outcome` says above doesn't hold for it: 0 is `ok`, 1 `needs-attention`
  (`check` included), `init`'s 2 `manual-step` and any other code `failed`,
  whatever that code is. `questions` and `next` are empty, and `details` is
  null.

Branch on `outcome`, never on the printed lines. Paths are relative to the repo
root, with forward slashes. An additive change, such as a new detail field or
reason word, keeps the format version.

## Installing

`init` runs the check, creates the Product layer (`packages/loupe`, or `loupe/`
[in a single app](#in-a-single-app)), makes the
four edits (the app's `package.json` and Next config, the root layout and the
Biome config), then runs `generate`. Each edit is recorded in
the ledger, `loupe.ledger.json` in the Product layer. A rerun writes only what is missing; with a
newer Loupe installed, it upgrades the install (see [Upgrading](#upgrading)).
`init` won't install into an app that leads out of the repo, through a link or
by its path. It also stops, writing nothing, when it would have to edit a root
layout that a link leads out of the repo.
Loupe 0.0.4 and earlier could mount in `src/app/layout.tsx` while the app has an
`app` folder, which Next.js reads instead. A rerun of `init` calls that a manual
step, without moving the mount, and `doctor` fails it.

The first run goes through `pnpm dlx`, as above. Once the app has its copy:

```bash
pnpm exec loupe init
pnpm exec loupe init --adopt
pnpm exec loupe init --allow-dirty
```

The first is a rerun: it reapplies what is missing and lists what was edited by
hand. `--adopt`, after a "manual step", records the edit you made by hand.
`--allow-dirty` proceeds although a file it would change has uncommitted
changes.

`--adopt` and `--allow-dirty` work on the first run too, and so do the check's
answer flags, `--app`, `--design-system` and `--accept-untested`
([above](#the-compatibility-check)). With all of them given, `init` asks
nothing. Answers piped to standard input still work.

Exit codes: 0 done · 1 refused or something needs attention · 2 a manual step is
needed. On 2 it prints the file and the exact snippet; make that edit, then run
`init --adopt`.

### A production-only install

In the app's `package.json`, `init` adds the Product layer (`@repo/loupe`) to
`dependencies` and Loupe (`@danarocha/loupe`) to `devDependencies`. So an
install without dev dependencies (`npm ci --omit=dev`, `pnpm install --prod`)
holds nothing of Loupe's npm package, or of anything it depends on. It still
links `packages/loupe`, which is the repo's own files, because the app's Next
config imports `withLoupe` from there in every phase. In a single app, `init`
adds the one `devDependency`, and that folder is `loupe/`, which nothing links.

- **A start needs only that install.** Outside `next dev`, `withLoupe` returns
  the app's config as it is and loads nothing of Loupe. That holds for
  `next start` and for an `output: "standalone"` build.
- **A build needs a full install**, dev dependencies included, as the app's own
  TypeScript and CSS tooling usually do: the root layout imports the mount.
- **`next dev` with Loupe missing** starts without the Toolbar, and prints one
  line saying how to get it back. If Loupe is installed while it runs, as when
  Next installs a missing TypeScript itself, it goes on without the Toolbar
  and says to restart it.

`pnpm deploy` and Vercel haven't been tried.

## Checking an install

`doctor` checks an install against its ledger and writes nothing. It reruns the
compatibility check, compares the Loupe version in the app's `package.json`, the
ledger, `node_modules` and the CLI, checks each touch point and Product layer
file against its recorded hash, lists generated files that are older than their
sources, and checks that the Product layer resolves what it imports, that the
Loupe copy it resolves is the version its `devDependencies` pin (after an
upgrade that takes one more `pnpm install`), and that the app's Next config
resolves the Product layer the way Next loads that config: as an ES module or as
CommonJS. A touch point or generated file changed by hand is listed as drift and
left as it is.

```bash
pnpm exec loupe doctor
pnpm exec loupe doctor --build
```

Either one exits 1 when something needs attention. `--build` also runs the
app's own `next build` under Node (not the app's build script, which may run
Bun) and fails if `.next` holds `data-ds-anchor`, `__loupe`, Loupe's
`loader.cjs`, `@repo/loupe`, `@danarocha/loupe`, the
Toolbar's `data-loupe-toolbar` or its flag preview's `loupe-flag-preview`, or if
`required-server-files.json` names the loader. In a single app, whose layout
imports the mount from Loupe itself, the mount's own path,
`@danarocha/loupe/dist/mount.js`, is expected and said. It skips `.next/cache`,
`.next/dev` and source maps (they hold the app's own source, the layout's
import of the mount included), and writes the app's `.next` as any build does (Next may also
rewrite `next-env.d.ts`).

## Generating Adapters

`generate` reads every component of the design system's components folder and of
the app with the TypeScript checker, and writes the Product layer's generated files:

- `adapters/ds/…` and `adapters/app/…`: a thin `'use client'` Adapter for each
  module with at least one component that can take an Override, mirroring the
  source path;
- `meta/ds/…` and `meta/app/…`: prop metadata for every component module,
  Adapter or not;
- `adapt-list.json`: what the dev loader reads, with the design system's
  components folder (`formatVersion` 2; a format 1 file, from Loupe 0.0.7 or
  earlier, reads as `<design system>/components`).

The components folder is the one `loupe check` found: where the design system's
`components.json` `ui` alias leads (the folder named `components` above it, if
there is one), else `components` or `src/components`. `adapters/ds/…` mirrors
the paths inside it.

An app that depends on no design-system package can have its own components as
its design system: the folder its `components.json` names for `ui`, such as
`apps/web/components/ui`. `adapt-list.json` records that folder as the design
system and as its components folder, `generate` reads it once, with the app and
through the app's `tsconfig.json`, and its Adapters are in `adapters/ds/…`.
With no package name to import, they import the components by relative path, as
the app's other Adapters do. Your code keeps its own imports
(`@/components/ui/button`): the dev loader finds the file each one leads to.

```bash
pnpm exec loupe generate
pnpm exec loupe generate --check
pnpm exec loupe generate --verbose
```

With no option it reads the roots and the folder back from `adapt-list.json`.
`--check`, for CI, writes nothing and exits 1 when the files are out of date.
`--verbose` lists every component and what it became.

`init` runs the first `generate`. Its other options (`--out`, `--design-system`,
`--app`, `--specifier`, `--root`) are for running it outside an install, as this
repo's CI does on the fixture; `loupe generate --help` lists them. Relative
paths are read from the folder you run it in. An `--out` outside the repo is
refused. So is a Product layer that a link leads out of the repo, the default one
or `--out`'s, and `--check` refuses it too. With `--design-system`, it finds the
components folder as `loupe check` does. A design system whose own folder is a
link is recorded where the link leads, by its real path in the repo, which is
where the dev loader resolves its imports: `packages/ui` linking to `libs/ui` is
`libs/ui` in `adapt-list.json`, whichever of the two you name. A link that leads
out of the repo, or to its root, is refused.

It writes only files whose bytes differ, deletes generated files that left the
set, and prints a Coverage summary (Adapters, Inspect only, skipped by shape).
Every generated file carries a header with a hash of its content. If one was
edited by hand, `generate` and `--check` write nothing, name the file and exit 1.
There is no `--force`: delete the file (or `git restore` it) and rerun.

What it writes doesn't depend on `.next` or `next-env.d.ts`, which a fresh clone
doesn't have. It reads the types Next generates there (`PageProps`,
`LayoutProps` and those of `next/root-params`) from the app's folders instead,
so you can run it before `next dev`, a build or `next typegen`.

## Locating a Proposal's call sites

`locate` reads a Proposal copied from the Toolbar (the whole text, or its JSON
alone), from a file or piped on standard input, and finds each call site it
names with the same `transform` the dev loader runs, so its anchors agree with
the page's. It writes nothing, and reads only inside the repo.

```bash
pnpm exec loupe locate proposal.md
pnpm exec loupe locate --check proposal.md
```

It prints each call site's `file:line:col`, and how each prop is written there.
With `--check` it also exits 1 while an Apply change isn't in the code.

It exits 1 when a call site is gone or the number of uses around it changed
since the Proposal was copied (the same check that suspends an Override), or
when the Proposal holds a call site's path cut (`anchorCut`), which it says it
didn't look up. `--out` and `--root` work as for `generate`. The copied
Proposal names the exact command for its app, so a coding agent runs it before
and after it edits.

It reads a Proposal only once it passes every check `proposal.schema.json`
makes, by a reader written by hand (`src/proposal/read.ts`, held to the schema
by a test), and else says, in one sentence, which field is at fault. It refuses
a Proposal of another `formatVersion`, a paste over 2 MiB, and, whole, one that
names a path absolute, with `..` in it, or leading out of the repo through a
link, as `init` and `remove` judge one. A source file it reads is a regular file
of 1 MiB at most. It prints names by their pattern and anything else from the
Proposal as JSON on one line, with the same `\u` escapes, so nothing in a
Proposal can write a line of its report.

Format 3 writes each string by what it is, and `proposal.schema.json` says the
same. Page text (a Current value, a row's key, so an Instance's id) is a JSON
string on one line, cut at 80 characters in a change line and capped at 500 in
the JSON, where a cut value sets `currentCut` or `keyCut`, and a call site whose
path or anchor isn't a name and is over the cap sets `anchorCut`, since it can no
longer be looked up. The designer's text
(the title, the designer's name, notes, proposed values and a State's held value)
is one line, never cut, its strings in single quotes as JavaScript writes them. A name from code (a component, a prop, a path, an anchor,
a route, a flag's key) is checked against the pattern the loader writes, and one
that doesn't match is written as page text. Direction controls, the Unicode line
separators and control characters are written as `\u` escapes. A route's `url` is
its origin and path alone.

## Removing Loupe

`remove` undoes `init` in a fixed order: the `<LoupeMount />` block and the
`withLoupe` wrapper, then the Product layer, the Biome exclusion and the
dependencies, followed by the repo's install, `pnpm install` or `npm install`
(which updates the lockfile; Loupe itself never writes it). It reads the ledger and deletes
it last, once nothing is left.

```bash
pnpm exec loupe remove
pnpm exec loupe remove --allow-dirty
```

`--allow-dirty` proceeds although a file it would change has uncommitted
changes.

It never overwrites a hand edit. A touch point or a Product layer file changed
since Loupe wrote it is left alone and listed, and `remove` exits 1. Files git
ignores in the Product layer are kept too, except its `node_modules`. If the
mount or `withLoupe` stays (edited, or a manual step never adopted), it stops
before the Product layer, so the app still builds. Undo what it lists and run it
again: the second run works from the files as they are now, so it picks up where
the first stopped. When it removes the mount or the wrapper, it asks you to
restart a running `next dev`; `.next` is left alone.

It refuses when a file it would change has uncommitted changes (the lockfile
counts when the dependencies go), and outside a git repository. Like `init` and
`doctor`, it also refuses a ledger whose app leads out of the repo. Where
`packages/loupe`, or a folder above it, is a link to another folder of the repo,
it writes nothing and says which folder to move back in its place. If the
install fails, it puts the dependencies back so the next run retries. In a
repo Loupe can't run an install in (it doesn't say which package manager it
uses, or it uses yarn or bun), it stops before it changes anything, and says
why.

## Upgrading

An upgrade is a rerun of `init` with the newer version installed. The Installer
plugin's `/loupe:upgrade` does these steps for a designer; by hand:

1. In the app's `package.json`, set `@danarocha/loupe` to the new version,
   exact as `init` wrote it, and run the repo's install, `pnpm install` or
   `npm install`.
2. Commit both. `init` refuses while the app's `package.json` or the lockfile
   has uncommitted changes; during an upgrade it says "commit the version bump,
   then rerun".
3. Run `pnpm exec loupe init` in the app's folder.
4. In a workspace, run the install again, as `init` says to, and commit
   the lockfile with what `init` wrote. A single app needs no second install:
   commit what `init` wrote.

`init` then reconciles item by item, as on any rerun, recording each item in the
ledger before writing it. It rewrites its own unedited files, in
`packages/loupe` (where `package.json` pins the version in `devDependencies`) or
in a single app's `loupe/` (which has no `package.json`). It reapplies a touch
point that went missing and runs `generate`, which rewrites the Adapters and
`meta/`. The ledger's `loupe.version` moves last, and only when nothing was left
blocked: then `init` prints "Upgraded from Loupe <old> to <new>" and, in a
workspace, "Next: run pnpm install", or npm's. `init` never runs the package
manager, and the `package.json` it rewrote pins the new version, so until you
install, the layer keeps resolving the old Loupe and `pnpm install
--frozen-lockfile` fails. `doctor` reports a layer in that state. Commit the
lockfile with what `init` wrote. `init` refuses to start while the app's
`package.json` still pins the old version, as when a newer release runs through
`pnpm dlx`.

If a hand-edited file or a manual step stops it, the ledger keeps the old
version, and `doctor` reports "Loupe versions differ" with "Run loupe init to
finish upgrading". Restore the file (or make the manual step and run
`init --adopt`), commit, and rerun `init`; it picks up where it stopped.

The `package.json` touch point's hash leaves out Loupe's version, so a bump never
reads as drift. A ledger written by 0.0.4 or earlier still has the version in
that hash: `init`, `doctor` and `remove` recognise it by rebuilding it with the
ledger's version, and `init` records it again the new way.

Loupe 0.1.0 and earlier put the Product layer in the app's `devDependencies`,
beside Loupe. `init` recognises that edit as its own and moves the Product layer
to `dependencies`, `doctor` asks for that `init`, and `remove` takes the edit out
of either place.

Loupe never downgrades: when the installed version is older than the ledger's,
`init` refuses and writes nothing.

## The dev loader

`init` wraps the app's Next config with the Product layer's `withLoupe`
(`@repo/loupe/next`), which passes its own `adapt-list.json` to this package's.
It edits a config with one `export default <expression>`, in TypeScript or
JavaScript, and a CommonJS `next.config.js` with one top-level
`module.exports = <expression>`, which gets a `require`. For any other shape, a
config that is a function for one, it prints the edit to make by hand. So it does
for a `.mts`, `.js` or `.mjs` config that is a link into another folder, since
Next resolves its imports from there.
The loader is added for `next dev` only; every other phase, `next build`
included, gets the config back untouched. By hand, it looks like this:

```ts
import { withLoupe } from "@danarocha/loupe/next";

export default withLoupe(nextConfig, { adaptList: "../../packages/loupe/adapt-list.json" });
```

Under `next dev` it tags each JSX call site of a design-system or app component
with `data-ds-anchor` (`path › EnclosingComponent › Component[n]`, stable across
edits), `data-ds-source` (`path:line:col n/total`, a hint only) and
`data-ds-writes` (what the call site writes: its prop names, each as a literal
or an expression, whether it spreads props, and its children kind `text`,
`from-code`, `mixed`, `elements` or `none`), and swaps an import to its Adapter
where `adapt-list.json` lists one, in client code only.
`LOUPE=0 next dev` runs without any of Loupe: no loader, `<LoupeMount />` loads
no Toolbar, an Adapter the app imports directly renders its component as it is,
and the page has no `window.__loupe`. `withLoupe` is the one switch: under
`next dev` it sets `LOUPE_SWITCH` in the config's `env`, `"on"`, or `"off"` under
`LOUPE=0`, and the mount loads the Toolbar only when it is on. A layout that
mounts `<LoupeMount />` without `withLoupe` gets no Toolbar either.

## Adapters and `window.__loupe`

An Adapter module re-exports a component module and replaces the components it
adapts with `createAdapter` (`generate` emits them):

```tsx
"use client";
import { createAdapter } from "@danarocha/loupe/runtime";
import { Button as Original, buttonVariants } from "@repo/design-system/components/ui/button";

export const Button = createAdapter("Button", Original);
export { buttonVariants };
```

`generate` also passes the component's prop metadata, `{ props: {…} }`, so the
Toolbar knows which props are Editable and why the others are inspect-only.

An Adapter registers each Instance it renders, under its call-site anchor plus
the app's own keys (`… › Button[1]#m2`), and renders the component with the app's
props plus any Override. Refs, `children`, context and memoization pass through.

## The Toolbar

`<LoupeMount />` (`@danarocha/loupe/mount`, written into the root layout by
`init`) loads the Toolbar in `next dev` only. The mount is a `'use client'`
module, so a production build keeps it as a client reference, but only as a
null stub: the Toolbar's dynamic import sits inside the `NODE_ENV` condition, so
the bundler drops it, and `doctor --build` fails if it ever leaks.

The Toolbar is one right-hand panel in its own shadow root. With nothing
selected it lists every Instance on the page by component, and updates as menus
and dialogs mount. That includes server-rendered Instances and anchored client
ones with no Adapter, both inspect-only. A component on the page that the next
`generate` would add (exported by a file it reads, missing from `meta/`) is
tagged **Not generated yet**, with the command; it clears once the command has
run. Nothing regenerates on its own. **Pick** selects by clicking
the page (Esc cancels); only while Pick is on does the Toolbar stop the page's
pointer events. The inspector shows the Instance, its call site, Coverage as
"N editable props · M inspect only", each prop's Current value with a reason per
inspect-only prop, and what a library injected in one collapsed line. For an
Instance with no Adapter, or a server-rendered one, the inspector reads its
component's `meta/` file from the dev server the first time it shows it, so its
rows carry their real reasons and defaults. They stay inspect-only: a prop that
would be Editable reads `NO ADAPTER` or `ON THE SERVER`.

The same is on the console:

```js
__loupe.list()                         // adapted Instances; client ones with no Adapter and server-rendered ones (inspect-only)
__loupe.props(id)                      // Current value, injected props, Overrides, rendered props, sources, State props
__loupe.set(id, "variant", "outline")  // an Instance Override; the value it would show anyway drops it
__loupe.reset(id)                      // back to the Current value
__loupe.pick($0)                       // the Instance that rendered a DOM node
__loupe.inspect(id)                    // the inspector's rows: Editable or inspect-only with a reason, Coverage
__loupe.status                         // { overrides: false, reason } when React's internals don't check out
```

**The Current value is the app's own props**: the ones the call site writes, as
the loader records them (`data-ds-writes`). What a library adds on top, such as Base
UI's handlers, ARIA, `id` and `data-slot` on a `render={<Button/>}` trigger, is
listed apart in `injected` and gets no source, so it never reaches Coverage or a
Proposal. `authorship` is `spreads` when the call site spreads props and
`unrecorded` when it has no record; then the two can't be separated and every
live prop is in the Current value.

**State props** (`X` with `onXChange`, such as `open`/`onOpenChange`) come from
the component's types: `generate` flags them `state` in the prop metadata (a
hand-written Adapter can pass `{ state: ["open"] }`). They are Instance
scope only: `set(id, "open", true, "group")` and `"page"` throw. An Override
holds the value, and the app's `onXChange` keeps running. When the app tries to
change a held value, through the handler or its own state,
`props(id).states` reports `{ held: { value, appTried } }` and the console says
so once per attempt. Reset hands control back.

Instances rendered by a Server Component are listed from React's dev-only
`_debugInfo` and stay inspect-only. If React's dev internals don't identify the
rendering component, Overrides turn off for the page and everything is inspect-only.

### Feature flags

Feature flags are the only rule the Toolbar previews. With nothing selected, the
**Feature flags** card lists the app's flags from the Flags SDK's discovery
endpoint, `/.well-known/vercel/flags`, which the Flags Explorer reads too. Flipping
one writes the encrypted `vercel-flag-overrides` cookie that `flags/next` reads,
and the page re-renders with it. **Clear** gives one flag back to the app and
keeps the cookie's other overrides, the Vercel Toolbar's included; **Clear flag
previews** empties the cookie. A flag with no declared options is offered as on
and off.

A write sets only what the app declares. The dev server asks the endpoint again
before it writes, and refuses a key the endpoint doesn't list, or a value that
isn't one of the options it lists for that flag (a flag with no options takes
any value). A refused write changes nothing; the card says why and reads the
flags again. So a hand-made call can't add a flag your app doesn't declare to
the cookie. Where `next dev` listens on `localhost`, a write takes only an
answer that came straight from the dev server it runs in, so another program
holding the port can't add a flag. It may still be asked: a read takes whoever
answers, so where the dev server listens on [::1] alone, a program on 127.0.0.1
gets your session cookie and the access proof from a read and a write, and can
list its own flags in the card, though a write of one is refused. (An app that
replaces Node's `fetch` loses that against a program written to pass the request
on.) Where `fetch` would go through the proxy the environment names (Node's
`NODE_USE_ENV_PROXY`, or Bun, which always does), the proof and the cookie go only
to an address `NO_PROXY` names, and Loupe says so where none is named; a proxy an
app sets for itself can't be seen. Before Node 20.16 or 22.3, and under Bun, it
can't tell its own server's answer: it asks 127.0.0.1 and [::1] (and the name,
where a proxy keeps it from one of them, or none answers a list), every answer that
gives a list has to agree, and every address with a program on it gets your session
cookie, even after the other has answered. Where every address answers no list and
the name does, the name decides. (Under a
[custom server](#away-from-localhost), or on an Edge runtime page, the call
names the port, and the list is only as good as what listens there.) Clearing
asks nothing of the app, so an override for a flag it has since removed can
still be cleared. The rest of what the cookie holds is written back, declared or
not, for another 8 hours. The cookie works wherever its `FLAGS_SECRET` is used,
so give development a secret of its own.

Both steps run as Server Actions on the dev server, because both need the app's
`FLAGS_SECRET`: the endpoint checks an access proof made with it, and the cookie
is encrypted with it. Without the secret or the endpoint, the card says which is
missing. The discovery request goes to this machine, never to the host a request
names. The preview lives in the cookie, so it survives a
reload, and the Proposal builder reads it back with `previewedFlags()`.

From 0.0.4 on, a preview lasts 8 hours from the last flag you change, and then
the cookie expires. A cookie written by 0.0.3 or earlier has no expiry date and
stays until it is cleared or the browser session ends. Cookies ignore the port,
so while a preview lasts the cookie reaches every app on `localhost`, and `flags/next` answers 500 (`flags: Missing FLAGS_SECRET`) in one
that has no `FLAGS_SECRET`. Press **Clear flag previews** before you switch
projects. If another app already fails that way, delete the
`vercel-flag-overrides` cookie for `localhost` in the browser (in Chrome,
DevTools → Application → Cookies) and reload.


### Away from localhost

The Toolbar reads from the dev server through Server Actions: the flags above,
the Product layer's status, an Instance's `meta/`, and the commit a Proposal
names. They answer a page on `localhost`, `127.0.0.1`, `[::1]` or a `*.localhost`
name. Under any other name they read and write nothing, and the Feature flags
card says why. To use the Toolbar from a phone on your network or through a
tunnel, list that host in `next.config`'s `allowedDevOrigins`, which Next asks
for there too, for its own dev resources:

```ts
const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.20", "*.tunnel.example.com"],
};
```

The host to list is the one in the page's address. A reverse proxy in front has
to pass it on, as `Host` or as `X-Forwarded-Host`; the name it calls the dev
server by needs no entry. Listing the host in `serverActions.allowedOrigins`
instead lets the app's own actions through, not the Toolbar's.

The Feature flags card reaches the app's discovery endpoint where the dev server
listens, which `next dev` records as it starts: the port, the address `-H` names,
and `https` under `--experimental-https`. So a tunnel or proxy that hides the
port in the page's address changes nothing. With a certificate of your own
(`--experimental-https-key` and `--experimental-https-cert`), pass
`--experimental-https-ca` too: it is the only extra CA `next dev` gives the
server, which verifies the certificate. That certificate has to name where the
card asks: the address `-H` gives, `localhost` with no `-H` or with
`-H 0.0.0.0`, `::1` under `-H ::`, and `127.0.0.1` where `-H` gives a name.

An address `-H` gives is asked only while this machine holds it. Where it no
longer does, as after a change of network, the card says so and asks nothing.
Telling that for an address other than loopback takes Node 20.16 or 22.3: below
those, such an address is never asked. A name other than `localhost` is never
asked, since it is looked up again for each request and may then lead to another
machine: the card asks `127.0.0.1`, on the same port, which reaches the server
where the name is this machine's IPv4 loopback.

A custom server (`next({ dev: true })` behind your own `http.createServer`) is
the exception. Next records nothing there, and what its environment holds can
belong to something else. So the card asks `127.0.0.1`, on the port in the page's
address, as `192.168.1.20:3000` carries it; behind a tunnel that hides the port,
it can't reach the endpoint. A page with `runtime = "edge"` does the same: the
Edge runtime can't tell which process it runs in.

This keeps a web page that points a domain of its own at your machine from
calling them. It doesn't keep out a program on your network, which can name any
host it likes: `next dev` listens on every interface unless you start it with
`-H 127.0.0.1`.

## Licence

MIT. The [LICENSE](LICENSE) file ships in this package. The font the Toolbar
draws in, Geist Mono, keeps its own licence, the SIL Open Font License 1.1: its
full text is `OFL.txt`, in the installed package's `dist/ui/surface/fonts/`.

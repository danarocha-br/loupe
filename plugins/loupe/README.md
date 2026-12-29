# Installer plugin

The Claude Code plugin that installs, upgrades, removes and checks Loupe in a
product. It explains each change, asks the designer, runs the pinned `loupe` CLI
and goes by the Result it returns. The CLI makes every edit to the product, except one:
the upgrade skill's script sets the app's `@danarocha/loupe` to the pinned
version, and the skill commits that bump on the designer's yes. The plugin never
edits the Product layer and makes no other commit.

For how a designer installs, uses and removes Loupe, see the
[guide](../../README.md). This README is about how the plugin is built.

| Path | What it is |
| -- | -- |
| `skills/install` | Compatibility check (asking its Untested question once), the yes to the edits, `loupe init`, the install, `loupe doctor`, then a browser check that an Instance can be selected. |
| `skills/upgrade` | Where the upgrade stands, the installed copy's `check` for the install command, the bump of `@danarocha/loupe` to this plugin's pin, the install, the compatibility check, the commit of that bump on a yes, `loupe init`, in a workspace a second install for the Product layer's own `package.json`, and `loupe doctor`. It picks up where an earlier run stopped. |
| `skills/remove` | `loupe remove`, what it kept, and putting back what the removal leaves in the lockfile: peers that installing Loupe re-resolved, and in an npm workspace the Product layer's entry. It says that a `minimumReleaseAgeExclude` item in `pnpm-workspace.yaml` stays. |
| `skills/doctor` | `loupe doctor` and, on request, `doctor --build`. |
| `hooks/hooks.json` | One `PreToolUse` guard against drift (`scripts/guard.mjs`): Claude's Edit, MultiEdit, Write and NotebookEdit are refused inside the repo's Product layer, pointing at `generate`. It knows a layer by its ledger, and one that has none by its package name, `@repo/loupe`, or, for a single app's `loupe/` at the repo root, by the note in the `next.cjs` that `loupe init` wrote. It looks no higher than the repo root. It guards against a mistake and is not a security boundary: a shell command can still write there, and it lets an edit through when it can't decide. |
| `scripts/pin.mjs` | The exact Loupe release this plugin installs, and the names it installs under. A test keeps them equal to `packages/loupe`'s version, `src/names.ts` and `src/layer-place.ts`. |
| `scripts/ledger.mjs` | The one reader of what a repo says about its install: the repo root, where the ledger is and the package manager (below), the ledger's version and app, and the app's installed copy. What the ledger and the copy say it returns only once checked, and refuses the rest (below). |
| `scripts/loupe.mjs` | Runs the right CLI: the installed copy once there is one, the app's or in an npm repo the one npm hoists to the root, and before that the exact release, fetched outside the repo by pnpm in a pnpm repo and by npm elsewhere (below). It leaves one Result on standard output (below). |
| `scripts/git.mjs` | The one way the scripts run git: never on a bare repository the checkout holds (below). |
| `scripts/print.mjs` | The one way the scripts print a line of their own. A line stays one line: a line break in a name, a version or an error is printed as `\n`, and any other character that breaks a line or changes how it reads as an escape too. The rule is the CLI's `oneLine`, and a test holds the two equal. JSON, and what another program printed, pass as they are. |
| `scripts/lockfile.mjs` | Reports what an install or removal did to the repo's lockfile beyond Loupe's own entries, and restores a peer-only residue, or takes out the entry npm leaves for a workspace's removed Product layer. In a single app Loupe's own entries are its one devDependency. It reads `pnpm-lock.yaml`, and in an npm repo `package-lock.json`, or `npm-shrinkwrap.json` where there is one, and says so where there is none. It heads the report with what a production install gets now that was there for development only before, and shows a dependency that moved between two fields as one line. |
| `scripts/upgrade.mjs` | `status` says where an upgrade stands (`not-installed`, `up-to-date`, `plugin-behind`, `app-pin-not-plain`, `upgrade` or `resume`) and writes nothing. `bump` sets the app's `@danarocha/loupe` to the pin, exact, and writes only that line. |

No `bin/` and no npm dependencies: the scripts need only Node, and
`package.json` exists to run the tests (`pnpm --filter @danarocha/loupe-installer test`). Build the CLI first
(`pnpm --filter @danarocha/loupe build`): the runner's tests run it.

## The repo root, the ledger and the package manager

The plugin runs before Loupe is installed, so it can't import the CLI: `scripts/ledger.mjs` holds the CLI's four
rules in a few lines of its own, and `test/repo-rules.test.mjs` holds them equal to the built CLI's, and the release
the runner fetches under pnpm to the one the CLI's `pnpm dlx` command names.

- **The root** is the nearest `pnpm-workspace.yaml` that lists `packages`, else the nearest `package.json` with
  `workspaces`, else the top of the git repository. pnpm keeps its settings in the first file too, so one that lists no
  packages is a single app's and is passed over. With no git either, it is the nearest folder with a single app's
  ledger, then the nearest `pnpm-workspace.yaml` of settings alone. The runner, the guard and the scripts all use it.
- **The ledger** is `packages/loupe/loupe.ledger.json` in a workspace, and `loupe/loupe.ledger.json` in a single app, a
  repo with no workspace, whose Product layer is a folder in the app. The scripts look in both places, whatever the
  repo's shape: what is installed decides. A `loupe/` that is a link isn't one, and a ledger that holds only the
  check's yes is no install. Two installs are refused, in the CLI's words.
- **The package manager** is the one the root `package.json`'s `packageManager` field names, else the one whose
  lockfile or workspace file the root holds. When those files name more than one, when there is none, or when the
  field names one the plugin doesn't know, it is undecided, and the runner treats it as it does any repo that isn't
  pnpm's.
- **The lockfile** is `package-lock.json` in an npm repo, or `npm-shrinkwrap.json` where there is one, since npm then
  writes only that; and `pnpm-lock.yaml` everywhere else.

A skill installs with the command the Result's `install` step carries (`next[].argv`, in `next[].cwd`), else with the
Result's `installCommand`, which has it even when no `install` step is named: after a hand edit left `next` empty, or
before the upgrade's bump, for which the skill runs the installed copy's `check` first. So it names no package manager.
A Loupe of 0.0.9 or older has neither, and installs only in a pnpm repo, so there it runs `pnpm install`. From a newer
one, a Result with neither means there is no install to run, and the skill stops.

An npm workspaces repo needs Loupe 0.1.0 or newer, which plugin 0.1.12 is the first to pin. The check of an older one
refuses it. A single app needs Loupe 0.2.0 or newer, which plugin 0.1.17 is the first to pin.

## What a skill reads

`check`, `init`, `doctor` and `remove` return a Result: one JSON document with an
`outcome`, the questions still open, the next steps and what was found or written
(`packages/loupe/result.schema.json`). The skills branch on it, and answer a
question with the flag it names (`--app`, `--design-system`,
`--accept-untested`), never on standard input and never by reading the printed
lines, which they only relay.

`scripts/loupe.mjs` passes `--json`, so the Result is on standard output and the
CLI's lines are on standard error:

- Standard output that isn't one JSON document, the Result of the command the
  runner ran, is a bug: the runner leaves standard output empty and says so, and
  the skill stops. A Result with a higher `formatVersion` than the runner reads is
  refused the same way, saying to update the plugin.
- A copy from before 0.0.8, the first release with `--json`, runs without it, its
  lines sent to standard error. The runner writes a thin Result from how it
  ended, marked `olderCopy`: an `outcome` and no details. This is how `doctor` and
  `remove` still work on an older install.
- The runner's own refusals (another version under `--pinned`, something it won't
  run from) are a `refused` Result too.

`test/result-words.test.mjs` holds every Result word and field the skills and the
runner name against the schema, with the closing words of `upgrade.mjs status` and
`lockfile.mjs report` and the browser check's three Toolbar selectors. A skill
writes them so the test can find them: `outcome: ok`, `reason: bad-flag`,
`step: edit`, and paths such as `details.kept[].why`.

## What the scripts run, and what they refuse

A cloned repo decides what its ledger and its `node_modules` hold, and the runner turns them into a command:
the ledger's `loupe.version` into the `@danarocha/loupe@<version>` it fetches while the app has no copy, and the
ledger's `productLayer.app` into the bin Node runs; `upgrade.mjs` reads the same fields, and that app's
`package.json`. So every script reads them through `scripts/ledger.mjs`, which refuses, before anything runs:

- a `loupe.version` that isn't an exact release: `MAJOR.MINOR.PATCH` without leading zeros, optionally with a
  prerelease (`0.1.0-beta.1`), within what npm reads as a version (each number at most `Number.MAX_SAFE_INTEGER`,
  256 characters in all), since pnpm takes anything past that for a dist-tag. Ranges, tags, `v`, build metadata,
  URLs, git and `file:` specs, `npm:` aliases, spaces and anything that isn't a string are refused;
- a `productLayer.app`, or an `--app` (the last one given, as loupe takes it), that is empty, that is absolute, or
  that leads outside the repo, by `..` or by a symlink, or through a symlink that doesn't resolve; an `--app` that
  starts with `--`, which reads as an option (`--app --app apps/web`); and the app's `package.json`, which `bump`
  writes, by the same rule as the app;
- an installed copy (which one, below) reached through a symlink that doesn't resolve, that can't be read (`EACCES`),
  whose folder resolves outside the repo, whose `package.json` isn't `@danarocha/loupe` at an exact version or lies
  outside that folder, or whose `loupe` bin isn't a file inside that folder, symlinks resolved;
- a ledger that isn't a JSON object, or a `loupe` or `productLayer` in it without its `version` or `app`;
- two ledgers, `packages/loupe`'s and `loupe/`'s, that each record an install.

A refusal names the file and the field, says what to do, and neither runs nor writes anything: `loupe.mjs` exits 4,
with a `refused` Result, and `upgrade.mjs` exits 2. Nothing falls back to running something else. `--pinned` never runs the ledger's
version, but a ledger the reader refuses stops it too, since `loupe init` would read the same ledger next. The
installed copy is still the repo's own code, as `next dev` is: the runner bounds which file it runs, not what that
file does.

The installed copy is `<app>/node_modules/@danarocha/loupe`, and in a repo that isn't npm's nothing else. npm keeps one
copy for the workspace, in the root's `node_modules`, and one in the app's only while the two need different versions, in
the middle of an upgrade. So in an npm repo the runner looks in the app's `node_modules` first, then in each folder's
above it, up to the repo root and never past it, as Node does. The first copy it finds is the one: when it refuses
that one, it stops, and runs neither the next copy up nor a fetched release. An npm copy must also really be in the
root's `node_modules`, or in that of the folder it was found from: npm links a workspace package that takes the name
`@danarocha/loupe` there, and that folder is refused, as is a `node_modules` that is a link to another folder. It reads
the bin from that copy's `package.json` and starts it with its own Node: never `node_modules/.bin/loupe`, and nothing
found on `PATH`.

A checkout can also hold a bare repository as ordinary committed files, and git run inside that folder obeys its
`config`, which can name programs (`core.fsmonitor`, `gpg.program`, a filter, a hook, a remote's `uploadpack`) that even
a `git status` or a `git log` starts. `scripts/git.mjs` looks for one from the working folder up, before any `.git`, and
refuses it. `lockfile.mjs` and `upgrade.mjs` run git through it alone, and exit 2. `loupe.mjs` and `upgrade.mjs` ask it
before anything else, so nothing runs there: not a Loupe from before the CLI took the same care (0.0.9 and older), and
not the git commands of a skill, which stops at the refusal (`reason: outside-git`). `git.mjs` also passes git
`-c safe.bareRepository=explicit`, the same refusal by git itself, which git older than 2.38 ignores. A repository, a
worktree, a submodule and a folder below any of them work as before, since git finds each by its `.git`, which no commit
can hold.

While the app has no copy yet, the runner uses neither `pnpm dlx` nor `npx`. Run from the repo, each lets the
checkout choose what is fetched and what runs, before the designer has said yes to anything: `.npmrc` names
registries, shells and Node options, `node_modules/.bin` goes on `PATH`, and `pnpm dlx` also reads
`pnpm-workspace.yaml` and runs `.pnpmfile.cjs`. So pnpm, in a pnpm repo, or npm installs the release into a new folder
in the designer's cache (`$XDG_CACHE_HOME`, else `~/.cache`), the runner starts its bin with its own Node from the
repo root, and removes the folder. `test/release-fetch.test.mjs` does this with the real pnpm and npm, from a checkout
that configures all of that. From plugin 0.1.13, the fetch under npm passes `--ignore-scripts` as well, so the
release's install scripts run under neither tool. Before the tool's own output, the runner says that what it reports is
about that temporary folder: pnpm can report a `minimumReleaseAgeExclude` entry it wrote there, which would read as a
change to the repo's.

The cost: nothing the repo configures applies to that fetch, so these have to work outside the repo, in the designer's
own setup:

- a private or mirrored registry, a proxy or auth that only the repo's `.npmrc` or `pnpm-workspace.yaml` names;
- pnpm itself: the version the `packageManager` field pins isn't used (Corepack falls back to its default), and a
  per-folder version manager (mise, asdf, Volta) needs a global default, or there is no pnpm to run.

## Installing the plugin

```bash
claude plugin marketplace add danarocha-br/loupe
claude plugin install loupe@loupe
```

For a local checkout, `claude --plugin-dir plugins/loupe` loads it for one session.

## Why `init` runs before the dependency is added

The install skill runs `loupe init` through a one-off run of the exact pinned
release, and `init`'s `package.json` edit adds that same exact version. Adding
the dependency first would write `package.json` and the lockfile before the
designer's yes, and `init` refuses to run while those files have uncommitted
changes.

## The lockfile

`loupe init` never writes the lockfile, so the install skill runs the install
step's plain install (never an add, an update or an override, which re-resolve
more than Loupe). In an npm repo that is `npm install`, which adds only Loupe's own entries and packages, on the
shadcn monorepo template. pnpm can also write a `minimumReleaseAgeExclude` entry into
`pnpm-workspace.yaml` then, which the upgrade's commit takes. Measured on
orbix-ai, a pnpm workspace, that install changes only:

- Loupe's own importer entries and packages;
- an optional `typescript` peer in the packages that don't depend on TypeScript
  themselves, re-resolved from 5.9.3 to the 6.0.3 that Loupe's TypeScript 6 dependency brings;
- other peers, sometimes. On an install-and-remove round trip it also re-resolved
  `@hookform/resolvers`' peer `ajv` in apps/storybook from 6.15.0 to 8.20.0.
  `lockfile.mjs` counts it as a peer re-resolution, like the TypeScript ones.

`radix-ui: "latest"` stays at its locked version: an install only re-resolves
importers whose `package.json` changed, and the design system's didn't. Earlier
runs saw it move because they added a root `pnpm.overrides` entry, which
re-resolves every importer.

`loupe remove`'s own `pnpm install` takes Loupe's entries out but keeps the
TypeScript 6 peers, since they still resolve. On that round trip it put the `ajv`
peer back on its own. `scripts/lockfile.mjs restore` puts back the lockfile from the
commit before the install, only when peer re-resolutions are the sole difference
and `pnpm install --frozen-lockfile` accepts it, or `npm ci` in an npm repo.

npm leaves something else in a workspace: `loupe remove`'s own `npm install` keeps the entry for `packages/loupe`,
marked `extraneous`, and no later `npm install` or `npm prune` takes it out. npm installs nothing from it and `npm ci`
accepts it, so the report doesn't count it as a change: the result is `unchanged`, and a line of its own says it is
there. `restore` then takes out that entry alone, rather than write the old commit's file over what changed since, and
checks it with `npm ci --dry-run --ignore-scripts`, which compares the lockfile with every `package.json` as `npm ci`
does, runs none of the repo's scripts and leaves `node_modules` as it is. A single app's `loupe/` is no package, so npm
leaves nothing for it.

The report also says when the change makes a production install get a package that only a development one got before,
whichever `package.json` caused it, under `Now installed in production`, and the closing word is then
`other-changes`. npm's lockfile marks an entry `dev`; an entry that loses the mark, `devOptional` included, is one
`npm ci --omit=dev` installs. pnpm's marks nothing, so the report follows the `dependencies` and
`optionalDependencies` of every workspace package through the `snapshots` section, resolved optional peers included.
It goes by name and version, lists only a package the lockfile already had, and can't know what a bundler puts into a
build. Where peers are all that differ the word stays `peers-only`, since putting the lockfile back takes it out again.

Neither command reads or writes a lockfile that is a symlink.

## Why an upgrade goes to the pin

The upgrade skill moves a repo to `LOUPE_VERSION` and nowhere else, never to
"latest". A plugin release installs exactly one Loupe release, so a designer
gets a newer Loupe by updating the plugin and then running `/loupe:upgrade`. The
skill runs `init` with `--pinned`, which refuses when the app's installed copy
isn't that release, and it never goes back: an install ahead of the plugin gets
`plugin-behind` and a pointer to the plugin update.

The bump is the one edit the skill makes outside the CLI, because Loupe has no
`loupe upgrade` command: the project decided against one, so the skill makes the
bump itself. It is also the one thing the skill commits: `init` refuses to run while
the app's `package.json` or the lockfile has uncommitted changes, so the bump has
to be committed first. `bump` itself refuses while those two files or
`pnpm-workspace.yaml` have changes, so the commit holds the bump and what its
install wrote, and nothing else.

Every commit the skill makes has to pass a frozen install on its own. A resumed
run can make a second one: `init` may have stopped after it rewrote the app's
`package.json` or the Product layer's, and the resumed run's install puts that
in the lockfile. So the commit takes a workspace's `packages/loupe/package.json`
when it has changes, and waits while any other `package.json` holds a dependency
change of the designer's own.

`init` leaves alone a file changed by hand, and the upgrade can't finish while it differs. A file under
`packages/loupe`, or a single app's `loupe/`, is one `init` writes whole, so the skill offers to restore it or to have
the designer move it aside (`adapt-list.json` only to restore).
The root layout, the Next config, the app's `package.json` and the Biome config are the repo's own, which `init` only
edits, so there it offers to restore the file or keep the edit: moved aside, it would not come back. Where the older
file would undo later changes too, such as the version bump, the skill puts back the hand-edited lines alone.

## Releasing

Each plugin release installs exactly one Loupe release. Designers get the plugin from `main`, so npm has to have that
Loupe before `main` pins it: merged first, the plugin asks npm for a version it doesn't have, and every install fails.
A plugin release with no new Loupe leaves `LOUPE_VERSION` alone, and designers on that Loupe get `up-to-date` from the
upgrade skill.

For a new Loupe:

1. **Open the release pull request.** It bumps `LOUPE_VERSION` in `scripts/pin.mjs` with
   `packages/loupe/package.json`, and `.claude-plugin/plugin.json` with them. Bring its branch up to date with `main`:
   CI tests the two merged, and what is published is the branch alone.
2. **Wait for `verify` and `visual` to pass, and review it.** `pin-on-npm` is red until step 5, by design: npm doesn't
   have the version yet. The change should touch neither `.github/workflows/publish.yml` nor `packages/loupe/release.ts`,
   since the publish runs the branch's own copies.
3. **Run the `publish` workflow** (Actions > publish > Run workflow). Pick the pull request's branch, not `main`, and
   give the full SHA of its last commit. It runs on that branch because npm's provenance names the commit the run is on
   as the package's source. It refuses a commit it isn't running on, one CI hasn't passed on, a version npm has, a
   prerelease, and a package that isn't what its `package.json` describes.
4. **Approve it.** The run stops before the publish. Its summary shows the version, the commit, the file count, the
   dependencies and the hashes of the one tarball it built, and approving publishes that tarball.
5. **Check npm.** `npm view @danarocha/loupe@<version> version dist.integrity` answers with the integrity the summary
   showed; npm can take a few minutes to have it. Then re-run `pin-on-npm`, which goes green.
6. **Try the upgrade from npm, then merge,** with no more commits on the branch: Loupe ships `packages/ui` and
   `packages/patterns` too, so one there would leave `main` with a Loupe npm doesn't have.
7. **Tag the published commit:** `git tag v<version> <commit>`, then `git push origin v<version>`. A squash merge leaves
   that commit off `main`, and it is the one the provenance names. The tag is pushed by hand, so the workflow never needs
   write access to the repository. A GitHub release is optional: the pull request already holds the notes.

`npm audit signatures`, in a project that has Loupe installed, checks the provenance.

### Setting it up, once

Only the maintainer can do this. npm drops a trusted publisher that hasn't published within 2 days of being created, so
do the second step on the day of the first release, once its pull request is green.

1. **The environment, on GitHub** (Settings > Environments > New environment):
   - Name: `npm`.
   - Required reviewers: `danarocha-br`, the maintainer.
   - Prevent self-review: off, or the maintainer can't approve a run they started.
   - Allow administrators to bypass configured protection rules: off.
2. **The trusted publisher, on npmjs.com** (the package > Settings > Trusted publishing > GitHub Actions). Every field is
   case-sensitive, and npm doesn't check them until the first publish:

   | Field | Value |
   | -- | -- |
   | Organization or user | `danarocha-br` |
   | Repository | `loupe` |
   | Workflow filename | `publish.yml` |
   | Environment name | `npm` |
   | Allowed actions | `npm publish` ticked, `npm dist-tag` not |

   Without `npm publish` ticked, npm lets the workflow stage a version and not publish it. Without the environment name,
   npm would take a publish that skipped the approval.
3. **After the first release from CI, turn tokens off** (the package > Settings > Publishing access): choose
   "Require two-factor authentication and disallow tokens", then revoke any npm token that can still publish. The
   trusted publisher keeps working, and so does publishing by hand, which asks for the second factor.

### Publishing by hand

The fallback while no release has gone through CI yet, and after that only when CI can't publish: it leaves no
provenance. In place of steps 3 and 4, from a clean checkout of the pull request's last commit, after
`pnpm install --frozen-lockfile`:

```bash
cd packages/loupe && npm publish
```

`prepack` builds first. A publish that fails with `E404 Not Found - PUT` means the npm login has expired: `npm login`,
then again.

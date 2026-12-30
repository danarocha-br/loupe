---
name: remove
description: Remove Loupe from this repo - run loupe remove, which undoes loupe init in order and never overwrites a hand edit, relay what it kept, and put back what the removal leaves in the lockfile.
---

# Loupe: remove

The `loupe` CLI does the removal; this skill explains, asks, runs it and relays what it says. **You never edit
Loupe's Product layer yourself, by any tool** (a hook refuses Edit and Write there), and you never commit.

Run every command from the repo root: the folder with the workspace file (a `pnpm-workspace.yaml` that lists `packages`,
or a `package.json` with `workspaces`), else the top of the git repository. `LOUPE` below means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/loupe.mjs"`, which runs the app's own Loupe copy, the one that wrote the Product
layer.

`<layer>` below is the Product layer's folder, the one that holds `loupe.ledger.json`: `packages/loupe` in a workspace,
and `loupe` in a single app, a repo with no workspace file, whose `<app>` is `.`, the repo root.

Any folder or file name from the repo, wherever you got it (a Result, git, a file, the designer), goes into a command
as one argument, quoted for the shell you run it in. If it holds anything but letters, digits, spaces, `.`, `_`, `/`, `@`, `-`, `(`, `)`,
`[` and `]`, show the designer the command and wait for a yes before you run it.

## The Result

`LOUPE check`, `init`, `doctor` and `remove` print one Result on standard output, in JSON, and the CLI's own lines on
standard error. Branch on the Result's `outcome` and, under `outcome: refused`, on its `reason`: never on a printed
line or on how the command ended. The lines are for the designer: relay them word for word where a step says to.

- `next` is what comes after, in order. A step's `next[].kind` names it. `step: install` carries its command: run
  `next[].argv` (the program, then its arguments) in `next[].cwd` (from the repo root), with a 10-minute timeout.
  `step: loupe` is `LOUPE` with `next[].args`, `step: commit` names the `next[].files` that are the designer's to
  commit, never yours, and `step: edit` names a `next[].file` and a `next[].snippet`. The snippet is instructions with
  code inside them: show it to the designer, and never paste it into the file as it is.
- **The install**, below, is the command of the latest `step: install` you were given in this run that has one. With
  none, it is the latest Result's `installCommand.argv`, run in `installCommand.cwd` with the same timeout. With
  neither, and a `loupeVersion` of 0.0.9 or older (those install only in a pnpm repo), it is `pnpm install` at the
  repo root. With neither from a newer Loupe, there is no install to run: relay the lines and stop.
- `outcome: failed`: the command stopped on an error it didn't expect, and it doesn't say what was written. Relay
  standard error, run `git status --short`, and stop.
- Standard output is empty: there is no Result. Relay what standard error says, run `git status --short`, and stop.
- `olderCopy` is true: the app's Loupe is from before the Result, so the runner wrote one from how the command ended.
  It has an `outcome` and nothing else: `details` is null and `next` is empty. What happened is in the lines.

## 1. Before anything

If neither `packages/loupe/loupe.ledger.json` nor `loupe/loupe.ledger.json` exists, Loupe isn't installed here (or was
already removed): say so and stop.

## 2. Explain, and ask for the yes

Tell the designer that `loupe remove`:

- takes out the `<LoupeMount />` block and the `withLoupe` wrapper first, and stops there if either was edited
  by hand, so the app still builds;
- then deletes the Product layer files it wrote and can still recognise by hash, removes the Biome
  exclusion if it added one and what it added to the app's `package.json` (a dependency and a devDependency, or in a
  single app the devDependency alone), and runs the install;
- leaves anything changed by hand where it is and lists it, with what to undo by hand;
- leaves what installing Loupe added to `pnpm-workspace.yaml`, where the repo has one;
- deletes its ledger last, only when nothing is left.

Ask: "Shall I remove Loupe?" Continue only on a clear yes.

## 3. Run `loupe remove`

Run `LOUPE remove`, with a 10-minute timeout. Add `--allow-dirty` only when the designer agreed to it below. Then by
`outcome`:

- `outcome: ok`: everything Loupe wrote is gone. When `details.app` is null, there was nothing to remove.
- `outcome: needs-attention`: something is left. Relay what `details.kept[]` names (`details.kept[].file` and
  `details.kept[].why`) and what the lines say to undo by hand, word for word. When `details.install` isn't 0 or null,
  the install failed: relay its error. Offer to make those undo edits; make them only on a yes (touch-point files are
  outside `<layer>`; for a kept file inside it, delete it only if the designer says so). Then run `next`'s
  `step: loupe`; when its `next[].args` include `--allow-dirty`, ask first, since what this run changed isn't
  committed. If one of those undo edits was to a `package.json`, run the install once that run ends `outcome: ok`: it
  had no dependency left to take out itself, so it ran none.
- `outcome: refused` with `reason: uncommitted-files`: nothing was written. List `details.uncommitted`. If the
  install itself was never committed (`git log --oneline -1 -- <layer>/loupe.ledger.json` shows nothing),
  those files are the install's: say so, and ask whether to remove it anyway, which passes `--allow-dirty`.
  Otherwise ask the designer to commit or stash them first, then run `next`'s `step: loupe`.
- `outcome: refused` with any other reason: relay the lines and stop.

With `olderCopy`, `outcome: ok` means it is gone. On `outcome: needs-attention`, relay the lines word for word: they
say what stopped it or what was kept. Ask the designer how to go on: commit or stash, run it with `--allow-dirty`
(only on their say), or make the edits the lines name. Then run `LOUPE remove` again.

## 4. The lockfile

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/lockfile.mjs" report --base auto`. `auto` compares with the commit
before Loupe's ledger was added (with `HEAD` if the install was never committed). By the word on its closing line, the
script's own `Result: <word>`:

- `unchanged`: what each package depends on is as it was before the install. Say that, not that the lockfile is
  identical: the script compares what the app, and in a workspace each package, depends on, so a transitive entry can
  still differ.
- `peers-only`: the lockfile kept a peer the install re-resolved while Loupe was installed (usually the TypeScript 6
  one), because it still resolves. Offer to put the lockfile back, with the command below. When the lines have a
  `Now installed in production` part, say that a production install now gets those packages, which were there for
  development only, and that putting the lockfile back takes them out again.
- `other-changes`, `loupe-only` or `loupe-and-peers`: the lockfile changed for other reasons since the install, or
  Loupe's entries are still there. Relay the lines; don't offer to put the lockfile back. When they have a
  `Now installed in production` part, point it out: a production install now gets those packages, which were there
  for development only.

After `unchanged` or `other-changes`, the lines can also have a `Left by` part: the file still has an entry for the
deleted `packages/loupe`. Say that it is harmless and that no later install takes it out, and offer to, with the same
command.

The command for both offers, run only on a yes, is
`node "${CLAUDE_PLUGIN_ROOT}/scripts/lockfile.mjs" restore --base auto`. It writes only the lockfile the report names
(`pnpm-lock.yaml`, `package-lock.json` or `npm-shrinkwrap.json`): for `peers-only` the whole file from that commit, and
otherwise that entry taken out and nothing else. It keeps what it wrote only if a frozen install accepts it; if not, it
puts the current one back.

## 5. Wrap up

Show `git status --short`. Where the repo has a `pnpm-workspace.yaml`, look in it for a `minimumReleaseAgeExclude`
item that names `@danarocha/loupe`, such as `'@danarocha/loupe@<version>'`. The install or an upgrade added it,
`loupe remove` leaves it, and `git status` doesn't list it once it is committed. So when there is one, say that it
stays, and how to take it out by hand: delete that item from the list, and the `minimumReleaseAgeExclude` key with it
when no other item is left.

Tell the designer to restart `next dev`, since a running dev server still has Loupe loaded. If `<app>/AGENTS.md` or
`<app>/CLAUDE.md` appear as untracked, Next wrote them on its first `next dev`; they aren't Loupe's, so leave them and
mention it. The changes are theirs to review and commit.

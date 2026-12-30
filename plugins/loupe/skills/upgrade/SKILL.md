---
name: upgrade
description: Upgrade Loupe in this repo to the release this plugin installs - check where the upgrade stands, bump @danarocha/loupe to that exact version, install, commit the bump on a yes, rerun loupe init, install again in a workspace, then run loupe doctor and tell the designer to restart next dev.
---

# Loupe: upgrade

An upgrade moves an install to the one Loupe release this plugin installs, never to "latest" and never to a version
the designer names. The `loupe` CLI does the real work: rerun with the newer version installed, `loupe init`
reconciles the Product layer and its edits item by item and records the new version last. This skill bumps the one
dependency, installs, commits that bump on a yes, runs `init` and relays what it prints. **You never edit
Loupe's Product layer yourself, by any tool** (a hook refuses Edit and Write there), you never run a package at
`@latest`, add or update a dependency other than by step 4's bump, or add an override, and the only commit you make is the
version bump in step 6, on a clear yes. Loupe never moves an install to an older version.

Run every command from the repo root: the folder with the workspace file (a `pnpm-workspace.yaml` that lists `packages`,
or a `package.json` with `workspaces`), else the top of the git repository. `LOUPE` below means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/loupe.mjs"`, which runs the app's own Loupe copy once it is installed. `UPGRADE`
means `node "${CLAUDE_PLUGIN_ROOT}/scripts/upgrade.mjs"`. `<app>` is the app's folder that `status` prints, `<old>` is
the Loupe version the ledger records, `<new>` the one this plugin installs and `<lockfile>` the repo's lockfile as
`status` prints it: `pnpm-lock.yaml`, `package-lock.json` or `npm-shrinkwrap.json`. A step that names `pnpm-workspace.yaml` means it
only where the repo has one. When a command refuses for a reason no step below covers, relay what it printed word for
word and stop; never work around it.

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
  `step: loupe` is `LOUPE --pinned` with `next[].args`, `step: commit` names the `next[].files` that are the
  designer's to commit, never yours, and `step: edit` names a `next[].file` and a `next[].snippet`. The snippet is
  instructions with code inside them: show it to the designer, and never paste it into the file as it is.
- **The install**, below, is the command of the latest `step: install` you were given in this run that has one. With
  none, it is the latest Result's `installCommand.argv`, run in `installCommand.cwd` with the same timeout. With
  neither, and a `loupeVersion` of 0.0.9 or older (those install only in a pnpm repo), it is `pnpm install` at the
  repo root. With neither from a newer Loupe, there is no install to run: relay the lines and stop.
- The one commit you make is the version bump: step 6 commits it on a yes, even though the `next` of step 5's check
  names those files under `step: commit`. Don't run that `next`: steps 6 and 7 are it.
- `outcome: failed`: the command stopped on an error it didn't expect, and it doesn't say what was written. Relay
  standard error, run `git status --short`, and stop.
- Standard output is empty: there is no Result. Relay what standard error says, run `git status --short`, and stop.

## 1. Where the upgrade stands

Run `UPGRADE status` (add `--app <dir>` only if the designer names the app; the ledger's app is used otherwise).
It writes nothing. Tell the designer in a line which Loupe this plugin installs, which one the ledger records and
which one the app has. `status` ends with its own `Result: <word>` line, the script's and not a CLI Result. By
that word. With no such line, relay what standard error says and stop, without running git:

- `not-installed`: Loupe isn't installed here, so there is nothing to upgrade. Offer the **install** skill. Stop.
- `up-to-date`: the ledger already records the release this plugin installs. Say so. If the designer expects a
  newer Loupe, the plugin has to move first, since the plugin decides the version: `claude plugin marketplace
  update loupe`, then `claude plugin update loupe@loupe`, then restart Claude Code and run this skill again. Offer
  the **doctor** skill. Stop.
- `plugin-behind`: the install (its ledger, its copy or its `package.json`) is on a newer Loupe than the one this
  plugin installs, and Loupe never moves back. Give the same plugin update and say to run this skill again after
  it. Stop.
- `app-pin-not-plain`: the app's `package.json` doesn't name `@danarocha/loupe` with a plain version (a `catalog:` or
  `workspace:` pin, a range, or missing), so there is nothing here to bump. Say the version has to be set to the one
  this plugin installs where the designer defines it, followed by an install, a commit and this skill again. Don't
  guess where. Stop.
- `upgrade`: go on to step 2.
- `resume`: an earlier run got part of the way, because the app already asks for, or has, the new version. Say so
  and go on to step 2.

## 2. Before anything

Run `git status --short`. Never pass `--allow-dirty` unless the designer asks for it by name, apart from the one case
in step 5. Which uncommitted files stop `init` is the check's to say (step 5), before anything is committed.

- `upgrade`: if `<app>/package.json`, `<lockfile>` or `pnpm-workspace.yaml` has changes, ask the designer to
  commit or stash first. Stop. (Otherwise the bump commit would carry their own edits.)
- `resume`: changes in those files are expected; step 6 commits them.

## 3. Explain what will change, and ask for the yes

Tell the designer that upgrading `<app>` from Loupe `<old>` to `<new>` will:

- set `@danarocha/loupe` in `<app>/package.json` to exactly `<new>`, without `^`;
- run the install, which updates `<lockfile>`. Loupe's own entries move; the install can also re-resolve an
  optional peer, such as `typescript`, in packages that don't depend on it themselves, which changes no code, and add
  an entry to `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`);
- run `loupe init` again with `<new>` installed. It runs the compatibility check again, which can ask once about an
  untested item or which design system; rewrites the files in `<layer>` that it wrote and nobody edited;
  reapplies an edit of its own that went missing; where Loupe 0.1.0 or earlier put `@repo/loupe` in
  `<app>/package.json`'s `devDependencies`, moves it to `dependencies`; regenerates the Adapters and prop metadata;
  and records `<new>` in the ledger last, only if nothing was left blocked. It never overwrites a file edited by hand;
- in a workspace, run the install once more, because `init` rewrites the Product layer's own `package.json`, which pins
  the Loupe version in `devDependencies`, and `init` never runs the package manager itself;
- change nothing in a production build.

Say what git will see: the bump (`<app>/package.json`, `<lockfile>`, `pnpm-workspace.yaml` when the install changes
it and, after a `resume` in a workspace, `<layer>/package.json` if `init` rewrote it before it stopped; nothing else) is
committed by you on the current branch, after you show the diff and the designer says yes again, because `init` won't
run while the bump is uncommitted. Everything after that stays uncommitted, for the designer to review and commit, as
after an install: what `init` wrote, and in a workspace the lockfile change from the second install.

Ask: "Shall I upgrade Loupe from `<old>` to `<new>`?" Continue only on a clear yes. For `resume`, say where the
last run stopped and ask "Shall I continue upgrading Loupe to `<new>`?"

## 4. Bump, and install

1. Get the install's command first, since no Result has named it yet. When `<old>` is 0.0.9 or older, it is the one
   those have, above. Otherwise run `LOUPE check --app <app>`, without `--pinned`: the copy that is installed answers,
   and it writes nothing. Take only `installCommand` from its Result, whatever its `outcome`, and ask none of its
   questions: step 5 does that with `<new>`. When it has none, relay the lines and stop: nothing has changed.
2. For `upgrade` only, run `UPGRADE bump`. It sets that one dependency to `<new>`, exact, keeps the file's formatting
   and writes nothing else. It refuses while `<app>/package.json`, the lockfile or `pnpm-workspace.yaml` has
   uncommitted changes. Relay a refusal and stop.
3. Run the install. If it fails (`<new>` may not be published yet), relay the error and stop. Nothing is committed.

"Put the files back" in the steps below means `git restore -- <app>/package.json <lockfile>`, on a clear yes, with
`pnpm-workspace.yaml` added when `git status` lists it (a new one, listed as `??`, is deleted instead). It discards
every uncommitted change in those files, so after a `resume` show their `git diff HEAD` first, and the whole of a new
file, which `git diff` leaves out: they may hold changes of the designer's own.

## 5. The compatibility check, and the open questions

`init` runs the compatibility check again with `<new>`, so ask what it will ask now, once. Run
`LOUPE --pinned check --app <app>`. It writes nothing. Never give `check` the `--accept-untested` flag: it records
the yes in the ledger and leaves it uncommitted, which makes the `init` after it refuse.

After every run of the check that ends `outcome: ok` or `outcome: needs-answer`, and before you ask any of its
questions, look at `details.uncommitted`, the files that would stop `init`. `<app>/package.json`, `<lockfile>` and
`pnpm-workspace.yaml` there are the bump's, which step 6 commits. For any other file listed:

- `upgrade`: ask the designer to commit or stash it, then run the install (what was stashed may be in `<lockfile>`)
  and the check again. If they would rather not, offer to put the files back, and stop.
- `resume`: if the others are only under `<layer>/` (what an earlier `init` wrote before it stopped), plus the
  one file the designer fixed or edited through this skill, name them and ask whether to continue with
  `--allow-dirty`. On a clear yes, pass it in step 7. Otherwise ask the designer to commit or stash them first. Stop.

Then by `outcome`:

- `outcome: needs-answer`: a question is open, in `questions[]`, and its `questions[].id` names it. Ask the designer,
  then, except for `question: untested`, run the check again with the question's `questions[].flag` and the chosen
  `questions[].options[].value`. Keep every answer for step 7.
  - `question: design-system`: show each `questions[].options[].label`.
  - `question: untested`: this is the **Untested question, and you ask it once, here**. The `questions[].options[]`
    are the items not yet accepted. Show what `details.items[]` says of each one (the `!` lines on standard error say
    the same): `details.items[].label` and `details.items[].detail`, its risk. Then ask "Loupe hasn't been proven on
    these yet. Continue anyway?" On no, stop and offer to put the files back, as above. On yes, keep the options'
    values, the items' keys, each with its `details.items[].seen`: you pass the keys to `init` in step 7. Go on below.
    A later run of `check` asks this again, since only `init` records the yes: don't ask the designer again about a
    key whose `details.items[].seen` is what they accepted, and ask about any other.
- `outcome: unsupported`: relay the ✗ lines word for word and stop. Nothing was written, and the bump isn't committed:
  offer to put the files back, then run the install again.
- `outcome: refused`: relay the lines and stop. With `reason: other-version` the app's copy isn't `<new>`: the
  install in step 4 didn't take.
- `outcome: ok`: nothing to ask. Go on.

## 6. The lockfile, and the commit

Skip this step when `<app>/package.json`, `<lockfile>` and `pnpm-workspace.yaml` have no uncommitted changes (a
`resume` after the commit was made). When only `pnpm-workspace.yaml` has any, go straight to 2: the lockfile has
nothing to report.

The commit has to install on its own, and `<lockfile>` records what every `package.json` in the workspace asks for. So
first run `git status --short --untracked-files=all -- '*package.json'`. `<app>/package.json` goes in the commit, and
so does `<layer>/package.json` when listed, which only a workspace has: after a `resume`, `init` can have rewritten it
before it stopped, and the install in step 4 put that in `<lockfile>`. Any other one listed is the designer's own. When
its change is to what it depends on or overrides, or to its name or version, or it adds, removes or renames a package
in the workspace, ask them to stash it, then run the install and start this step again. If they won't, stop: a commit
without it would fail a frozen install.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/lockfile.mjs" report --base HEAD`. By the word on its closing line, the
   script's own `Result: <word>`:
   - `loupe-only` or `loupe-and-peers`: as explained in step 3. For `loupe-and-peers`, say in one line which
     packages had their peer re-resolved. Go to 2.
   - `other-changes`: a dependency moved that Loupe didn't ask for, or, under `Now installed in production`, a
     production install now gets a package that was there for development only. List those lines, say it is a Loupe
     bug worth reporting, and ask whether to commit anyway or put the files back. After an `upgrade`, putting them
     back loses nothing: they were clean before the bump. On "put them back", do it and stop. On "commit anyway",
     go to 2.
   - `unchanged` or `peers-only`: Loupe's entries didn't move, so the install didn't take. Relay the install's output
     and stop.
2. Show `git diff HEAD -- <app>/package.json` and `git diff --stat HEAD -- <lockfile>`: `HEAD`, so that what is
   already staged shows too. When the install changed `pnpm-workspace.yaml`
   (`git status --short -- pnpm-workspace.yaml` lists it), show `git diff HEAD -- pnpm-workspace.yaml` too, or the
   whole file when it is new. The `package.json` diff should be the one `@danarocha/loupe` line, and
   `pnpm-workspace.yaml`'s only what the install added. When `<layer>/package.json` was listed, show
   `git diff HEAD -- <layer>/package.json` too: it should hold only what `init` wrote there. After a `resume`,
   if any of them holds anything else, say so and ask whether those changes belong in the commit; a file is committed
   whole, so on no, stop. From a 0.1.0 install, `package.json` can also show `@repo/loupe`
   moved to `dependencies`: that is `init`'s, from the run that stopped, and the lockfile has it too, so it goes in
   this commit. Then ask: "Commit these files on branch `<branch>` as
   `chore: upgrade Loupe to <new>`?" (the branch is `git branch --show-current`). On a clear yes, run
   `git commit -m "chore: upgrade Loupe to <new>" -- <app>/package.json <lockfile>`, with `pnpm-workspace.yaml`
   added at the end when that `git status` listed it (`git add pnpm-workspace.yaml` first when it is new), and
   `<layer>/package.json` added when it was listed above (`git add` it first when it is new). It commits those
   paths and nothing else. If it fails (a hook, a missing git identity), relay git's message and stop: the files stay
   as they are, and a hook is never skipped. On no, stop: the files stay as they are, `init` won't run until they are
   committed, and this skill resumes from here.

## 7. Run `loupe init`

Run `LOUPE --pinned init --app <app>`, adding the answers from step 5: `--design-system <dir>` if it was asked,
`--accept-untested <keys>` (comma-separated) if the designer said yes to untested items, and `--allow-dirty` only as
step 5 allows. Give it a 10-minute timeout; `generate` reads every component. Then by `outcome`:

- `outcome: ok`: go on to step 8 when `details.upgrade.finished` is true: Loupe moved from `details.upgrade.from` to
  `details.upgrade.to`. When `next` has a `step: loupe`, the upgrade has one run to go: run `next` in order and read
  that run's Result the same way. With neither, relay the lines and stop.
- `outcome: needs-answer`: a question the check didn't ask. Ask it as in step 5 and run `init` again with the flag.
- `outcome: unsupported`: relay the ✗ lines and stop.
- `outcome: manual-step`: a file had a shape `init` won't guess at. Go through `next` in order. For each
  `step: edit`, show the file, the snippet and what standard error says just above it about that file, which can ask
  for more than the snippet does, such as moving a mount out of another layout. Ask whether to apply it, and on yes
  make exactly the change they describe (these files are outside `<layer>`). Then run its `step: loupe`, which
  records the edits. The `next` of that Result has `init` once more, to finish the upgrade: the edited file and the
  ledger now have uncommitted changes, so it needs `--allow-dirty` after the same ask as in step 5.
- `outcome: needs-attention` (**drift**): `details.leftAsIs` lists the files `init` left alone: changed by hand since
  it wrote them, or not ones it wrote. Relay the ✗ lines and what they say to do, word for word. Say plainly that the
  upgrade can't finish while a file differs from what Loupe recorded: `init` never overwrites it, and `--adopt` only
  records manual steps that are pending.
  - What you offer for a file goes by its path in `details.leftAsIs`, from the repo root:
    - under `<layer>/`, a file of Loupe's own that `init` writes whole. Offer the designer two ways, and let
      them choose: restore it, or move it aside themselves, and `init` writes it again. You change nothing in
      `<layer>`.
    - any other, a file of the repo's own that `init` only edits: the app's root layout, Next config or
      `package.json`, or the Biome config. Offer the designer two ways, and let them choose: restore it, or keep the
      edit. Never offer to move it aside: `init` can't write it back, and the app would lose the file, its root layout
      with it.
  - To restore a file from before a hand edit: `git log --oneline -- <file>` finds the commits, and
    `git show <commit> -- <file>` shows one. A whole file from git takes every later change with it, so look at
    `git diff <commit>^ -- <file>` first. When that holds the hand edit alone, run
    `git restore --source=<commit>^ -- <file>`, only on a clear yes that names the file and the commit, since that
    discards the edit. When it holds more, don't restore the whole file: in `<app>/package.json` that takes the version
    bump back too. For a file of the repo's own, put back only the lines the hand edit changed, showing them, on a clear
    yes; for one under `<layer>/`, show what else would go and offer the move aside instead. Then run this skill
    again: it resumes at step 2.
  - If the designer would rather keep the edit, say that the install now sits between versions: the bump is committed,
    the ledger stays at `<old>`, and Loupe never moves back. The way out is to undo the upgrade: discard what `init`
    wrote since (list those files from `git status --short` first; `<app>/package.json` can be one), revert every
    `chore: upgrade Loupe to <new>` commit of this upgrade, newest first (a resumed run can have made more than one),
    and run the install. Do that only on a clear yes.
- `outcome: generate-failed`: `init` wrote its part and stopped at `generate`; nothing is lost. A file in
  `details.generate.refused` was changed by hand, or isn't one `generate` wrote. Each is under `<layer>/`,
  and `generate` writes again what it still needs, so offer the two ways above for a file there, except
  `<layer>/adapt-list.json`: offer to restore that one only, since a `generate` without flags reads the
  project's folders from it. Restore it whole, as above, even when that undoes more than the hand edit, after
  saying what else goes. For anything else, relay what `generate` reported and help fix it, outside
  `<layer>`. Then run `next` in order:
  its `step: loupe` is the retry, and when its `next[].args` include `--allow-dirty`, ask first, since what `init`
  wrote isn't committed.
- `outcome: refused`: nothing was written.
  - `reason: uncommitted-files`: if `details.uncommitted` includes `<app>/package.json` or `<lockfile>`, the
    bump isn't committed yet: go back to step 6. Otherwise list the files and ask the designer to commit or stash
    them (never `--allow-dirty` unless step 5 allows it or they ask for it by name), then run `next`'s `step: loupe`.
  - `reason: other-version`: relay the lines and run this skill again: `UPGRADE status` says what is left.
  - `reason: outside-git`, `reason: outside-repo`, `reason: unusable-ledger`, `reason: bad-flag`: relay the lines
    and stop.

## 8. Install again, `loupe doctor`, and wrap up

1. In a workspace, `init` rewrote `<layer>/package.json`, whose `devDependencies` pins `@danarocha/loupe` to `<new>`.
   Until an install picks that up, the Product layer keeps resolving `<old>` and a frozen install fails.
   Run the install. In a single app the folder holds no `package.json`, and step 4 installed `<new>` already: run the
   install only when the last `init`'s `next` has a `step: install`. If it fails, relay the error and stop.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/lockfile.mjs" report --base HEAD`. `loupe-only` or `loupe-and-peers`
   (the Product layer's entries moved) and `unchanged` (as in a single app) need nothing. For `other-changes` or
   `peers-only`, list the lines and say what they are; don't undo them. Under `Now installed in production` are
   packages a production install now gets and didn't before: say that first, before the designer commits.
3. Run `LOUPE doctor` (5-minute timeout). `outcome: ok` is healthy (`details.warnings[]` are allowed): say so in a
   line, with the version in `loupeVersion`. `outcome: needs-attention`: relay the lines on standard error word for
   word (they name the files) and stop. `outcome: refused`: relay the lines and stop.
4. Show `git status --short`. Say that Loupe is upgraded to `<new>`, that the bump is already committed, and that what
   `init` wrote (in `<layer>`, and any edit it reapplied or moved, such as `@repo/loupe` in
   `<app>/package.json`) and, when `git status` lists them, the lockfile and `pnpm-workspace.yaml` are theirs to
   review and commit. If they stashed a `package.json` change for this upgrade (step 5 or 6), remind them to restore
   it and run the install again.
5. Tell the designer to restart `next dev`, since a running dev server still has the old Loupe loaded.
6. Offer the browser check: "Want me to check in the browser that an Instance can still be selected?" On yes,
   follow step 7 of the install skill, `${CLAUDE_PLUGIN_ROOT}/skills/install/SKILL.md`, after the restart. On no,
   you're done.

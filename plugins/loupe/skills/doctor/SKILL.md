---
name: doctor
description: Check a Loupe install without changing anything - run loupe doctor (or doctor --build for a production build) and relay what is healthy, stale or drifted, with the fix for each.
---

# Loupe: doctor

`loupe doctor` writes nothing. This skill runs it and relays what it found. **You never edit Loupe's Product
layer yourself, by any tool** (a hook refuses Edit and Write there).

Run every command from the repo root: the folder with the workspace file (a `pnpm-workspace.yaml` that lists `packages`,
or a `package.json` with `workspaces`), else the top of the git repository. `LOUPE` below means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/loupe.mjs"`, which runs the app's own Loupe copy.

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
  It has an `outcome` and nothing else: `details` is null and `next` is empty. `outcome: ok` is healthy: relay the
  lines too, since a warning is only there. On `outcome: needs-attention`, relay the lines word for word: they name
  the fix, which is the designer's to choose. Either way, offer the **upgrade** skill: a copy this old is behind the
  plugin's Loupe.

## Check the install

1. If there is no `packages/loupe/loupe.ledger.json`, which a workspace has, and no `loupe/loupe.ledger.json`, which a
   single app has, Loupe isn't installed here: say so and offer the **install** skill. Stop.
2. Run `LOUPE doctor` (5-minute timeout). It checks the compatibility statement, the Loupe versions, the
   touch points, the Product layer's files, and what the Product layer must resolve. Then by `outcome`:
   - `outcome: ok`: healthy. Say so in a line, with each of `details.warnings[].text`.
   - `outcome: needs-attention`: for each of `details.problems[]`, say what its `details.problems[].text` means and
     give the fix the lines name for it.
   - `outcome: refused`: `reason: not-installed` means the ledger records no install: offer the **install** skill.
     With `reason: unusable-ledger`, `reason: outside-git`, `reason: outside-repo` or `reason: other-version`, relay
     the lines and stop.
3. Offer the fixes, and run one only when the designer says yes to it. After a fix, run `LOUPE doctor` again and offer
   only what it still reports:
   - a problem in `area: touch-points` or `area: product-layer`: offer the fix the lines name for it. When `next` has
     a `step: loupe`, run that, since it carries the flags; one whose `next[].args` include `--adopt` records an edit
     made by hand, so it runs only once that edit is made. Read its Result: on `outcome: needs-answer`, ask its
     question and run it again with the question's `questions[].flag`; on `outcome: ok`, run the install if its `next`
     names a `step: install`; on any other outcome, relay the lines and stop. With no `step: loupe`, the fix is the
     designer's to make, but for what the next bullet gives you. If they would rather keep a hand edit (drift), say
     that `loupe remove` will leave that file behind;
   - generated files out of date (a warning in `area: product-layer`), or a problem whose `details.problems[].text`
     says generated files are missing, or left by an interrupted `loupe generate`: run `LOUPE generate` on a yes. It
     rewrites only what needs it, and nothing while a file edited by hand is in its way. Don't run it while a problem
     says files were written by a newer Loupe: it would rewrite them in an older format. A missing `adapt-list.json`
     isn't one of these: its fix needs more than plain `generate`, and is the designer's. `generate` has no Result, so
     run `LOUPE doctor` again afterwards and read that one;
   - a problem in `area: versions`: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/upgrade.mjs" status`, which writes
     nothing. When its closing `Result: <word>` line says `upgrade` or `resume`, offer the **upgrade** skill: it picks
     up where the install stands. Otherwise give the fix the lines name. If doctor also lists a file changed by hand,
     restore it with git first. Loupe never moves an install to an older version;
   - a `step: install` in `next`: what Loupe needs doesn't resolve, or resolves an older Loupe. A
     `step: commit` after it is the designer's to do, and so is committing what the install changed: the repo's
     lockfile (`pnpm-lock.yaml`, `package-lock.json` or `npm-shrinkwrap.json`) and, where it has one,
     `pnpm-workspace.yaml`;
   - an item in `details.items[]` with `grade: untested` and `details.items[].acceptedBefore` false: show its
     `details.items[].label` and `details.items[].detail`, say that accepting it reruns `loupe init`, which also
     rewrites Loupe's own files and reapplies a missing edit where it needs to, and ask "Loupe hasn't been proven on
     this yet. Accept it?" On yes, run the `step: loupe` in `next` whose `next[].args` are an `init` without
     `--adopt`, with `--accept-untested <keys>` added, the items' `details.items[].key` comma-separated. On
     `outcome: ok`, run the install if its `next` names a `step: install`, then `LOUPE doctor` again. On any other
     outcome, relay the lines and stop.
4. Run `LOUPE doctor --build` only when the designer asks for a production check. Say first that it runs
   `next build` for the app under Node, which takes minutes, needs the app's environment variables, writes
   `.next`, and may rewrite `next-env.d.ts`. It then scans the build for any trace of Loupe and must find none,
   except in a single app the path of the empty mount, which it says is expected.
   Read its Result the same way; `details.build` says the build was scanned.

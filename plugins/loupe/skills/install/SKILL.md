---
name: install
description: Install Loupe into a Next.js app in this repo - check compatibility, explain the edits, get a yes, run loupe init and the install, then confirm in the browser that an Instance can be selected in the Loupe Toolbar.
---

# Loupe: install

Loupe is a dev-only toolbar for inspecting and overriding the props of real components on a running page. The `loupe`
CLI makes every write; this skill explains, asks, runs it and relays what it prints. **You never edit Loupe's Product
layer yourself, by any tool** (a hook refuses Edit and Write there), you never run a package at `@latest`, add or update
a dependency yourself or add an override, and you never commit.

Run every command from the repo root: the folder with the workspace file (a `pnpm-workspace.yaml` that lists `packages`,
or a `package.json` with `workspaces`), else the top of the git repository. `LOUPE` below means
`node "${CLAUDE_PLUGIN_ROOT}/scripts/loupe.mjs"`, which runs the exact Loupe release this plugin pins: the app's own
copy once it is installed, and before that the exact version, fetched outside the repo.

`<layer>` below is the Product layer's folder, which `loupe init` makes: `packages/loupe` in a workspace, and `loupe` in
a single app, a repo with no workspace file, whose `<app>` is `.`, the repo root.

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
- `outcome: failed`: the command stopped on an error it didn't expect, and it doesn't say what was written. Relay
  standard error, run `git status --short`, and stop.
- Standard output is empty: there is no Result. Relay what standard error says, run `git status --short`, and stop.

## 1. Before anything

If `packages/loupe/loupe.ledger.json` or `loupe/loupe.ledger.json` exists and has a `"loupe"` field, Loupe is already
installed: say so and run the **doctor** skill instead. Stop. (A ledger holding only `untestedAccepted` is a yes recorded
by an earlier attempt that didn't finish; carry on.)

Never pass `--allow-dirty` unless the designer asks for it by name, or a step below offers it. Which uncommitted
files stop the install is the check's to say (step 2).

## 2. The compatibility check, and the open questions

Run `LOUPE --pinned check`. It writes nothing. Never give `check` the `--accept-untested` flag: it records the yes in
the ledger and leaves it uncommitted, which makes the `init` after it refuse.

After every run of the check that ends `outcome: ok` or `outcome: needs-answer`, and before you ask any of its
questions, look at `details.uncommitted`, the files that would stop `init`. If it lists any, show them and ask the designer to commit or stash first, then run the check again.
Stop until they have. The one exception: when every file listed is under `<layer>/`, left by an earlier attempt
that didn't finish, say so and ask whether to continue with `--allow-dirty`. When `details.uncommitted` is null, git
couldn't be asked; `init` says why if it stops.

Then by `outcome`:

- `outcome: needs-answer`: a question is open, in `questions[]`, and its `questions[].id` names it. Ask the designer,
  then, except for `question: untested`, run the check again with the question's `questions[].flag` and the chosen
  `questions[].options[].value`. Keep each such answer: every later `check` and `init` takes it again.
  - `question: app`: show each `questions[].options[].label`. The one with `questions[].options[].likeliest` uses the
    design system most: say so.
  - `question: design-system`: show each `questions[].options[].label`.
  - `question: untested`: this is the **Untested question, and you ask it once, here**. The `questions[].options[]`
    are the items not yet accepted. Show what `details.items[]` says of each one (the `!` lines on standard error say
    the same): `details.items[].label` and `details.items[].detail`, its risk. Then ask "Loupe hasn't been proven on
    these yet. Continue anyway?" On no, stop. On yes, keep the options' values, the items' keys, each with its
    `details.items[].seen`: you pass the keys to `init` in step 4. Go on below. A later run of `check` asks this
    again, since only `init` records the yes: don't ask the designer again about a key whose `details.items[].seen` is
    what they accepted, and ask about any other.
- `outcome: unsupported`: Loupe can't be installed here. Relay the ✗ lines on standard error word for word (each
  says what was found, what Loupe needs and the fix) and stop. Nothing was written.
- `outcome: refused`: relay the lines and stop. With `reason: other-version` the app already has another Loupe
  version: offer the **doctor** skill.
- `outcome: ok`: nothing to ask. Go on.

## 3. Explain what will change, and ask for the yes

Tell the designer, for the app (`<app>` below: `details.app`, whether the designer chose it or the check didn't ask),
that installing will do this, leaving out what is said of the other kind of repo:

- in a workspace, create `packages/loupe` (`@repo/loupe`), a committed workspace package that `loupe init` and
  `loupe generate` write: Adapters, prop metadata, the mount and a ledger (`loupe.ledger.json`) recording what was
  written. Its files are generated and must not be edited by hand.
- in a single app, instead create `loupe/` in the app, a committed folder that `loupe init` and `loupe generate` write:
  Adapters, prop metadata, the file the Next config imports and a ledger (`loupe.ledger.json`) recording what was
  written. Its files are generated and must not be edited by hand.
- make these edits, each recorded in the ledger:
  - `<app>/package.json`, in a workspace: one dependency, `@repo/loupe` from the workspace (the generated package above,
    files in your repo), and one devDependency, `@danarocha/loupe` at exactly the pinned version. A production-only
    install gets neither Loupe nor anything Loupe depends on. A build still needs a full install.
  - `package.json`, in a single app: one devDependency, `@danarocha/loupe` at exactly the pinned version. A
    production-only install gets nothing of Loupe. A build still needs a full install.
  - `<app>/next.config.ts`, or `.mts`, `.js` or `.mjs`: wrap the default export, or `module.exports` in a CommonJS
    config, in `withLoupe(...)`, which adds the dev loader only to `next dev`;
  - `<app>/app/layout.tsx`, or `<app>/src/app/layout.tsx` in a `src/` app: a
    `{process.env.NODE_ENV === "development" && <LoupeMount />}` block, last in `<body>`;
  - the root Biome config, where the repo has one: exclude `<layer>`.
- run the install, which adds Loupe's entries to the repo's lockfile (`pnpm-lock.yaml`, `package-lock.json` or
  `npm-shrinkwrap.json`). Loupe depends on TypeScript 6, so the install can also re-resolve an optional `typescript`
  peer to 6.x in packages that don't depend on TypeScript themselves. It can re-resolve other peers too (on orbix-ai,
  Storybook's `ajv`). That changes no code; the remove skill can put them back. Where the repo has a
  `pnpm-workspace.yaml`, it can also add an entry to it (`minimumReleaseAgeExclude`).
- change nothing in a production build: the Toolbar loads only in development.

Nothing is committed. Ask: "Shall I make these changes?" Continue only on a clear yes.

## 4. Run `loupe init`

Run `LOUPE --pinned init --app <app>`, adding the answers from step 2: `--design-system <dir>` if it was asked,
`--accept-untested <keys>` (comma-separated) if the designer said yes to untested items, and `--allow-dirty` only as
step 2 allows. Give it a 10-minute timeout; `generate` reads every component. Then by `outcome`:

- `outcome: ok`: `init` is done. Run a `step: loupe` in `next` first and read its Result the same way. Then go on to
  step 5, and run the install whatever `next` names: after a hand edit `next` can be empty.
- `outcome: needs-answer`: a question the check didn't ask. Ask it as in step 2 and run `init` again with the flag.
- `outcome: unsupported`: relay the ✗ lines and stop.
- `outcome: refused`: nothing was written. With `reason: uncommitted-files`, list `details.uncommitted` and ask the
  designer to commit or stash them, then run `next`'s `step: loupe`, which carries the answers. With any other
  reason (`reason: other-version`, `reason: outside-git`, `reason: outside-repo`, `reason: unusable-ledger`,
  `reason: bad-flag`), relay the lines and stop.
- `outcome: manual-step`: a file had a shape `init` won't guess at. Go through `next` in order. For each
  `step: edit`, show the file, the snippet and what standard error says just above it about that file, which can ask
  for more than the snippet does, such as moving a mount out of another layout. Ask whether to apply it, and on yes
  make exactly the change they describe (these files are outside `<layer>`). Then run its `step: loupe`, which
  records the edits, and read that Result the same way.
- `outcome: needs-attention`: `init` left the files in `details.leftAsIs` as they are: each was changed by hand since
  it wrote them, or isn't one it wrote, and its ✗ line says which. Relay the ✗ lines and what they say to do, and
  stop.
- `outcome: generate-failed`: the one stop that leaves work to finish. `init` wrote `details.written` (or had
  nothing else to write), nothing is lost, and Loupe isn't installed yet, whatever the ledger says. Relay what
  `generate` reported and that list. Then:
  - a file in `details.generate.refused` inside `<layer>` (an `adapt-list.json` edited by hand, or one
    `generate` didn't write) is the designer's to restore with git or move aside, and you edit nothing there. Say
    which file, and wait until they say it is done.
  - anything else: help fix it, outside `<layer>`.

  Then run `git status --short`: what is uncommitted should be the files listed and nothing of the designer's. Run
  `next` in order: its `step: loupe` is the retry, with the flags it needs, and a `step: install` after it is step 5.
  When the retry's `next[].args` include `--allow-dirty`, ask first: "Run `loupe init --allow-dirty` again? It needs
  the flag, since what it wrote isn't committed." Run it only on a yes. Either way it picks up where it stopped.

## 5. The install, and what it did to the lockfile

1. Run the install. If it fails, relay the error and stop; the edits stay and the remove skill undoes them. When it
   passes and `git status --short -- pnpm-workspace.yaml` lists that file, say that it is one of the files to commit:
   the install can add to it.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/lockfile.mjs" report --base HEAD`. By the word on its closing line, the
   script's own `Result: <word>`. When the designer said yes to an item that asks to check the lockfile (step 2), this
   is that check: tell them what it found.
   - `loupe-only` or `loupe-and-peers`: as explained. Say in one line which packages had their peer re-resolved.
   - `other-changes`: a dependency moved that Loupe didn't ask for, such as a `"latest"` specifier (orbix-ai's
     `radix-ui`) re-resolving. A plain install isn't expected to do that, since it keeps the versions the
     lockfile already has. The same word comes with a `Now installed in production` part: a production install now
     gets a package that was there for development only. List those lines, say it is a Loupe bug worth reporting,
     and ask the designer whether to keep the install or undo it with the remove skill. Don't fix them yourself.
   - `unchanged` or `peers-only`: Loupe's entries are missing, so the install didn't take. Relay the install's output
     and stop.

## 6. `loupe doctor`

Run `LOUPE doctor`. By `outcome`:

- `outcome: ok`: healthy (`details.warnings[]` are allowed): say so in a line.
- `outcome: needs-attention`: relay the lines on standard error word for word (they name the files) and stop.
- `outcome: refused`: relay the lines and stop.

## 7. Check in the browser that an Instance can be selected

1. Start the app's dev server the way this project does (its launch config, or its `dev` script for that app),
   and open the app in the browser tool you have (the Browser pane, or Claude in Chrome). If a page needs a
   sign-in, ask the designer to sign in; never type credentials.
2. Open a page that renders design-system components. On a first visit the Toolbar is collapsed, as a "Show Loupe" pill:
   click it and wait for the panel. The script below finds nothing until the panel is open.
3. Select an Instance: click a row in the panel's list, or turn on the panel's "Select one" tool and then click a
   component on the page. With no tool on, a click on the page only goes to the app. To do it by script:

   ```js
   const ui = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
   ui?.querySelector("button[data-instance]")?.click();
   ui?.querySelector('[data-testid="instance-id"]')?.textContent;
   ```

   The inspector then shows the component's name, and the script returns the file and line it is written at. Report
   the component you selected.
4. If neither the pill nor the panel appears: read the console, check that `window.__loupe` exists, restart the dev server
   (Turbopack caches), and run `LOUPE doctor`. Report what you found; don't edit `<layer>`.

If no browser tool is available, give the designer the URL, tell them to open the "Show Loupe" pill, turn on
"Select one" and click any component, and say plainly that you couldn't check this step.

## 8. Wrap up

Show `git status --short`. Say that Loupe is installed and dev-only, that the changes are theirs to review and commit
(the lockfile among them, and `pnpm-workspace.yaml` when `git status` lists it), and that the remove skill undoes all
of it, but for what the install added to `pnpm-workspace.yaml`.

`git status` can also list `<app>/AGENTS.md` or `<app>/CLAUDE.md`. In step 7, `next dev` (not Loupe) adds an
agent-rules block to one of them, or creates both: `AGENTS.md` holding the block, and `CLAUDE.md` holding only
`@AGENTS.md`. See what is new in each (`git diff` for a tracked file, the whole file for an untracked one). When it
is only that, say it is Next's: the remove skill leaves it, and committing it is their call.

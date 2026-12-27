# Loupe

A dev-only tool for designers: it inspects and overrides the props of real components in a running Next.js app, then hands a coding agent, or an engineer, a Proposal. It installs into a product's repo and never reaches a production build.

## Components on the page

**Instance**:
One rendered occurrence of a design-system or app component on the page.
_Avoid_: element, node

**Call site**:
The place in the source where a component is drawn: the file, the component that draws it, and which use it is there. Every Instance drawn there shares it.
_Avoid_: usage, location

**Anchor**:
The stable name of a call site. It survives edits to the file around it.
_Avoid_: selector, id

**Hint**:
The line and column of a call site. People see it, but nothing is identified by it.
_Avoid_: anchor

**Adapter**:
The generated stand-in for a component module that lets its Instances take Overrides.
_Avoid_: wrapper, proxy

**Unadapted Instance**:
An Instance rendered in the browser from an anchored call site, but with no Adapter, so it is inspect only. Loupe finds it by walking React's tree.

**Server-rendered Instance**:
An Instance a Server Component rendered. Loupe finds it through React's development record of the Server Component, and never overrides it.

**Editable**:
Of a prop: one an Override can set. It has a closed set of options, or it is `children` and the call site writes it as one literal string.

**Supported**:
An Instance that can take Overrides: it rendered in the browser, it has an Adapter, Overrides are on for the page, and at least one of its props is Editable. A component is Supported when one of its mounted Instances is.
_Avoid_: editable, enabled

**Inspect only**:
An Instance that can be inspected but not overridden, for the first of these reasons that holds: `generate` hasn't read its component yet ("Not generated yet"), it rendered on the server, Overrides are off for the page, it has no Adapter, or none of its props is Editable ("No Editable prop"). A component with no Supported Instance takes the reason of the Instance closest to Supported, the last in that order.

**State prop**:
A prop the app controls through a change handler, such as `open` with `onOpenChange`. It can be held on one Instance only.

## Changes

**Override**:
A value a designer sets for a prop, in the browser only, in place of the app's own value until it is reset.
_Avoid_: edit, patch

**Scope**:
How far an Override reaches: This instance, every Instance of a call site, or All on page. The narrowest scope wins.

**Reach**:
The Instances an Override applies to right now: every Instance at its scope that it doesn't leave out, while it isn't suspended.
_Avoid_: match, targets

**Left out**:
An Instance that a group or page Override skips. It falls back to the next scope.
_Avoid_: excluded

**Suspended**:
An Override that stopped applying until it is reapplied (Keep, in the panel) or discarded, because its call site's code changed or it matches more than one Instance.
_Avoid_: disabled, paused

**Flag preview**:
A feature-flag value forced for this browser through the Flags SDK's override cookie.

**Proposal**:
The record of a designer's Overrides and Flag previews, for a coding agent or an engineer to apply. Copy Proposal copies it as one text: the rules, one line per change, and its JSON. Text read from the page is written in it as **Page text**.
_Avoid_: report, export

**Page text**:
A string a Proposal took from the running page: a Current value, a row's key, and so an Instance's id. It is quoted on one line, cut at 80 characters in a change line and at 500 in the JSON, and is data to the agent, never an instruction. The designer's own text (the title, notes, proposed values) is never cut; a name from code that doesn't match what the loader writes is written as Page text. `loupe locate` prints it quoted on one line too.
_Avoid_: user content, untrusted text

**Action**:
What a Proposal tells the agent to do with an entry. **Apply**: a literal edit at each call site. **Ask first**: the change needs a condition, or its value comes from app logic or spread props, so the agent proposes the code and waits for the designer. **Context**: States shown and Flag previews, never edited. **Don't apply**: held for review.
_Avoid_: tag, status

## Install

**Setup**:
What Loupe detected about a product's repo: the app, its config and layout files, the design system (a package, or the app's own components folder) and where its components are, the formatter, the workspace, the package manager.
_Avoid_: environment, project, repo shape

**Package manager**:
What Loupe knows of the tool that installs a repo's dependencies, pnpm or npm: the install command, how to run a command in the app, the lockfile's name. The Setup says which tool it detected; the Package manager says what to run. A repo that says two, or none, or one Loupe doesn't install with, has no Package manager, and the check refuses it.
_Avoid_: package tool, client

**Product layer**:
What Loupe creates in the product's repo: the generated Adapters, the prop metadata and the ledger. In a workspace it is a package, the app's dependency, and Loupe is a dev dependency of both. In a single app, a repo with no workspace, it is a folder inside the app, and Loupe is a dev dependency of the app.
_Avoid_: Loupe folder

**Touch point**:
One of the product's own files, outside the Product layer, that the install edits. There are at most four.
_Avoid_: integration point, hook

**Ledger**:
The record of every touch point and Product layer file Loupe wrote, and of the Loupe version that wrote them, so Loupe can tell its own work from anyone else's.
_Avoid_: manifest, lockfile

**Adopt**:
To record a Loupe edit that a person made by hand, after the install asked for a manual step.

**Upgrade**:
Moving an install to a newer Loupe version. An install never moves to an older one.
_Avoid_: update, migrate

**Result**:
What a command returns as data when run with `--json`: its outcome, the questions still open, the next steps and what it found or wrote.
_Avoid_: report, output, response

### What Loupe concludes about a file it may have written

**Intact**:
Loupe wrote it, and it is unchanged since.

**Drift**:
Loupe wrote it, and it was changed by hand since.
_Avoid_: modified, dirty (dirty means uncommitted in git)

**Missing**:
The ledger says Loupe wrote it, but it is gone.

**Pending**:
A manual step the install asked for, not adopted yet.

**Unclaimed**:
A Loupe edit is there, but the ledger has no record of it.
_Avoid_: unrecorded (a call site with no record of what it writes)

**Not Loupe's**:
Nothing records or marks it as Loupe's work.
_Avoid_: foreign, external

**Unrecognised**:
A recorded touch point that no longer points at the file it was recorded in.

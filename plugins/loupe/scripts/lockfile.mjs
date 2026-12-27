#!/usr/bin/env node
// What installing or removing Loupe did to the repo's lockfile, pnpm's or npm's, beyond Loupe's own entries (the
// plugin README says why), which packages a production install gets now and didn't before, and putting back what a
// removal leaves in it.
//
//   node lockfile.mjs report  [--base <ref>|auto]   writes nothing
//   node lockfile.mjs restore [--base <ref>|auto]   writes <ref>'s lockfile only when every difference is a peer
//                                                   re-resolution, or takes out only the entry npm leaves for the
//                                                   removed Product layer. Keeps either only if a frozen install,
//                                                   the package manager's own, accepts it
//
// `auto`: the commit before the one that added the ledger, if HEAD has one; else HEAD.

import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { git } from "./git.mjs";
import { findRoot, lockfileName, oneInstall, parseJson, recordsInstall } from "./ledger.mjs";
import { APP_FOLDER_LEDGER, LEDGER, LOUPE_PACKAGE, PRODUCT_LAYER, PRODUCT_LAYER_PACKAGE } from "./pin.mjs";

// A single app has only the first: its Product layer is a folder, which no lockfile names.
const OWN = new Set([LOUPE_PACKAGE, PRODUCT_LAYER_PACKAGE]);
const LAYER_IMPORTER = PRODUCT_LAYER;

/** `importer \t field \t name` → { specifier, version }, from a v9 lockfile's importers section. */
export function importers(text) {
  const out = new Map();
  let inImporters = false;
  let importer;
  let field;
  let name;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      inImporters = line.startsWith("importers:");
      continue;
    }
    if (!inImporters || line.trim() === "") continue;
    const indent = line.length - line.trimStart().length;
    const body = line.trim();
    const key = unquote(body.replace(/:.*$/, ""));
    if (indent === 2) {
      importer = key;
      field = undefined;
    } else if (indent === 4) {
      field = key;
    } else if (indent === 6 && field) {
      name = key;
      out.set(`${importer}\t${field}\t${name}`, {});
    } else if (indent === 8 && field && name) {
      const entry = out.get(`${importer}\t${field}\t${name}`);
      const value = unquote(body.slice(body.indexOf(":") + 1).trim());
      if (body.startsWith("specifier:")) entry.specifier = value;
      else if (body.startsWith("version:")) entry.version = value;
    }
  }
  return out;
}

function unquote(text) {
  return text.replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
}

/** A v9 lockfile's snapshots: each installed package's key → the `[name, version]` of what it depends on. */
function snapshots(text) {
  const out = new Map();
  let inSnapshots = false;
  let dependencies;
  let inDependencies = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      inSnapshots = line.startsWith("snapshots:");
      continue;
    }
    if (!inSnapshots || line.trim() === "") continue;
    const indent = line.length - line.trimStart().length;
    const body = line.trim();
    if (indent === 2) {
      dependencies = [];
      out.set(unquote(body.replace(/:( \{\})?$/, "")), dependencies);
    } else if (indent === 4) {
      inDependencies = body === "dependencies:" || body === "optionalDependencies:";
    } else if (indent === 6 && inDependencies) {
      const at = body.indexOf(": ");
      dependencies.push([unquote(body.slice(0, at)), unquote(body.slice(at + 2))]);
    }
  }
  return out;
}

/** What `pnpm install --prod` installs: every workspace package's own, its optional ones too. */
const PRODUCTION_FIELDS = new Set(["dependencies", "optionalDependencies"]);

/** One more version of `name` in `installs`: `all` the lockfile holds, `production` those a production install gets. */
function add(installs, name, version, production) {
  const found = installs.get(name) ?? { all: new Set(), production: new Set() };
  installs.set(name, found);
  found.all.add(version);
  if (production) found.production.add(version);
}

/**
 * Each package name a pnpm lockfile installs, with its versions and those a production install gets. pnpm 9's format
 * marks no entry, so this follows what each production dependency depends on.
 */
export function pnpmInstalls(text) {
  const packages = snapshots(text);
  const nameOf = (key) => key.slice(0, key.indexOf("@", 1));
  // An alias's version is the other package's key. A link: is a workspace package, whose own are roots already.
  const keyOf = (name, version) => (packages.has(`${name}@${version}`) ? `${name}@${version}` : version);
  const versionOf = (key) => bare(key.slice(nameOf(key).length + 1));
  const queue = [...importers(text)]
    .map(([key, entry]) => [...key.split("\t"), entry.version])
    .filter(([, field]) => PRODUCTION_FIELDS.has(field))
    .map(([, , name, version]) => keyOf(name, version));
  const seen = new Set();
  while (queue.length > 0) {
    const key = queue.pop();
    if (seen.has(key) || !packages.has(key)) continue;
    seen.add(key);
    queue.push(...packages.get(key).map(([to, version]) => keyOf(to, version)));
  }
  const out = new Map();
  for (const key of packages.keys()) add(out, nameOf(key), versionOf(key), seen.has(key));
  return out;
}

/** Where a package.json names what npm installs for it. An optional peer isn't: npm records none it didn't need. */
const NPM_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

/** An npm lockfile's `packages`: every folder npm knows, by its path from the root (`""`), and what is in it. */
function npmPackages(text) {
  let json;
  try {
    json = parseJson(text);
  } catch {
    throw new Error("npm's lockfile isn't JSON, so there is nothing to compare. Nothing was written.");
  }
  if (json?.packages === null || typeof json?.packages !== "object") {
    throw new Error(
      'npm\'s lockfile has no "packages", so it is from an npm older than 7, which has no workspaces. Nothing was written.',
    );
  }
  return new Map(Object.entries(json.packages));
}

/** The entry `name` resolves to from the folder `from`: the nearest `node_modules` above it that holds one. */
function resolveNpm(packages, from, name) {
  for (let dir = from || "."; ; dir = path.posix.dirname(dir)) {
    const at = path.posix.join(dir, "node_modules", name);
    if (packages.has(at)) return { at, entry: packages.get(at) };
    if (path.posix.dirname(dir) === dir) return undefined;
  }
}

/** What an entry holds: its version, or for a link or a git or file package where it comes from. */
function npmVersion(entry) {
  if (entry.link) return `link:${entry.resolved}`;
  return /^(git|file)\b/.test(entry.resolved ?? "") ? entry.resolved : entry.version;
}

/**
 * The same map as `importers`, from npm's lockfile. npm has no importers section: a workspace package is an entry
 * outside any `node_modules`, holding what its package.json names, and each name resolves by folder. A version carries
 * the peers it resolves in parentheses, as pnpm writes them, so that a peer that moved reads the same in both.
 * An entry npm marks `extraneous` is in no workspace, so it is left out (`npmLeftovers`).
 */
export function npmImporters(text) {
  const packages = npmPackages(text);
  const out = new Map();
  for (const [folder, pkg] of packages) {
    if (pkg.extraneous || folder.split("/").includes("node_modules")) continue;
    for (const field of NPM_FIELDS) {
      for (const [name, specifier] of Object.entries(pkg[field] ?? {})) {
        if (field === "peerDependencies" && pkg.peerDependenciesMeta?.[name]?.optional) continue;
        const found = resolveNpm(packages, folder, name);
        const version = found && `${npmVersion(found.entry)}${npmPeers(packages, found)}`;
        out.set(`${folder || "."}\t${field}\t${name}`, { specifier, version });
      }
    }
  }
  return out;
}

/** "(react@19.3.1)(typescript@6.0.2)": the peers a package resolves, those it finds none for left out. */
function npmPeers(packages, { at, entry }) {
  return Object.keys(entry.peerDependencies ?? {})
    .sort()
    .map((name) => [name, resolveNpm(packages, at, name)])
    .map(([name, peer]) => (peer ? `(${name}@${npmVersion(peer.entry)})` : ""))
    .join("");
}

/**
 * The same as `pnpmInstalls`, from npm's lockfile, which marks an entry `dev` when only development uses it. One that
 * is also an optional dependency of a production package is `devOptional`, and `npm ci --omit=dev` installs it.
 */
export function npmInstalls(text) {
  const out = new Map();
  for (const [at, entry] of npmPackages(text)) {
    const from = at.lastIndexOf("node_modules/");
    if (from === -1 || entry.link || entry.extraneous) continue;
    add(out, at.slice(from + "node_modules/".length), entry.version, !entry.dev);
  }
  return out;
}

/**
 * What a production install gets now that only development used before: a package no production install had any
 * version of, or a version the lockfile held for development beside one in production.
 */
function newInProduction(before, after) {
  return [...after]
    .map(([name, { production }]) => {
      const was = before.get(name);
      const moved = [...production].filter((v) => was && (was.production.size === 0 || (was.all.has(v) && !was.production.has(v))));
      return { name, versions: moved.sort() };
    })
    .filter((found) => found.versions.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The entries npm's lockfile still has for the Product layer after `loupe remove` took its folder away: the folder's
 * own and any package under it. npm keeps them, marked `extraneous`, through every later install and prune, and
 * installs nothing from them.
 */
export function npmLeftovers(text) {
  return [...npmPackages(text)]
    .filter(([at, entry]) => entry.extraneous && (at === LAYER_IMPORTER || at.startsWith(`${LAYER_IMPORTER}/`)))
    .map(([at]) => at);
}

/**
 * `text` without the entries `at`, and the same byte for byte besides, its indent and line ends as npm keeps them.
 * Undefined when it isn't laid out as npm writes it.
 */
export function withoutEntries(text, at) {
  const json = parseJson(text);
  const indent = text.match(/^\{\r?\n([ \t]+)/)?.[1];
  const end = text.match(/\s*$/)[0];
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const write = () => `${JSON.stringify(json, null, indent).replaceAll("\n", eol)}${end}`;
  if (write() !== text) return undefined;
  for (const entry of at) delete json.packages[entry];
  return write();
}

/**
 * How each package manager's lockfile is read, and the frozen install that says whether it fits the package.json
 * files. `check` says the same and installs nothing: a real `npm ci` starts by emptying node_modules, and even a dry
 * run would run the root's own install scripts.
 */
export const PNPM = {
  read: importers,
  installs: pnpmInstalls,
  leftovers: () => [],
  install: ["pnpm", "install", "--frozen-lockfile"],
};
export const NPM = {
  read: npmImporters,
  installs: npmInstalls,
  leftovers: npmLeftovers,
  install: ["npm", "ci"],
  check: ["npm", "ci", "--dry-run", "--ignore-scripts"],
};
const formatOf = (lockfile) => (lockfile === "pnpm-lock.yaml" ? PNPM : NPM);

/** The resolved version without its peer suffix: "0.13.11(typescript@6.0.3)" → "0.13.11". */
function bare(version = "") {
  const at = version.indexOf("(");
  return at === -1 ? version : version.slice(0, at);
}

/**
 * Pure: sorts every importer difference into own, peers, moved, manifest, and lists what a production install now
 * gets that it didn't. `format` is the lockfile's, PNPM or NPM.
 */
export function classify(beforeText, afterText, format = PNPM) {
  const before = format.read(beforeText);
  const after = format.read(afterText);
  const production = newInProduction(format.installs(beforeText), format.installs(afterText));
  const result = { own: [], peers: [], moved: [], manifest: [], production };
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const [importer, field, name] = key.split("\t");
    const was = before.get(key);
    const now = after.get(key);
    if (was && now && was.specifier === now.specifier && was.version === now.version) continue;
    const row = { importer, field, name, was, now };
    if (OWN.has(name) || importer === LAYER_IMPORTER) result.own.push(row);
    else if (!was || !now || was.specifier !== now.specifier) result.manifest.push(row);
    else if (bare(was.version) === bare(now.version)) result.peers.push(row);
    else result.moved.push(row);
  }
  return result;
}

/**
 * The result word the skills branch on: other-changes, loupe-and-peers, loupe-only, peers-only or unchanged. A package
 * new to production is another change, except where peers are all that differ: then putting the lockfile back takes it
 * out again, so the word stays the one that offers that.
 */
export function verdict(c) {
  if (c.moved.length + c.manifest.length > 0) return "other-changes";
  if (c.own.length === 0 && c.peers.length > 0) return "peers-only";
  if (c.production.length > 0) return "other-changes";
  if (c.own.length > 0) return c.peers.length > 0 ? "loupe-and-peers" : "loupe-only";
  return "unchanged";
}

/** A line without control characters, which a name or a version in a lockfile could use to print a line of its own. */
const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "\ufffd");

/** "name@1.0.0(a@1)(b@2(c@3))" or "1.0.0(a@1)(…)": the "(…)" groups after the version, each without its parentheses. */
function peerGroups(version) {
  const groups = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < version.length; i += 1) {
    if (version[i] === "(") {
      if (depth === 0) from = i + 1;
      depth += 1;
    } else if (version[i] === ")" && depth > 0) {
      depth -= 1;
      if (depth === 0) groups.push(version.slice(from, i));
    }
  }
  return groups;
}

/** `name` → what follows "name@" in its group, or "patch_hash=" in the one pnpm writes for a patched package. */
const peersOf = (version) =>
  new Map(
    peerGroups(version).map((group) => {
      const at = group.startsWith("patch_hash=") ? group.indexOf("=") : group.indexOf("@", 1);
      return at === -1 ? [group, ""] : [group.slice(0, at), group.slice(at + 1)];
    }),
  );

/** The peers that differ between two versions, as "name 1.0.0 → 2.0.0", looked for inside a peer of the same version. */
function peerChanges(was, now) {
  const before = peersOf(was);
  const after = peersOf(now);
  return [...new Set([...before.keys(), ...after.keys()])].flatMap((name) => {
    const [a, b] = [before.get(name), after.get(name)];
    if (a === b) return [];
    if (a !== undefined && b !== undefined && bare(a) === bare(b)) return peerChanges(a, b);
    const shown = (version) => (version === undefined ? "none" : bare(version) || "present");
    return [`${name} ${shown(a)} → ${shown(b)}`];
  });
}

/**
 * How the resolved version changed, without pnpm's long peer suffixes: the versions, and only the peers that differ.
 * Undefined when neither did.
 */
function versionChange(was, now) {
  if (!was || !now) return was === now ? undefined : `${was ? bare(was) : "absent"} → ${now ? bare(now) : "absent"}`;
  const peers = [...new Set(peerChanges(was, now))].join(", ");
  if (bare(was) === bare(now)) return peers ? `${bare(was)}, with ${peers}` : undefined;
  return `${bare(was)} → ${bare(now)}${peers ? `, with ${peers}` : ""}`;
}

const specifierChange = (was, now) => (was === now ? undefined : `${was ?? "absent"} → ${now ?? "absent"}`);

/**
 * The rows, a package's move from one field of a package.json to another joined into one: without it the two lines
 * read as if the package was taken out. `from` is the field it left.
 */
function joinMoves(rows) {
  const keyOf = (r) => `${r.importer}\t${r.name}`;
  /** The one row each package has with `side` missing; a package with more has no one move to name. */
  const without = (side) => {
    const found = new Map();
    for (const r of rows.filter((row) => !row[side])) found.set(keyOf(r), found.has(keyOf(r)) ? null : r);
    return found;
  };
  const removed = without("now");
  const added = without("was");
  return rows.flatMap((r) => {
    const from = removed.get(keyOf(r));
    const to = added.get(keyOf(r));
    // A third row of the package, changed in place, is a line of its own.
    if (!from || !to || (r !== from && r !== to)) return [r];
    return r === from ? [{ ...to, was: from.was, from: from.field }] : [];
  });
}

/** What a line says of a row whose package.json didn't change what it asks for, or whose move is Loupe's. */
function resolvedLine(r) {
  const version = versionChange(r.was?.version, r.now?.version);
  if (r.from) return [`${r.from} → ${r.field}`, version].filter(Boolean).join(", ");
  // Versions can differ with nothing of it to pick out, as when the same peers nest otherwise: then both, as written.
  return version ?? specifierChange(r.was?.specifier, r.now?.specifier) ?? `${r.was?.version} → ${r.now?.version}`;
}

/** What a line says of a change in a package.json. */
function manifestLine(r) {
  if (!r.from) return specifierChange(r.was?.specifier, r.now?.specifier);
  const rest = [specifierChange(r.was.specifier, r.now.specifier), versionChange(r.was.version, r.now.version)];
  return [`${r.from} → ${r.field}`, ...rest].filter(Boolean).join(", ");
}

export function render(c, baseLabel, { lockfile = "pnpm-lock.yaml", leftovers = [] } = {}) {
  const lines = [`${lockfile} against ${baseLabel}:`];
  const list = (title, items) => {
    if (items.length === 0) return;
    lines.push(`  ${title} (${items.length})`, ...items.slice(0, 30).map((item) => `    ${item}`));
    if (items.length > 30) lines.push(`    … and ${items.length - 30} more`);
  };
  const show = (title, rows, say) => {
    const joined = joinMoves(rows);
    const names = joined.map((r) => `${r.importer} ${r.name}`);
    // Named with its field only where two lines would otherwise look alike.
    const label = (r, i) => (names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : `${names[i]} (${r.field})`);
    list(title, joined.map((r, i) => `${label(r, i)}: ${say(r)}`));
  };
  list(
    "Now installed in production, for development only before",
    c.production.map((p) => `${p.name} ${p.versions.join(", ")}`),
  );
  show("Loupe's own entries", c.own, resolvedLine);
  show("Peer re-resolved, same version", c.peers, resolvedLine);
  show("Moved without a package.json change", c.moved, (r) => `${resolvedLine(r)} (specifier ${r.now.specifier})`);
  show("Changed in a package.json", c.manifest, manifestLine);
  if (lines.length === 1) lines.push("  no importer changes");
  if (leftovers.length > 0) {
    lines.push(
      `  Left by npm (${leftovers.length})`,
      ...leftovers.map((at) => `    ${at}: marked "extraneous", so npm installs nothing from it`),
      "    No install or prune takes that out of the file. restore does, once Loupe's own entries are gone.",
    );
  }
  lines.push(`Result: ${verdict(c)}`);
  return lines.map(oneLine);
}

/** What `git <args>` prints, a line at most, without its line end. */
const gitLine = (root, args) => git(root, args).trim();

/** `auto`: the commit before the ledger was added, if HEAD has one; else HEAD. */
export function resolveBase(root, base) {
  if (base !== "auto") return gitLine(root, ["rev-parse", "--verify", `${base}^{commit}`]);
  const prefix = gitLine(root, ["rev-parse", "--show-prefix"]);
  const inHead = [LEDGER, APP_FOLDER_LEDGER]
    .map((ledger) => `${prefix}${ledger}`)
    .filter((ledger) => {
      try {
        gitLine(root, ["cat-file", "-e", `HEAD:${ledger}`]);
        return true;
      } catch {
        return false;
      }
    });
  // Of two, one can hold the check's yes alone, from before the repo became a workspace or stopped being one.
  const ledger =
    inHead.length < 2 ? inHead[0] : oneInstall(inHead.filter((file) => recordsInstall(git(root, ["show", `HEAD:${file}`]))));
  if (ledger === undefined) return gitLine(root, ["rev-parse", "HEAD"]);
  const added = gitLine(root, ["log", "--diff-filter=A", "-1", "--format=%H", "HEAD", "--", ledger]);
  return gitLine(root, ["rev-parse", "--verify", `${added}^`]);
}

function lockfileAt(root, ref, lockfile) {
  const prefix = gitLine(root, ["rev-parse", "--show-prefix"]);
  return git(root, ["show", `${ref}:${prefix}${lockfile}`]);
}

/** Prints the install's output only when it fails: a passing one can list every unmet peer in the workspace. */
function passes(root, [program, ...args]) {
  const result = spawnSync(program, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  if (result.status === 0) return true;
  process.stderr.write(`${result.stdout ?? ""}${result.stderr ?? ""}`.split("\n").slice(-40).join("\n"));
  return false;
}

function main(argv) {
  const [command, ...rest] = argv;
  let base = "auto";
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === "--base") base = rest[++i] ?? "";
    else if (rest[i]?.startsWith("--base=")) base = rest[i].slice("--base=".length);
    else {
      console.error(`Unknown option: ${rest[i]}`);
      return 2;
    }
  }
  if (command !== "report" && command !== "restore") {
    console.error("Usage: lockfile.mjs report|restore [--base <ref>|auto]");
    return 2;
  }
  const root = findRoot(process.cwd());
  if (!root) {
    console.error("No workspace file or git repository here or above.");
    return 2;
  }
  const lockfile = lockfileName(root);
  const file = path.join(root, lockfile);
  const found = lstatSync(file, { throwIfNoEntry: false });
  if (!found) {
    console.error(`No ${lockfile} at ${root}: this report reads pnpm's lockfile, and npm's in a repo that uses npm.`);
    return 2;
  }
  // Through a link, `restore` would write a file the repo chose, outside it too.
  if (!found.isFile()) {
    console.error(`${file} isn't a plain file, so this doesn't read or write it. Nothing was written.`);
    return 2;
  }
  const format = formatOf(lockfile);
  const { leftovers: leftoversIn, install, check } = format;
  const ref = resolveBase(root, base);
  const label = oneLine(gitLine(root, ["log", "-1", "--format=%h %s", ref]));
  const current = readFileSync(file, "utf8");
  const baseText = lockfileAt(root, ref, lockfile);
  const c = classify(baseText, current, format);
  const leftovers = leftoversIn(current);
  for (const line of render(c, label, { lockfile, leftovers })) console.log(line);
  if (command === "report") return 0;

  /** Writes `text`, and puts `current` back unless `command` passes on it. */
  const keeps = (text, command) => {
    writeFileSync(file, text);
    if (passes(root, command)) return true;
    writeFileSync(file, current);
    return false;
  };
  const back = "so the previous one is back.";
  // `peers-only` has the whole file put back, below, and the leftover goes with it.
  if (leftovers.length > 0 && c.own.length === 0 && verdict(c) !== "peers-only") {
    const text = withoutEntries(current, leftovers);
    if (text === undefined) {
      console.error(`${lockfile} isn't laid out as npm writes it, so npm's leftover can't be taken out alone. Nothing was written.`);
      return 1;
    }
    if (keeps(text, check)) {
      console.log(`${lockfile} no longer has what npm left for ${LAYER_IMPORTER}, and npm ci accepts it as is.`);
      return 0;
    }
    console.error(`npm ci refused ${lockfile} without what npm left for ${LAYER_IMPORTER}, ${back}`);
    return 1;
  }
  if (current === baseText) {
    console.log(`${lockfile} already matches ${label}. Nothing was written.`);
    return 0;
  }
  if (verdict(c) !== "peers-only") {
    console.error(
      `Not restoring: only a lockfile whose sole differences are peer re-resolutions is put back. Nothing was written.`,
    );
    return 1;
  }
  console.log(`Writing ${lockfile} from ${label}, and checking it with ${install.join(" ")}.`);
  if (keeps(baseText, install)) {
    console.log(`${lockfile} is back to ${label}, and ${install[0]} accepts it as is.`);
    return 0;
  }
  // The failed install may have changed node_modules for the old lockfile.
  passes(root, install);
  console.error(`${install[0]} refused ${label}'s lockfile against today's package.json files, ${back}`);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}

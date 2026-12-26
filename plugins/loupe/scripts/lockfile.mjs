#!/usr/bin/env node
// What installing or removing Loupe did to the repo's lockfile, pnpm's or npm's, beyond Loupe's own entries (the
// plugin README says why), and putting back what a removal leaves in it.
//
//   node lockfile.mjs report  [--base <ref>|auto]   writes nothing
//   node lockfile.mjs restore [--base <ref>|auto]   writes <ref>'s lockfile only when every difference is a peer
//                                                   re-resolution, or takes out only the entry npm leaves for the
//                                                   removed Product layer. Keeps either only if a frozen install,
//                                                   the package manager's own, accepts it
//
// `auto`: the commit before the one that added the ledger, if HEAD has one; else HEAD.

import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot, lockfileName, parseJson } from "./ledger.mjs";
import { LEDGER, LOUPE_PACKAGE, PRODUCT_LAYER, PRODUCT_LAYER_PACKAGE } from "./pin.mjs";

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
const PNPM = { read: importers, leftovers: () => [], install: ["pnpm", "install", "--frozen-lockfile"] };
const NPM = {
  read: npmImporters,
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

/** Pure: sorts every importer difference into own, peers, moved, manifest. `read` is the lockfile's reader. */
export function classify(beforeText, afterText, read = importers) {
  const before = read(beforeText);
  const after = read(afterText);
  const result = { own: [], peers: [], moved: [], manifest: [] };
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

/** The result word the skills branch on: other-changes, loupe-and-peers, loupe-only, peers-only or unchanged. */
export function verdict(c) {
  if (c.moved.length + c.manifest.length > 0) return "other-changes";
  if (c.own.length > 0) return c.peers.length > 0 ? "loupe-and-peers" : "loupe-only";
  if (c.peers.length > 0) return "peers-only";
  return "unchanged";
}

/** A line without control characters, which a name or a version in a lockfile could use to print a line of its own. */
const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "\ufffd");

export function render(c, baseLabel, { lockfile = "pnpm-lock.yaml", leftovers = [] } = {}) {
  const lines = [`${lockfile} against ${baseLabel}:`];
  const show = (title, rows, fmt) => {
    if (rows.length === 0) return;
    lines.push(`  ${title} (${rows.length})`);
    for (const r of rows.slice(0, 30)) lines.push(`    ${r.importer} ${r.name}: ${fmt(r)}`);
    if (rows.length > 30) lines.push(`    … and ${rows.length - 30} more`);
  };
  const v = (e) => e?.version ?? "absent";
  show("Loupe's own entries", c.own, (r) => `${v(r.was)} → ${v(r.now)}`);
  show("Peer re-resolved, same version", c.peers, (r) => `${v(r.was)} → ${v(r.now)}`);
  show("Moved without a package.json change", c.moved, (r) => `${v(r.was)} → ${v(r.now)} (specifier ${r.now.specifier})`);
  show("Changed in a package.json", c.manifest, (r) => `${r.was?.specifier ?? "absent"} → ${r.now?.specifier ?? "absent"}`);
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

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** `auto`: the commit before the ledger was added, if HEAD has one; else HEAD. */
export function resolveBase(root, base) {
  if (base !== "auto") return git(root, ["rev-parse", "--verify", `${base}^{commit}`]);
  const prefix = git(root, ["rev-parse", "--show-prefix"]);
  const ledger = `${prefix}${LEDGER}`;
  try {
    git(root, ["cat-file", "-e", `HEAD:${ledger}`]);
  } catch {
    return git(root, ["rev-parse", "HEAD"]);
  }
  const added = git(root, ["log", "--diff-filter=A", "-1", "--format=%H", "HEAD", "--", ledger]);
  return git(root, ["rev-parse", "--verify", `${added}^`]);
}

function lockfileAt(root, ref, lockfile) {
  const prefix = git(root, ["rev-parse", "--show-prefix"]);
  return execFileSync("git", ["show", `${ref}:${prefix}${lockfile}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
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
  const { read, leftovers: leftoversIn, install, check } = formatOf(lockfile);
  const ref = resolveBase(root, base);
  const label = oneLine(git(root, ["log", "-1", "--format=%h %s", ref]));
  const current = readFileSync(file, "utf8");
  const baseText = lockfileAt(root, ref, lockfile);
  const c = classify(baseText, current, read);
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

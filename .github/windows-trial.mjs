// Temporary (PER-586): the published Loupe on Windows, from the install skill to the remove skill. Removed before the
// pull request. Every check is recorded and printed at the end; a section that fails doesn't hide the ones after it.
//
// The plugin's skills are followed step by step, with the plugin's scripts, every command typed into the job's shell
// (PowerShell or Git Bash). What a designer would answer is answered "yes" here, and printed.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, globSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const { TRIAL_PM: pm, TRIAL_SHELL: shell, TRIAL_CHECKOUT: checkout, TRIAL_LAYOUT: layout } = process.env;
const srcDir = process.env.TRIAL_SRC === "true";
const workspace = layout === "workspace";
const NEW = "0.2.3";
const OLD = "0.2.2";
const BASH = "C:\\Program Files\\Git\\bin\\bash.exe";

const repo = process.cwd();
const base = process.env.TRIAL_BASE || path.join(process.env.RUNNER_TEMP, "trial");
const out = path.join(process.env.RUNNER_TEMP, "trial-out");
mkdirSync(base, { recursive: true });
mkdirSync(out, { recursive: true });

// A designer's machine has no CI variables; with them, `pnpm install` would be a frozen one.
delete process.env.CI;
delete process.env.GITHUB_ACTIONS;
Object.assign(process.env, {
  GIT_AUTHOR_NAME: "trial",
  GIT_AUTHOR_EMAIL: "trial@example.invalid",
  GIT_COMMITTER_NAME: "trial",
  GIT_COMMITTER_EMAIL: "trial@example.invalid",
  NEXT_TELEMETRY_DISABLED: "1",
});

// The plugin where Claude Code keeps an installed one, under the user's folder.
const PLUGIN = path.join(process.env.USERPROFILE, ".claude", "plugins", "cache", "loupe", "loupe", "0.1.22");
cpSync(path.join(repo, "plugins", "loupe"), PLUGIN, { recursive: true });

// ── Recording ───────────────────────────────────────────────────────────────
const checks = [];
let section = "setup";
function check(name, ok, detail = "") {
  checks.push({ section, name, ok: !!ok, detail });
  console.log(`${ok ? "CHECK ok  " : "CHECK FAIL"} [${section}] ${name}${detail ? `: ${detail}` : ""}`);
  return !!ok;
}
const note = (text) => console.log(`NOTE [${section}] ${text}`);

// ── Commands, through the job's shell ──────────────────────────────────────
const q = (text) => (shell === "bash" ? `"${text}"` : `'${text}'`);
const shellArgv = (command) =>
  shell === "bash"
    ? [BASH, ["-c", command]]
    : ["powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `${command}; exit $LASTEXITCODE`]];

function sh(command, cwd, { quiet = false, timeout = 10 * 60_000 } = {}) {
  console.log(`::group::${section}: ${command}`);
  console.log(`[${shell}] ${cwd}> ${command}`);
  const [file, args] = shellArgv(command);
  const r = spawnSync(file, args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, timeout });
  const stdout = r.stdout ?? "";
  const stderr = r.stderr ?? "";
  if (!quiet) process.stdout.write(stdout);
  process.stdout.write(stderr);
  console.log(`\nexit ${r.status}${r.error ? ` (${r.error.message})` : ""}`);
  console.log("::endgroup::");
  return { status: r.status, stdout, stderr };
}

/** A command that has to work; a failure is a check of its own. */
function must(command, cwd, options) {
  const r = sh(command, cwd, options);
  if (r.status !== 0) check(`${command}`, false, `exit ${r.status}: ${(r.stderr || r.stdout).trim().slice(-600)}`);
  return r;
}

const git = (cwd, args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  return r.stdout ?? "";
};
const status = (cwd) => git(cwd, ["status", "--porcelain", "--untracked-files=all"]).split("\n").filter(Boolean);
const tracked = (cwd) => git(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter(Boolean);

const script = (name) => q(path.join(PLUGIN, "scripts", name));
const LOUPE = (args, cwd, options) => sh(`node ${script("loupe.mjs")} ${args}`, cwd, options);
const UPGRADE = (args, cwd) => sh(`node ${script("upgrade.mjs")} ${args}`, cwd);
const LOCKFILE = (args, cwd) => sh(`node ${script("lockfile.mjs")} ${args}`, cwd);

/** Runs a Result command and reads it, as a skill does. */
function result(args, cwd, options) {
  const r = LOUPE(args, cwd, options);
  let json;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    check(`loupe ${args} printed a Result`, false, `exit ${r.status}: ${r.stderr.trim().slice(-800)}`);
    return { outcome: "none", details: {}, next: [], questions: [], status: r.status, stderr: r.stderr };
  }
  note(`loupe ${args} → outcome ${json.outcome}${json.reason ? ` (${json.reason})` : ""}, exit ${r.status}`);
  return { ...json, details: json.details ?? {}, next: json.next ?? [], status: r.status, stderr: r.stderr };
}
const word = (text) => [...text.matchAll(/^Result: (\S+)/gm)].pop()?.[1];

const exe = workspace || pm === "pnpm" ? "pnpm" : "npm";
const dlx = exe === "npm" ? "npx --yes" : "pnpm dlx";
const frozen = exe === "npm" ? "npm ci" : "pnpm install --frozen-lockfile";

// ── Line endings and bytes ──────────────────────────────────────────────────
function endings(dir, files = tracked(dir)) {
  const found = { crlf: [], lf: [], mixed: [] };
  for (const file of files) {
    const full = path.join(dir, file);
    if (!existsSync(full) || !statSync(full).isFile() || /\.(ico|png|jpg|woff2?)$|-lock\.(json|yaml)$/.test(file)) continue;
    const text = readFileSync(full, "utf8");
    const crlf = (text.match(/\r\n/g) ?? []).length;
    const bare = (text.match(/(?<!\r)\n/g) ?? []).length;
    if (crlf && bare) found.mixed.push(`${file} (${crlf} CRLF, ${bare} LF)`);
    else if (crlf) found.crlf.push(file);
    else if (bare) found.lf.push(file);
  }
  return found;
}
function reportEndings(label, dir, files) {
  const found = endings(dir, files);
  note(`line endings, ${label}: CRLF ${found.crlf.length}, LF ${found.lf.length}, mixed ${found.mixed.length}`);
  if (found.mixed.length) note(`mixed: ${found.mixed.join("; ")}`);
  return found;
}
// A deleted file stays in the index until it is staged.
const snapshot = (dir) =>
  new Map(tracked(dir).filter((file) => existsSync(path.join(dir, file))).map((file) => [file, readFileSync(path.join(dir, file))]));
const PNPM_WORKSPACE = "pnpm-workspace.yaml";

/** pnpm's own entry for a version published under a day ago, which the remove skill leaves (on macOS too). */
function onlyPnpmAgeEntry(dir, commit) {
  const lines = git(dir, ["diff", commit, "--", PNPM_WORKSPACE]).split("\n").filter((line) => /^[+-](?![+-]{2} )/.test(line));
  return lines.length > 0 && lines.every((line) => /^\+(\r?$|minimumReleaseAgeExclude:|\s+- ['"]?@danarocha\/loupe@[\d. |]+['"]?)\r?$/.test(line));
}

/** Every file that differs, byte for byte, from the snapshot taken before the install. */
function differences(dir, before) {
  const after = snapshot(dir);
  const found = [];
  for (const [file, bytes] of before) {
    const now = after.get(file);
    if (!now) found.push(`${file} (gone)`);
    else if (!now.equals(bytes)) {
      const eol = bytes.toString("utf8").replaceAll("\r\n", "\n") === now.toString("utf8").replaceAll("\r\n", "\n");
      found.push(`${file} (${eol ? "line endings only" : "content"})`);
    }
  }
  for (const file of after.keys()) if (!before.has(file)) found.push(`${file} (new)`);
  return found;
}

// ── The app ────────────────────────────────────────────────────────────────
const app = path.join(base, "my app");
const appDir = workspace ? "apps/web" : ".";
const pages = workspace ? "apps/web/app" : srcDir ? "src/app" : "app";
const buttonImport = workspace ? "@workspace/ui/components/button" : "@/components/ui/button";
const cardImport = workspace ? "@workspace/ui/components/card" : "@/components/ui/card";

function write(dir, file, text) {
  writeFileSync(path.join(dir, file), text);
}

function createApp() {
  section = "create the app";
  /** The app under a folder with a space; what was installed goes, since pnpm's links name the old folder. */
  const moveToApp = (from) => {
    for (const modules of globSync(["node_modules", "*/*/node_modules"], { cwd: from })) rmSync(path.join(from, modules), { recursive: true, force: true });
    renameSync(from, app);
  };
  if (workspace) {
    must("pnpm dlx shadcn@4.24.1 init -d --monorepo -t next -n trial --no-rtl --pointer", base, { timeout: 15 * 60_000 });
    moveToApp(path.join(base, "trial"));
    must("pnpm install", app);
    must("pnpm dlx shadcn@4.24.1 add card --yes -c apps/web", app);
  } else {
    // create-next-app takes no name with a space, so the folder is renamed to one.
    must(
      `${dlx} create-next-app@16 my-app --ts --eslint --tailwind --app ${srcDir ? "--src-dir" : "--no-src-dir"} --import-alias ${q("@/*")} --use-${pm} --skip-install --yes`,
      base,
      { timeout: 15 * 60_000 },
    );
    moveToApp(path.join(base, "my-app"));
    must(exe === "npm" ? "npm install" : "pnpm install", app);
    must(`${dlx} shadcn@4.24.1 init -d`, app);
    must(`${dlx} shadcn@4.24.1 add button card --yes`, app);
  }
  if (!existsSync(path.join(app, pages, "layout.tsx"))) return check("the app exists", false);
  write(
    app,
    `${pages}/demo.tsx`,
    `"use client";\n\nimport { Button } from "${buttonImport}";\n\nexport function Demo() {\n  return <Button variant="outline">Press</Button>;\n}\n`,
  );
  write(
    app,
    `${pages}/page.tsx`,
    `import { Card, CardContent } from "${cardImport}";\nimport { Demo } from "./demo";\n\nexport default function Page() {\n  return (\n    <main>\n      <Card>\n        <CardContent>\n          <Demo />\n        </CardContent>\n      </Card>\n    </main>\n  );\n}\n`,
  );
  if (!existsSync(path.join(app, ".git"))) must("git init -b main", app);
  must("git add -A", app);
  must(`git commit -q -m app`, app);
  return check("the app is created and committed", status(app).length === 0, status(app).join(", "));
}

/** A clone as a designer or teammate gets it: with core.autocrlf=true, CRLF. */
function clone(from, to) {
  must(`git clone -q ${q(from)} ${q(to)}`, base);
  return to;
}

// ── The install skill ───────────────────────────────────────────────────────
/** Answers the check's questions as a designer saying yes to each would. */
function answerCheck(dir, command) {
  const flags = [];
  let accepted = [];
  let r = result(command, dir);
  for (let i = 0; i < 4 && r.outcome === "needs-answer"; i += 1) {
    const question = r.questions[0];
    if (question.id === "untested") {
      accepted = question.options.map((o) => o.value);
      for (const item of r.details.items ?? []) note(`untested: ${item.label} — ${item.detail}`);
      note(`answered yes to: ${accepted.join(",")}`);
      break;
    }
    const chosen = question.options.find((o) => o.likeliest) ?? question.options[0];
    note(`question ${question.id}: answered ${chosen.value}`);
    flags.push(`${question.flag} ${chosen.value}`);
    r = result(`${command} ${flags.join(" ")}`, dir);
  }
  return { r, flags, accepted };
}

/** The answers `init` takes again. The keys are quoted: PowerShell reads an unquoted comma as a list. */
const withKeys = (flags, accepted) =>
  [...flags.filter((flag) => !flag.startsWith("--app ")), ...(accepted.length ? [`--accept-untested ${q(accepted.join(","))}`] : [])].join(" ");

function runInstall(r, dir, fallback) {
  const step = r.next.find((s) => s.kind === "install");
  const command = step?.argv ?? r.installCommand?.argv ?? fallback;
  const cwd = path.join(dir, step?.cwd ?? r.installCommand?.cwd ?? ".");
  note(`install command: ${command?.join(" ")}`);
  if (!command) return check("an install command was given", false);
  if (existsSync(path.join(dir, PNPM_WORKSPACE))) reportEndings("pnpm-workspace.yaml before the install command", dir, [PNPM_WORKSPACE]);
  const done = sh(command.join(" "), cwd);
  return check(`install (${command.join(" ")})`, done.status === 0, done.status === 0 ? "" : done.stderr.trim().slice(-600));
}

function install(dir) {
  section = "install skill";
  if (existsSync(path.join(dir, "loupe", "loupe.ledger.json"))) return check("Loupe isn't there yet", false);
  const { r, flags, accepted } = answerCheck(dir, "--pinned check");
  if (!check("step 2: the check can be answered", r.outcome === "ok" || r.outcome === "needs-answer", r.outcome)) return false;
  check("step 2: nothing uncommitted", (r.details.uncommitted ?? []).length === 0, JSON.stringify(r.details.uncommitted));
  const target = r.details.app ?? appDir;
  note(`step 3 (by hand): explained the edits for app ${target}, answered yes`);
  const answers = withKeys(flags, accepted);
  const init = result(`--pinned init --app ${target} ${answers}`, dir, { timeout: 10 * 60_000 });
  if (!check("step 4: loupe init", init.outcome === "ok", `${init.outcome} ${init.stderr.trim().slice(-600)}`)) return false;
  for (const step of init.next.filter((s) => s.kind === "loupe")) result(`--pinned ${step.args.join(" ")}`, dir);
  if (!runInstall(init, dir)) return false;
  note(`git status -- pnpm-workspace.yaml: ${git(dir, ["status", "--short", "--", "pnpm-workspace.yaml"]).trim() || "unchanged"}`);
  const report = LOCKFILE("report --base HEAD", dir);
  check("step 5: lockfile report", ["loupe-only", "loupe-and-peers"].includes(word(report.stdout)), word(report.stdout));
  const doctor = result("doctor", dir);
  check("step 6: doctor", doctor.outcome === "ok", `${doctor.outcome} ${doctor.outcome === "ok" ? "" : doctor.stderr.trim().slice(-800)}`);
  for (const warning of doctor.details.warnings ?? []) note(`doctor warning: ${JSON.stringify(warning)}`);
  note(`changed by the install:\n${status(dir).join("\n")}`);
  const changed = status(dir).map((line) => line.slice(3));
  const found = reportEndings("files the install changed or wrote", dir, changed);
  // pnpm writes that file itself; its endings are noted, not checked.
  const ours = found.mixed.filter((file) => !file.startsWith(PNPM_WORKSPACE));
  check("no file is left with mixed line endings, but pnpm's own", ours.length === 0, ours.join("; "));
  return true;
}

// The guard hook, which Claude Code runs on every edit, fed by hand as Claude Code would.
function guard(dir) {
  section = "guard hook";
  const decide = (file) => {
    const input = JSON.stringify({ cwd: dir, tool_input: { file_path: file } });
    const r = spawnSync(process.execPath, [path.join(PLUGIN, "scripts", "guard.mjs")], { input, encoding: "utf8" });
    return r.stdout.includes('"deny"') ? "deny" : "allow";
  };
  const layer = workspace ? "packages/loupe/package.json" : "loupe/next.cjs";
  const native = path.join(dir, ...layer.split("/"));
  if (shell === "bash") {
    // The command line as hooks.json writes it, with the plugin's folder put in, through Git Bash.
    const hooks = JSON.parse(readFileSync(path.join(PLUGIN, "hooks", "hooks.json"), "utf8")).hooks;
    const command = hooks.PreToolUse[0].hooks[0].command.replace("${CLAUDE_PLUGIN_ROOT}", PLUGIN);
    const r = spawnSync(BASH, ["-c", command], { input: JSON.stringify({ cwd: dir, tool_input: { file_path: native } }), encoding: "utf8" });
    check("hooks.json's command denies a layer file", r.status === 0 && r.stdout.includes('"deny"'), `exit ${r.status} ${r.stderr.trim()}`);
  }
  check("denies a layer file named with backslashes", decide(native) === "deny");
  check("denies a layer file named with slashes", decide(native.replaceAll("\\", "/")) === "deny");
  check("denies a relative layer path", decide(layer) === "deny");
  check("denies with a lower-case drive letter", decide(native[0].toLowerCase() + native.slice(1)) === "deny");
  check("allows an app file", decide(path.join(dir, pages, "page.tsx")) === "allow");
}

// ── next build, next dev, and the browser step ──────────────────────────────
const run = (name, dir) => (workspace ? `pnpm --filter web ${name}` : `${exe} run ${name}`);

function build(dir, label) {
  section = label;
  const r = sh(run("build", dir), dir);
  return check("next build", r.status === 0, r.status === 0 ? "" : (r.stdout + r.stderr).trim().slice(-800));
}

async function devServer(dir, label, inBrowser) {
  section = label;
  const port = 3123;
  const command = run("dev", dir);
  console.log(`[${shell}] ${dir}> PORT=${port} ${command}`);
  const [file, args] = shellArgv(command);
  const child = spawn(file, args, { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  try {
    let code = 0;
    const until = Date.now() + 5 * 60_000;
    while (Date.now() < until && child.exitCode === null) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const response = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(120_000) });
        code = response.status;
        await response.text();
        break;
      } catch {}
    }
    check("next dev answers GET /", code === 200, `status ${code}`);
    if (code === 200 && inBrowser) await inBrowser(`http://localhost:${port}/`);
  } finally {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
    // Git Bash's `npm` is a shell script, so the server isn't in bash.exe's process tree; it is found by name.
    spawnSync("powershell.exe", [
      "-NoProfile",
      "-Command",
      `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'node_modules.*next' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`,
    ]);
    child.stdout.destroy();
    child.stderr.destroy();
    child.unref();
    await new Promise((r) => setTimeout(r, 3000));
    console.log(`::group::${label}: dev server log\n${log}\n::endgroup::`);
    const trouble = log.split("\n").filter((line) => /⨯|\bError\b|Failed|Module not found/i.test(line));
    check("next dev logged no error", trouble.length === 0, trouble.slice(0, 5).join(" | "));
  }
}

/** Step 7 of the install skill, in the runner's Chrome, and then a Proposal through `loupe locate`. */
function browserStep(dir) {
  return async (url) => {
    const { chromium } = createRequire(path.join(out, "pw", "package.json"))("playwright-core");
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      const problems = [];
      page.on("console", (m) => (m.type() === "error" ? problems.push(m.text()) : 0));
      page.on("pageerror", (error) => problems.push(String(error)));
      await page.goto(url, { waitUntil: "load", timeout: 180_000 });
      const pill = page.getByRole("button", { name: /Show Loupe/ });
      await pill.waitFor({ timeout: 120_000 });
      check("step 7: the Show Loupe pill appears", true);
      await pill.click();
      await page.locator("button[data-instance], button[aria-expanded]").first().waitFor({ timeout: 120_000 });
      await page.waitForTimeout(2000);
      const picked = await page.evaluate(async () => {
        const ui = document.querySelector("[data-loupe-toolbar]")?.shadowRoot;
        ui?.querySelector("button[data-instance]")?.click();
        await new Promise((r) => setTimeout(r, 1500));
        return ui?.querySelector('[data-testid="instance-id"]')?.textContent;
      });
      check("step 7: an Instance can be selected", !!picked, String(picked));
      await page.screenshot({ path: path.join(out, "toolbar.png") });
      const instances = await page.evaluate(() => window.__loupe.list());
      note(`Instances: ${JSON.stringify(instances).slice(0, 1500)}`);

      // Not part of the skill: a change, its Proposal, and `loupe locate` on it.
      const button = instances.find((i) => JSON.stringify(i).includes("Button") && JSON.stringify(i).includes("demo"));
      if (check("the demo's Button is listed", !!button)) {
        const text = await page.evaluate(async (id) => {
          window.__loupe.set(id, "variant", "destructive");
          await new Promise((r) => setTimeout(r, 1000));
          return window.__loupe.proposalText();
        }, button.id);
        console.log(`::group::Proposal\n${text}\n::endgroup::`);
        check("the Proposal names files with forward slashes", !/demo\.tsx/.test(text) || !/\\(?=demo\.tsx)/.test(text));
        locate(dir, text);
      }
      check("no error in the browser console", problems.length === 0, problems.slice(0, 5).join(" | "));
    } finally {
      await browser.close();
    }
  };
}

function locate(dir, proposal) {
  const file = path.join(out, "proposal.md");
  writeFileSync(file, proposal);
  const found = LOUPE(`locate ${q(file)}`, dir);
  check("loupe locate finds the call site", found.status === 0 && /demo\.tsx/.test(found.stdout), `exit ${found.status}`);
  check("loupe locate --check waits for the change", LOUPE(`locate ${q(file)} --check`, dir).status === 1);
  const demo = path.join(dir, pages, "demo.tsx");
  const before = readFileSync(demo);
  writeFileSync(demo, before.toString("utf8").replace('variant="outline"', 'variant="destructive"'));
  const applied = LOUPE(`locate ${q(file)} --check`, dir);
  check("loupe locate --check passes once it is made", applied.status === 0, `exit ${applied.status}`);
  writeFileSync(demo, before);
}

// ── A teammate's fresh clone ────────────────────────────────────────────────
function freshClone(installed, to) {
  section = "fresh clone";
  clone(installed, to);
  const found = reportEndings("the fresh clone", to);
  check("the clone has CRLF files", found.crlf.length > 0);
  if (!check("frozen install", sh(frozen, to).status === 0)) return false;
  const doctor = result("doctor", to);
  check("doctor finds nothing", doctor.outcome === "ok" && (doctor.details.warnings ?? []).length === 0, `${doctor.outcome} ${JSON.stringify(doctor.details.warnings)} ${doctor.outcome === "ok" ? "" : doctor.stderr.trim().slice(-800)}`);
  const generate = LOUPE("generate --check", to);
  check("generate --check finds nothing changed", generate.status === 0, `exit ${generate.status} ${(generate.stdout + generate.stderr).trim().slice(-600)}`);
  check("the clone is left clean", status(to).length === 0, status(to).join(", "));
  return true;
}

// ── The remove skill ────────────────────────────────────────────────────────
/** `before`, the bytes of the app before the install; without it the app is compared with `commit` as git sees it. */
function remove(dir, label, { before, commit }) {
  section = label;
  if (!existsSync(path.join(dir, workspace ? "packages/loupe" : "loupe", "loupe.ledger.json"))) return check("Loupe is installed", false);
  note("step 2 (by hand): explained the removal, answered yes");
  const r = result("remove", dir, { timeout: 10 * 60_000 });
  check("step 3: loupe remove", r.outcome === "ok", `${r.outcome} ${JSON.stringify(r.details.kept)} ${r.outcome === "ok" ? "" : r.stderr.trim().slice(-800)}`);
  check("step 3: its install ran", r.details.install === 0, String(r.details.install));
  const report = LOCKFILE("report --base auto", dir);
  const verdict = word(report.stdout);
  check("step 4: the lockfile report", verdict === "unchanged" || verdict === "peers-only", verdict);
  if (verdict === "peers-only" || /^Left by/m.test(report.stdout)) {
    note("step 4 (by hand): answered yes to putting the lockfile back");
    check("step 4: lockfile restore", LOCKFILE("restore --base auto", dir).status === 0);
  }
  note(`git status after remove:\n${status(dir).join("\n")}`);
  if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) note(`pnpm-workspace.yaml now:\n${readFileSync(path.join(dir, "pnpm-workspace.yaml"), "utf8")}`);
  const pnpmEntry = onlyPnpmAgeEntry(dir, commit);
  if (pnpmEntry) note("pnpm-workspace.yaml keeps only pnpm's minimumReleaseAgeExclude entry");
  const diff = git(dir, ["diff", commit, "--stat", "--", ".", ...(pnpmEntry ? [`:(exclude)${PNPM_WORKSPACE}`] : [])]).trim();
  note(`git diff ${commit} --stat:\n${diff || "(none)"}`);
  console.log(`::group::git diff ${commit}\n${git(dir, ["diff", commit, "--", ".", ":(exclude)*-lock.json", ":(exclude)*-lock.yaml"])}\n::endgroup::`);
  if (before) {
    const all = differences(dir, before).filter((file) => !(pnpmEntry && file === `${PNPM_WORKSPACE} (content)`));
    const found = all.filter((file) => file !== "pnpm-lock.yaml (line endings only)");
    if (found.length !== all.length) note("pnpm wrote its lockfile with LF where the checkout had CRLF; git sees no change");
    check("every file is byte for byte as before the install", found.length === 0, found.join("; "));
  } else {
    check("no content differs from before the install", diff === "", diff);
  }
  const found = reportEndings("after remove", dir);
  const ours = found.mixed.filter((file) => !file.startsWith(PNPM_WORKSPACE));
  check("no file is left with mixed line endings, but pnpm's own", ours.length === 0, ours.join("; "));
  check("the loupe folder is gone", !existsSync(path.join(dir, workspace ? "packages/loupe" : "loupe")));
}

// ── The upgrade skill, from 0.2.2 ───────────────────────────────────────────
/** Installs 0.2.2 as PER-574 did on Windows, with the CLI itself, since 0.2.2's plugin can't start npm or pnpm there. */
function installOld(dir) {
  section = `install ${OLD}`;
  must(frozen, dir);
  let loupe;
  if (exe === "npm") {
    const release = path.join(out, "old-release");
    mkdirSync(release, { recursive: true });
    must(`npm install --ignore-scripts @danarocha/loupe@${OLD}`, release);
    loupe = `node ${q(path.join(release, "node_modules", "@danarocha", "loupe", "dist", "bin.js"))}`;
  } else loupe = `pnpm dlx @danarocha/loupe@${OLD}`;
  const checkOld = sh(`${loupe} check --json`, dir);
  let keys = "";
  try {
    keys = JSON.parse(checkOld.stdout).questions.find((question) => question.id === "untested")?.options.map((o) => o.value).join(",") ?? "";
  } catch {}
  must(`${loupe} init --app . ${keys ? `--accept-untested ${q(keys)}` : ""}`, dir);
  must(exe === "npm" ? "npm install" : "pnpm install", dir);
  must("git add -A", dir);
  must("git commit -q -m loupe", dir);
  const version = JSON.parse(readFileSync(path.join(dir, "loupe", "loupe.ledger.json"), "utf8")).loupe.version;
  return check(`Loupe ${OLD} is installed and committed`, version === OLD && status(dir).length === 0, `${version} ${status(dir).join(", ")}`);
}

function upgrade(dir, label) {
  section = label;
  const lockfile = exe === "npm" ? "package-lock.json" : "pnpm-lock.yaml";
  const at = UPGRADE("status", dir);
  if (!check("step 1: status says upgrade", word(at.stdout) === "upgrade", word(at.stdout))) return false;
  check("step 2: the tree is clean", status(dir).length === 0, status(dir).join(", "));
  note("step 3 (by hand): explained the upgrade, answered yes");
  const installed = result("check --app .", dir);
  const bump = UPGRADE("bump", dir);
  if (!check("step 4: bump", bump.status === 0, bump.stderr)) return false;
  if (!runInstall({ next: [], installCommand: installed.installCommand }, dir)) return false;
  const { r, flags, accepted } = answerCheck(dir, "--pinned check --app .");
  if (!check("step 5: the check", r.outcome === "ok" || r.outcome === "needs-answer", r.outcome)) return false;
  const others = (r.details.uncommitted ?? []).filter((f) => !["package.json", lockfile, "pnpm-workspace.yaml"].includes(f));
  check("step 5: only the bump is uncommitted", others.length === 0, others.join(", "));
  const manifests = git(dir, ["status", "--short", "--untracked-files=all", "--", "*package.json"]).trim();
  note(`step 6: package.json files changed: ${manifests}`);
  const report = LOCKFILE("report --base HEAD", dir);
  check("step 6: lockfile report", ["loupe-only", "loupe-and-peers"].includes(word(report.stdout)), word(report.stdout));
  must("git diff HEAD -- package.json", dir);
  const workspaceFile = git(dir, ["status", "--short", "--", "pnpm-workspace.yaml"]).trim();
  if (workspaceFile.startsWith("??")) must("git add pnpm-workspace.yaml", dir);
  note("step 6 (by hand): answered yes to the commit");
  must(`git commit -m ${q(`chore: upgrade Loupe to ${NEW}`)} -- package.json ${lockfile}${workspaceFile ? " pnpm-workspace.yaml" : ""}`, dir);
  const answers = withKeys(flags, accepted);
  let init = result(`--pinned init --app . ${answers}`, dir, { timeout: 10 * 60_000 });
  const again = init.next.find((s) => s.kind === "loupe");
  if (init.outcome === "ok" && again) init = result(`--pinned ${again.args.join(" ")}`, dir);
  if (!check("step 7: init finishes the upgrade", init.outcome === "ok" && init.details.upgrade?.finished === true, `${init.outcome} ${JSON.stringify(init.details.upgrade)} ${init.stderr.trim().slice(-600)}`)) return false;
  if (init.next.some((s) => s.kind === "install")) runInstall(init, dir);
  const after = LOCKFILE("report --base HEAD", dir);
  note(`step 8: lockfile report: ${word(after.stdout)}`);
  const doctor = result("doctor", dir);
  check("step 8: doctor", doctor.outcome === "ok" && doctor.loupeVersion === NEW, `${doctor.outcome} ${doctor.loupeVersion} ${JSON.stringify(doctor.details.warnings)} ${doctor.outcome === "ok" ? "" : doctor.stderr.trim().slice(-800)}`);
  note(`step 8: git status:\n${status(dir).join("\n")}`);
  const found = reportEndings("files the upgrade changed", dir, status(dir).map((line) => line.slice(3)));
  check("no file is left with mixed line endings", found.mixed.length === 0, found.mixed.join("; "));
  must("git add -A", dir);
  sh("git commit -q -m upgraded", dir);
  return true;
}

// ── The run ────────────────────────────────────────────────────────────────
async function attempt(name, work) {
  try {
    return await work();
  } catch (error) {
    section = name;
    check("ran to the end", false, error.stack?.slice(0, 1200) ?? String(error));
    return false;
  }
}

section = "setup";
for (const command of ["git --version", "node --version", `${exe} --version`, "git config --get core.autocrlf", "where.exe git node npm pnpm"]) sh(command, base);
note(`plugin at ${PLUGIN}`);
note(`apps under ${base}`);
writeFileSync(path.join(out, "argv.mjs"), "console.log(JSON.stringify(process.argv.slice(2)));\n");
note(`what ${shell} passes for unquoted next,workspace -- x: ${sh(`node ${q(path.join(out, "argv.mjs"))} next,workspace -- x`, out).stdout.trim()}`);
must(`npm install --prefix ${q(path.join(out, "pw"))} playwright-core@1.65.0`, out);

if (await attempt("create the app", createApp)) {
  const baseCommit = git(app, ["rev-parse", "HEAD"]).trim();
  const designer = checkout === "clone" ? clone(app, path.join(base, "designer copy")) : app;
  // Another app, at the same commit, for the upgrade.
  const old = workspace ? undefined : clone(app, path.join(base, "upgrade app"));
  section = "before Loupe";
  if (checkout === "clone") check("frozen install", sh(frozen, designer).status === 0);
  reportEndings("before the install", designer);
  build(designer, "before Loupe");
  const before = snapshot(designer);

  if (await attempt("install skill", () => install(designer))) {
    await attempt("guard hook", () => guard(designer));
    await attempt("next build with Loupe", () => build(designer, "next build with Loupe"));
    await attempt("doctor --build", () => {
      section = "doctor --build";
      const r = result("doctor --build", designer);
      check("doctor --build", r.outcome === "ok", `${r.outcome} ${r.outcome === "ok" ? "" : r.stderr.trim().slice(-600)}`);
    });
    await attempt("next dev", () => devServer(designer, "next dev", browserStep(designer)));
    section = "commit the install";
    note(`git status before the commit:\n${status(designer).join("\n")}`);
    // `next dev` writes its own rules for agents; they're committed apart, so they aren't counted as the install's.
    const nexts = status(designer).map((line) => line.slice(3)).filter((file) => /(^|\/)(AGENTS|CLAUDE)\.md$/.test(file));
    if (nexts.length) {
      note(`written by next dev, committed apart: ${nexts.join(", ")}`);
      for (const file of nexts) before.set(file, readFileSync(path.join(designer, file)));
      must(`git add -- ${nexts.map(q).join(" ")}`, designer);
      must(`git commit -q -m ${q("next dev")}`, designer);
    }
    must("git add -A", designer);
    must("git commit -q -m loupe", designer);
    const teammate = path.join(base, "teammate copy");
    await attempt("fresh clone", () => freshClone(designer, teammate));
    await attempt("remove skill", () => remove(designer, "remove skill", { before, commit: "HEAD~1" }));
    await attempt("after remove", () => {
      section = "after remove";
      check("frozen install", sh(frozen, designer).status === 0);
      build(designer, "after remove");
    });
    await attempt("remove skill, fresh clone", () => remove(teammate, "remove skill, fresh clone", { commit: "HEAD~1" }));
  }

  if (old) {
    await attempt("upgrade", async () => {
      if (!installOld(old)) return;
      const inClone = clone(old, path.join(base, "upgrade clone"));
      const oldBytes = snapshot(old);
      for (const [dir, label] of [
        [old, "upgrade skill, where 0.2.2 was installed"],
        [inClone, "upgrade skill, fresh CRLF clone of 0.2.2"],
      ]) {
        section = label;
        if (dir === inClone) {
          must(frozen, dir);
          reportEndings("the 0.2.2 clone", dir);
        }
        if (!upgrade(dir, label)) continue;
        freshClone(dir, `${dir} after`);
        remove(dir, `remove after ${label}`, { commit: baseCommit });
      }
    });
  }
}

// ── Summary ────────────────────────────────────────────────────────────────
const failed = checks.filter((c) => !c.ok);
const table = checks.map((c) => `${c.ok ? "ok  " : "FAIL"} [${c.section}] ${c.name}${c.ok ? "" : ` — ${c.detail}`}`);
console.log(`\n=== ${checks.length - failed.length} ok, ${failed.length} failed ===\n${table.join("\n")}`);
writeFileSync(path.join(out, "checks.json"), JSON.stringify(checks, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${table.join("\n")}\n\`\`\`\n`);
// Exits even if a process a section left behind still holds a handle.
process.stdout.write("", () => process.exit(failed.length ? 1 : 0));

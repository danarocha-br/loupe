// Temporary (PER-574): one install of the published Loupe on Windows, npm or pnpm. Removed before the pull request.
// Every step runs whatever the one before did, and the table at the end says which failed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const pm = process.argv[2];
const VERSION = "0.2.2";
const loupeRepo = process.cwd();
const base = path.join(process.env.RUNNER_TEMP, `trial-${pm}`);
const app = path.join(base, "app");
const clone = path.join(base, "clone");
const mate = path.join(base, "teammate");
mkdirSync(base, { recursive: true });

const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "trial",
  GIT_AUTHOR_EMAIL: "trial@example.invalid",
  GIT_COMMITTER_NAME: "trial",
  GIT_COMMITTER_EMAIL: "trial@example.invalid",
  NEXT_TELEMETRY_DISABLED: "1",
};
const results = [];

function run(label, command, cwd) {
  console.log(`::group::${label}`);
  console.log(`$ ${command}   (in ${cwd})`);
  const r = spawnSync(command, { cwd, env, shell: true, encoding: "utf8", maxBuffer: 1 << 28, timeout: 10 * 60_000 });
  process.stdout.write(r.stdout ?? "");
  process.stdout.write(r.stderr ?? "");
  console.log(`exit ${r.status}${r.error ? ` (${r.error.message})` : ""}`);
  console.log("::endgroup::");
  results.push([label, r.status]);
  return r;
}

/** How each tracked or untracked file's lines end, for the files `git ls-files` names. */
function lineEndings(label, dir, only) {
  const files = only ?? spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: dir, encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  const found = { crlf: [], lf: [], mixed: [] };
  for (const file of files) {
    const full = path.join(dir, file);
    if (!existsSync(full) || /\.(ico|png|jpg|woff2?)$/.test(file) || /(^|\/)(package-lock\.json|pnpm-lock\.yaml)$/.test(file)) continue;
    let text;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    const crlf = (text.match(/\r\n/g) ?? []).length;
    const bare = (text.match(/(?<!\r)\n/g) ?? []).length;
    if (crlf && bare) found.mixed.push(`${file} (${crlf} CRLF, ${bare} LF)`);
    else if (crlf) found.crlf.push(file);
    else if (bare) found.lf.push(file);
  }
  console.log(`::group::Line endings: ${label}`);
  console.log(`CRLF ${found.crlf.length}, LF ${found.lf.length}, mixed ${found.mixed.length}`);
  console.log(`LF: ${found.lf.join(" ")}`);
  console.log(`mixed: ${found.mixed.join(" ")}`);
  console.log("::endgroup::");
}

const changed = (dir) =>
  spawnSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: dir, encoding: "utf8" })
    .stdout.split("\n")
    .filter(Boolean)
    .map((line) => line.slice(3));

async function devServer(label, dir) {
  const port = 3123;
  const command = pm === "npm" ? `npm run dev -- -p ${port}` : `pnpm run dev -p ${port}`;
  console.log(`::group::${label}`);
  console.log(`$ ${command}   (in ${dir})`);
  const child = spawn(command, { cwd: dir, env, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  let status = 0;
  let html = "";
  const until = Date.now() + 4 * 60_000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 3000));
    try {
      const response = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(60_000) });
      status = response.status;
      html = await response.text();
      break;
    } catch {
      if (child.exitCode !== null) break;
    }
  }
  const anchors = [...new Set([...html.matchAll(/data-ds-anchor="([^"]*)"/g)].map((m) => m[1]))];
  console.log(`GET / → ${status}`);
  console.log(`call-site anchors in the page (${anchors.length}): ${anchors.join(" | ")}`);
  // The loader swaps a client import to its Adapter: the Adapter is then in what Next compiled.
  const compiled = grep(path.join(dir, ".next"), "adapters/ds/");
  console.log(`compiled files naming adapters/ds/: ${compiled.length} ${compiled.slice(0, 5).join(" ")}`);
  spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
  await new Promise((r) => setTimeout(r, 3000));
  console.log(log);
  console.log("::endgroup::");
  results.push([label, status === 200 ? 0 : 1]);
  results.push([`${label}: anchors on the page`, anchors.length > 0 ? 0 : 1]);
  results.push([`${label}: an Adapter compiled in`, compiled.length > 0 ? 0 : 1]);
}

function grep(dir, needle, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) grep(full, needle, found);
    else if (entry.name.endsWith(".js") && readFileSync(full, "utf8").includes(needle)) found.push(path.relative(dir, full));
  }
  return found;
}

const dlx = pm === "npm" ? "npx --yes" : "pnpm dlx";
const frozen = pm === "npm" ? "npm ci" : "pnpm install --frozen-lockfile";
const exec = pm === "npm" ? "npm exec --no -- loupe" : "pnpm exec loupe";
const runner = `node "${path.join(loupeRepo, "plugins", "loupe", "scripts", "loupe.mjs")}"`;
const lockfileScript = `node "${path.join(loupeRepo, "plugins", "loupe", "scripts", "lockfile.mjs")}"`;

run("Versions", "git --version && node --version && npm --version && pnpm --version && where npm pnpm git node", base);
run("create-next-app", `${dlx} create-next-app@16 app --ts --eslint --tailwind --app --no-src-dir --import-alias "@/*" --use-${pm} --yes`, base);
run("shadcn init", `${dlx} shadcn@4.24.1 init -d`, app);
run("shadcn add", `${dlx} shadcn@4.24.1 add button card --yes`, app);
writeFileSync(
  path.join(app, "app", "demo.tsx"),
  '"use client";\n\nimport { Button } from "@/components/ui/button";\n\nexport function Demo() {\n  return <Button variant="outline">Press</Button>;\n}\n',
);
writeFileSync(
  path.join(app, "app", "page.tsx"),
  'import { Card, CardContent } from "@/components/ui/card";\nimport { Demo } from "./demo";\n\nexport default function Page() {\n  return (\n    <main>\n      <Card>\n        <CardContent>\n          <Demo />\n        </CardContent>\n      </Card>\n    </main>\n  );\n}\n',
);
run("commit the app", 'git init -b main && git add -A && git commit -q -m app', app);
run("clone, as a designer gets it", `git clone -q "${app}" "${clone}"`, base);
lineEndings("the clone", clone);
run("install the app", frozen, clone);
run("next build before Loupe", `${pm} run build`, clone);
run("git status before Loupe", "git status --porcelain --untracked-files=all", clone);

// The first run of the CLI, as its README gives it.
let loupe;
if (pm === "npm") {
  const temp = path.join(base, "release");
  mkdirSync(temp, { recursive: true });
  run("fetch the release", `npm install --ignore-scripts @danarocha/loupe@${VERSION}`, temp);
  loupe = `"${path.join(temp, "node_modules", ".bin", "loupe")}"`;
} else loupe = `pnpm dlx @danarocha/loupe@${VERSION}`;
const check = run("CLI: check", `${loupe} check --json`, clone);
// The designer's path: the plugin's runner, before the app has a copy.
run("plugin runner: check before the install", `${runner} --pinned check`, clone);
let keys = "";
try {
  const result = JSON.parse(check.stdout);
  keys = result.questions.find((q) => q.id === "untested")?.options.map((o) => o.value).join(",") ?? "";
} catch {
  console.log("check printed no Result");
}
run("CLI: init", `${loupe} init --app . ${keys ? `--accept-untested ${keys}` : ""} --json`, clone);
lineEndings("what init changed or wrote", clone, changed(clone));
run("install after init", pm === "npm" ? "npm install" : "pnpm install --no-frozen-lockfile", clone);
run("plugin: lockfile report", `${lockfileScript} report --base HEAD`, clone);
run("doctor", `${exec} doctor`, clone);
run("plugin runner: doctor", `${runner} doctor`, clone);
run("generate --check", `${exec} generate --check`, clone);
await devServer("next dev", clone);
run("next build with Loupe", `${pm} run build`, clone);
run("doctor --build", `${exec} doctor --build`, clone);
run("git status after the install", "git status --porcelain --untracked-files=all", clone);

// A teammate's checkout of the committed install: every file, Loupe's generated ones too, as Git writes it on Windows.
run("commit the install", "git add -A && git commit -q -m loupe", clone);
run("clone, as a teammate gets it", `git clone -q "${clone}" "${mate}"`, base);
lineEndings("the teammate's clone", mate);
run("teammate: install", frozen, mate);
run("teammate: generate --check", `${exec} generate --check`, mate);
run("teammate: doctor", `${exec} doctor`, mate);
run("teammate: generate", `${exec} generate`, mate);
run("teammate: init again", `${exec} init`, mate);
run("teammate: git status", "git status --porcelain --untracked-files=all && git diff --stat", mate);
run("teammate: remove", `${exec} remove --allow-dirty`, mate);
run("teammate: git status after remove", "git status --porcelain --untracked-files=all && git diff HEAD~1 --stat", mate);

// The branch's CLI from the start: it installs, then a teammate's CRLF clone checks and removes.
const branch = `node "${path.join(loupeRepo, "packages", "loupe", "dist", "bin.js")}"`;
const own = path.join(base, "branch");
const mate2 = path.join(base, "branch-teammate");
run("branch CLI: clone the app", `git clone -q "${app}" "${own}"`, base);
run("branch CLI: install the app", frozen, own);
run("branch CLI: init", `${branch} init --app . ${keys ? `--accept-untested ${keys}` : ""} --json`, own);
run("branch CLI: install after init", pm === "npm" ? "npm install" : "pnpm install --no-frozen-lockfile", own);
run("branch CLI: commit", "git add -A && git commit -q -m loupe", own);
run("branch CLI: teammate's clone", `git clone -q "${own}" "${mate2}"`, base);
lineEndings("branch CLI: teammate's clone", mate2);
run("branch CLI: teammate install", frozen, mate2);
run("branch CLI: teammate generate --check", `${branch} generate --check`, mate2);
run("branch CLI: teammate doctor", `${branch} doctor`, mate2);
run("branch CLI: teammate init again", `${branch} init`, mate2);
run("branch CLI: teammate git status", "git status --porcelain --untracked-files=all && git diff --stat", mate2);
run("branch CLI: an uncommitted edit stops remove", `echo // unsaved>> next.config.ts && ${branch} remove`, mate2);
run("branch CLI: restore the edit", "git checkout -- next.config.ts", mate2);
run("branch CLI: remove", `${branch} remove`, mate2);
run("branch CLI: git status after remove", "git status --porcelain --untracked-files=all && git diff HEAD~1 --stat", mate2);

run("remove", `${exec} remove`, clone);
run("git status after remove", "git status --porcelain --untracked-files=all", clone);
run("against the app before Loupe", "git diff HEAD~1 --stat && git diff HEAD~1 -- . \":(exclude)package-lock.json\" \":(exclude)pnpm-lock.yaml\"", clone);
lineEndings("after remove", clone);
run("next build after remove", `${pm} run build`, clone);

console.log("\nStep | exit");
for (const [label, status] of results) console.log(`${status === 0 ? "ok  " : "FAIL"} ${label}: ${status}`);
process.exitCode = results.some(([, status]) => status !== 0) ? 1 : 0;

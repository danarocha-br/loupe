// The types Next writes into `.next` once `next dev`, `next build` or `next typegen` has run. A fresh clone has none of
// them, so `generate` must write the same bytes with and without them. Next's own files here: `next typegen` writes them.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type Files, makeRepo, singleApp } from "../compat/repo.fixture.js";
import type { ComponentExport, ModuleMeta } from "../meta/types.js";
import { runGenerate } from "./command.js";

const here = path.dirname(fileURLToPath(import.meta.url));
/** Where the app's dependencies are: Next, React and their types. */
const dependencies = path.resolve(here, "../../../../fixture/app/node_modules");
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");

const app: Files = {
  "package.json": { name: "shop", private: true },
  "tsconfig.json": {
    compilerOptions: {
      lib: ["DOM", "DOM.Iterable", "ESNext"],
      jsx: "react-jsx",
      strict: true,
      noEmit: true,
      allowJs: true,
      skipLibCheck: true,
      esModuleInterop: true,
      resolveJsonModule: true,
      isolatedModules: true,
      incremental: true,
      module: "esnext",
      moduleResolution: "bundler",
      plugins: [{ name: "next" }],
      paths: { "@/*": ["./*"] },
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
    exclude: ["node_modules"],
  },
  // With typed routes Next writes `link.d.ts` too, which declares `next/link` and `Route` again.
  "next.config.ts": 'import type { NextConfig } from "next";\n\nconst config: NextConfig = { typedRoutes: true };\n\nexport default config;\n',
  // As `create-next-app@16` writes it.
  "app/layout.tsx":
    'export default function RootLayout({ children }: LayoutProps<"/">) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n',
  "app/page.tsx": "export default function Home() {\n  return <main />;\n}\n",
  // Two slots, one with a page and one with a default alone, beside a private folder that is none.
  "app/(shell)/dashboard/layout.tsx":
    'export default function Layout({ children, team, feed }: LayoutProps<"/dashboard">) {\n  return <>{children}{team}{feed}</>;\n}\n',
  "app/(shell)/dashboard/page.tsx": "export default function Page() {\n  return null;\n}\n",
  "app/(shell)/dashboard/@team/members/page.tsx": "export default function Page() {\n  return null;\n}\n",
  "app/(shell)/dashboard/@feed/default.tsx": "export default function Default() {\n  return null;\n}\n",
  "app/(shell)/dashboard/_parts/@draft/page.tsx": "export default function Page() {\n  return null;\n}\n",
  "app/blog/[slug]/page.tsx": [
    'import { Post } from "./post";',
    "",
    'export default async function Page(props: PageProps<"/blog/[slug]">) {',
    "  return <Post {...props} />;",
    "}",
    "",
  ].join("\n"),
  // Named components: the Toolbar reads their props, and an Adapter carries them.
  "app/blog/[slug]/post.tsx": [
    '"use client";',
    "",
    'export function Post({ tone }: PageProps<"/blog/[slug]"> & { tone?: "info" | "warn" }) {',
    "  return <article data-tone={tone} />;",
    "}",
    "",
  ].join("\n"),
  // Props read out of a route's params, which are the route's own.
  "app/docs/[lang]/[...path]/page.tsx": "export default function Page() {\n  return null;\n}\n",
  "app/docs/[lang]/[...path]/crumbs.tsx":
    '"use client";\n\nexport function Crumbs({ lang }: Awaited<PageProps<"/docs/[lang]/[...path]">["params"]>) {\n  return <nav lang={lang} />;\n}\n',
  // The type of an imported image comes from `next-env.d.ts`, which Next writes with `.next`.
  "components/logo.tsx":
    '"use client";\n\nimport mark from "../mark.png";\n\nexport function Logo({ src = mark }: { src?: typeof mark }) {\n  return <img src={src.src} alt="" />;\n}\n',
  "mark.png": "",
  "app/frame.tsx": '"use client";\n\nexport function Frame({ children }: LayoutProps<"/">) {\n  return <div>{children}</div>;\n}\n',
  "components/nav-link.tsx": [
    '"use client";',
    "",
    'import type { Route } from "next";',
    'import Link, { type LinkProps } from "next/link";',
    "",
    'export function NavLink({ active, to }: Pick<LinkProps<string>, "href"> & { active?: boolean; to: Route }) {',
    "  return <Link href={to} data-active={active} />;",
    "}",
    "",
  ].join("\n"),
};

const button = '"use client";\n\nexport function Button(props: { variant?: "default" | "ghost" }) {\n  return <button data-variant={props.variant} />;\n}\n';

const at = (dir: string, files: Files): Files => Object.fromEntries(Object.entries(files).map(([file, content]) => [`${dir}/${file}`, content]));

type Install = { root: string; appDir: string; generate: () => ReturnType<typeof runGenerate>; meta: (file: string, name: string) => ComponentExport };

function install(files: Files, appDir: string, out: string, designSystem: string, specifier: string): Install {
  const root = makeRepo({ ".git/HEAD": "", ...files }, {});
  symlinkSync(dependencies, path.join(root, appDir, "node_modules"));
  return {
    root,
    appDir: path.join(root, appDir),
    generate: () => runGenerate({ root, out, designSystem, app: appDir || ".", specifier, check: false, verbose: false }, root),
    meta: (file, name) => {
      const module = JSON.parse(readFileSync(path.join(root, out, "meta/app", `${file}.json`), "utf8")) as ModuleMeta;
      return module.exports[name] as ComponentExport;
    },
  };
}

/** The real dependencies are linked in instead of the fixture's stand-ins. */
const withoutDependencies = (files: Files): Files => Object.fromEntries(Object.entries(files).filter(([file]) => !file.startsWith("node_modules/")));

const single = (files: Files = {}) =>
  install({ ...withoutDependencies(singleApp("npm")), ...app, ...files }, "", "loupe", "components/ui", "@/loupe");
const workspace = (files: Files = {}) =>
  install(
    {
      "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\n",
      ...at("apps/web", { ...app, ...files }),
      "packages/ui/package.json": { name: "@repo/ui" },
      "packages/ui/tsconfig.json": { compilerOptions: { jsx: "react-jsx" } },
      "packages/ui/components/button.tsx": button,
      "packages/loupe/package.json": { name: "@repo/loupe" },
    },
    "apps/web",
    "packages/loupe",
    "packages/ui",
    "@repo/loupe",
  );

const typegen = (dir: string) => execFileSync(process.execPath, [next, "typegen"], { cwd: dir, encoding: "utf8", stdio: "pipe", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });

const object = { editable: false, from: "repo", reason: "OBJECT" };
const content = { editable: false, from: "repo", reason: "CONTENT" };
const text = { editable: true, from: "repo", kind: "text" };

describe.each([
  ["a single app", single],
  ["a workspace app", workspace],
])("loupe generate on %s, before and after next typegen", (_, make) => {
  it("writes the same bytes, with the props Next's route types give", () => {
    const { appDir, generate, meta } = make();
    expect(generate().ok).toBe(true);

    expect(meta("app/layout.tsx", "default").props).toEqual({ children: text, params: object });
    expect(meta("app/(shell)/dashboard/layout.tsx", "default").props).toEqual({ children: text, feed: content, params: object, team: content });
    expect(meta("app/blog/[slug]/page.tsx", "default").props).toEqual({ params: object, searchParams: object });
    expect(Object.keys(meta("app/blog/[slug]/post.tsx", "Post").props)).toEqual(["params", "searchParams", "tone"]);
    // Next declares `href` in `.next` too, and a prop Next's package declares isn't listed.
    expect(Object.keys(meta("components/nav-link.tsx", "NavLink").props)).toEqual(["active", "to"]);
    expect(meta("app/frame.tsx", "Frame").props).toEqual({ children: text, params: object });

    expect(meta("app/docs/[lang]/[...path]/crumbs.tsx", "Crumbs").props).toEqual({ lang: { editable: false, from: "repo", reason: "OPEN TEXT" }, path: object });
    expect(meta("components/logo.tsx", "Logo").props).toMatchObject({ src: object });

    typegen(appDir);
    expect(existsSync(path.join(appDir, "next-env.d.ts"))).toBe(true);
    expect(existsSync(path.join(appDir, ".next/types/routes.d.ts"))).toBe(true);
    expect(existsSync(path.join(appDir, ".next/types/link.d.ts"))).toBe(true);
    expect(generate().changes).toEqual([]);
  });
});

describe("the route types generate reads", () => {
  it("follow the app's folders, not the routes a stale .next was written for", () => {
    const { appDir, generate, meta } = single();
    typegen(appDir);
    generate();
    const page = "export default function Page() {\n  return null;\n}\n";
    mkdirSync(path.join(appDir, "app/(shell)/dashboard/@chart"));
    writeFileSync(path.join(appDir, "app/(shell)/dashboard/@chart/page.tsx"), page);
    generate();
    expect(Object.keys(meta("app/(shell)/dashboard/layout.tsx", "default").props)).toEqual(["chart", "children", "feed", "params", "team"]);
    typegen(appDir);
    expect(generate().changes).toEqual([]);
  });

  it.each([
    ["a script", 'type LayoutProps<T extends string> = { route: T; mode: "a" | "b" };\n'],
    ["a module", 'export {};\n\ndeclare global {\n  type LayoutProps<T extends string> = { route: T; mode: "a" | "b" };\n}\n'],
  ])("leave the app its own global LayoutProps, declared in %s", (_, text) => {
    const { generate, meta } = single({ "types/globals.d.ts": text });
    generate();
    expect(Object.keys(meta("app/frame.tsx", "Frame").props)).toEqual(["mode", "route"]);
    expect(Object.keys(meta("app/blog/[slug]/page.tsx", "default").props)).toEqual(["params", "searchParams"]);
  });

  it("find a slot whose page ends in one of the app's own pageExtensions", () => {
    const { generate, meta } = single({
      "next.config.ts":
        'import type { NextConfig } from "next";\n\nconst config: NextConfig = { typedRoutes: true, pageExtensions: ["tsx", "ts", "jsx", "js", "page.tsx"] };\n\nexport default config;\n',
      "app/(shell)/dashboard/@notes/default.page.tsx": "export default function Default() {\n  return null;\n}\n",
    });
    generate();
    expect(Object.keys(meta("app/(shell)/dashboard/layout.tsx", "default").props)).toEqual(["children", "feed", "notes", "params", "team"]);
  });

  it("read a root param's type from next/root-params, without .next", () => {
    const { appDir, generate, meta } = single({
      "app/layout.tsx": null,
      "app/(shell)/dashboard/layout.tsx": null,
      "app/[locale]/layout.tsx":
        'export default function RootLayout({ children }: LayoutProps<"/[locale]">) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n',
      "app/[locale]/page.tsx": "export default function Home() {\n  return <main />;\n}\n",
      "components/locale-label.tsx": [
        'import { locale } from "next/root-params";',
        "",
        "export async function LocaleLabel({ value }: { value: Awaited<ReturnType<typeof locale>> }) {",
        "  return <span>{value}</span>;",
        "}",
        "",
      ].join("\n"),
    });
    generate();
    expect(meta("components/locale-label.tsx", "LocaleLabel").props).toEqual({
      value: { editable: false, from: "repo", reason: "OPEN TEXT" },
    });
    typegen(appDir);
    expect(existsSync(path.join(appDir, ".next/types/root-params.d.ts"))).toBe(true);
    expect(generate().changes).toEqual([]);
  });

  it("count a parallel slot that holds only a metadata file", () => {
    const { appDir, generate, meta } = single({
      "app/inbox/layout.tsx":
        'export default function Layout({ children }: LayoutProps<"/inbox">) {\n  return children;\n}\n',
      "app/inbox/page.tsx": "export default function Page() {\n  return null;\n}\n",
      "app/inbox/@og/opengraph-image.tsx":
        'import { ImageResponse } from "next/og";\nexport default function Og() {\n  return new ImageResponse(<div>og</div>);\n}\n',
    });
    generate();
    expect(Object.keys(meta("app/inbox/layout.tsx", "default").props)).toEqual(["children", "og", "params"]);
    typegen(appDir);
    expect(generate().changes).toEqual([]);
  });

  it("leave out a slot whose only page is .mdx when the app has not enabled MDX", () => {
    const { appDir, generate, meta } = single({
      "app/inbox/layout.tsx":
        'export default function Layout({ children }: LayoutProps<"/inbox">) {\n  return children;\n}\n',
      "app/inbox/page.tsx": "export default function Page() {\n  return null;\n}\n",
      "app/inbox/@notes/page.mdx": "# Notes\n",
    });
    generate();
    expect(Object.keys(meta("app/inbox/layout.tsx", "default").props)).toEqual(["children", "params"]);
    typegen(appDir);
    expect(generate().changes).toEqual([]);
  });

  it("leave the repo its own types, in a file that begins much like one of Next's", () => {
    const { generate, meta } = single({
      "types/globals.d.ts": '// Type definitions for Next.js pages of this app\ntype Tone = "info" | "warn";\n',
      "components/note.tsx": '"use client";\n\nexport function Note({ tone }: { tone?: Tone }) {\n  return <p data-tone={tone} />;\n}\n',
    });
    generate();
    expect(meta("components/note.tsx", "Note").props).toMatchObject({ tone: { editable: true, options: ["info", "warn"] } });
  });
});

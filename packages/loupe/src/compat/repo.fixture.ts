import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { afterAll } from "vitest";
import { BOM } from "../bom.js";
import { run } from "../cli.js";
import type { BuildRunner } from "../doctor/build.js";
import { parseDoctorArgs, runDoctor } from "../doctor/command.js";
import { parseInitArgs, runInit } from "../init/command.js";
import { fileHash, sha256 } from "../init/syntax.js";
import { version } from "../version.js";
import { posix } from "../../test/any-system.mjs";

export type Files = Record<string, string | object | null>;

/** Every directory made below, removed once the test file that imported this one has run. */
const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

// A pnpm workspace shaped like orbix-ai: one App Router app on Next 16.3 that
// depends on a shadcn-on-Base-UI design system kept as a workspace package.
export const supportedRepo: Files = {
  "package.json": { name: "root", private: true },
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\n",
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: "next dev -p 3000" },
    dependencies: { next: "16.3.6", "@repo/design-system": "workspace:*" },
  },
  "apps/web/tsconfig.json": {},
  "apps/web/app/page.tsx":
    'import { Button } from "@repo/design-system/components/ui/button";\n',
  "apps/web/node_modules/next/package.json": { name: "next", version: "16.3.6" },
  "apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js":
    'exports.version = "19.3.0-canary-cbb046ab-20260731";\n',
  "packages/design-system/package.json": {
    name: "@repo/design-system",
    dependencies: { "@base-ui/react": "^1.6.0", "class-variance-authority": "^0.7.1" },
  },
  "packages/design-system/components.json": {
    aliases: { ui: "@repo/design-system/components/ui" },
  },
  "packages/design-system/tsconfig.json": {},
  "packages/design-system/components/ui/button.tsx": "export function Button() {}\n",
};

/** Writes `files` over `base` into a fresh temp dir. `null` deletes a path from `base`. */
export function makeRepo(files: Files = {}, base: Files = supportedRepo): string {
  const root = mkdtempSync(join(tmpdir(), "loupe-compat-"));
  temps.push(root);
  for (const [path, content] of Object.entries({ ...base, ...files })) {
    if (content === null) continue;
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, fileText(content));
  }
  return root;
}

/** A file's text: a string as it is, anything else as JSON. */
function fileText(content: string | object): string {
  return typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`;
}

export { BOM };

/** `content` as `makeRepo` writes it, saved with a byte order mark, as Visual Studio and Notepad save a file. */
export function withBom(content: string | object): string {
  return `${BOM}${fileText(content)}`;
}

function savedWithBom(repo: Files, paths: RegExp): Files {
  return Object.fromEntries(Object.entries(repo).map(([path, content]) => [path, content !== null && paths.test(path) ? withBom(content) : content]));
}

/** `repo` with every JSON file in it saved with a byte order mark: its `.json` and `.jsonc` files, wherever they are. */
export function jsonSavedWithBom(repo: Files): Files {
  return savedWithBom(repo, /\.jsonc?$/);
}

/** `repo` with its pnpm workspace file, Next config and root layout saved with a byte order mark: what a person owns that isn't JSON. */
export function sourcesSavedWithBom(repo: Files): Files {
  return savedWithBom(repo, /(^|\/)(pnpm-workspace\.yaml|next\.config\.(ts|mts|js|mjs)|app\/layout\.tsx)$/);
}

/**
 * Runs git in a test repo with a fixed identity and no background maintenance:
 * auto gc and maintenance write lock files under `.git` while a test reads the tree.
 */
export function git(root: string, ...args: string[]): string {
  const config = ["user.name=t", "user.email=t@t", "gc.auto=0", "maintenance.auto=false"];
  return execFileSync("git", [...config.flatMap((c) => ["-c", c]), ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Every file under `root` by its path with `/`, with its contents, and every link with where it leads, to prove a run wrote nothing. Skips `.git`. */
export function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory() && entry.name === ".git") continue;
      if (entry.isSymbolicLink()) out[posix(relative(root, full))] = `-> ${readlinkSync(full)}`;
      else if (entry.isDirectory()) walk(full);
      else out[posix(relative(root, full))] = readFileSync(full, "utf8");
    }
  };
  walk(root);
  return out;
}

// ── An app to install Loupe into, and what an install leaves behind ─────────

/** Written out on purpose rather than imported: the ledger's location is documented, so a move should fail a test. */
export const LEDGER = "packages/loupe/loupe.ledger.json";

const layout = `import type { ReactNode } from "react";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
`;

export const nextConfig = `import type { NextConfig } from "next";

const nextConfig: NextConfig = {};

export default nextConfig;
`;

export const biome = `{
  "files": {
    "includes": [
      "**/*",
      // Generated.
      "!dist"
    ]
  }
}
`;

/** `supportedRepo` as a person has it before `loupe init`: the four touch points exist and nothing is installed. */
export const installable: Files = {
  ...supportedRepo,
  ".gitignore": "node_modules\n.next\n*.log\n",
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: "next dev -p 3000" },
    dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6", react: "19.2.4" },
    devDependencies: { typescript: "^5.9.3" },
  },
  "apps/web/tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true } },
  "apps/web/next.config.ts": nextConfig,
  "apps/web/app/layout.tsx": layout,
  "packages/design-system/tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true } },
  "packages/design-system/components/ui/button.tsx":
    'export function Button(props: { variant?: "default" | "ghost" }) {\n  return <button data-variant={props.variant} />;\n}\n',
  "biome.jsonc": biome,
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
};

// ── One repo per Setup: each a whole repo, for `makeRepo({}, <repo>)` ───────
// `installable` is the first of them: the Setup Loupe supports today.

// The shared tsconfigs of shadcn's template, `packages/typescript-config`, which pnpm links into each package's node_modules.
const tsconfigBase = {
  compilerOptions: {
    declaration: true,
    declarationMap: true,
    esModuleInterop: true,
    incremental: false,
    isolatedModules: true,
    lib: ["es2022", "DOM", "DOM.Iterable"],
    module: "NodeNext",
    moduleDetection: "force",
    moduleResolution: "NodeNext",
    noUncheckedIndexedAccess: true,
    resolveJsonModule: true,
    skipLibCheck: true,
    strict: true,
    target: "ES2022",
  },
};
const tsconfigNext = {
  extends: "./base.json",
  compilerOptions: { plugins: [{ name: "next" }], module: "ESNext", moduleResolution: "Bundler", allowJs: true, jsx: "preserve", noEmit: true },
};
const tsconfigLibrary = { extends: "./base.json", compilerOptions: { jsx: "react-jsx" } };
const typescriptConfig = (at: string): Files => ({
  [`${at}/package.json`]: { name: "@workspace/typescript-config", version: "0.0.0", private: true },
  [`${at}/base.json`]: tsconfigBase,
  [`${at}/nextjs.json`]: tsconfigNext,
  [`${at}/react-library.json`]: tsconfigLibrary,
});
const shadcnAliases = (components: string) => ({
  components,
  hooks: components === "@/components" ? "@/hooks" : "@workspace/ui/hooks",
  lib: components === "@/components" ? "@/lib" : "@workspace/ui/lib",
  utils: "@workspace/ui/lib/utils",
  ui: "@workspace/ui/components",
});

/**
 * shadcn's own monorepo template, which `shadcn init --monorepo` copies: github.com/shadcn-ui/ui,
 * `templates/next-monorepo`, read at 1674007 (2026-12-17). The components are in `packages/ui/src/components`,
 * reached through `exports` and the app's tsconfig `paths`, and `aliases.ui` is an import specifier. Ours, beside
 * the template: Next.js 16.3.6 where it pins 16.5.1; the Base UI style (`base-nova`) where its default is Radix
 * (`radix-nova`), with Base UI among the design system's dependencies; the button `init` adds, as a plain
 * component (`"use client"`, a union prop) since no `node_modules` holds its imports' types here; the theme
 * provider without its `d` hotkey; and no ESLint or Prettier config. So the one thing it adds to `installable`
 * is where its components are.
 */
export const shadcnTemplateRepo: Files = {
  ...installable,
  "package.json": {
    name: "next-monorepo",
    version: "0.0.1",
    private: true,
    scripts: { build: "turbo build", dev: "turbo dev", lint: "turbo lint", format: "turbo format", typecheck: "turbo typecheck" },
    devDependencies: {
      "@workspace/eslint-config": "workspace:*",
      "@workspace/typescript-config": "workspace:*",
      prettier: "^3.10.3",
      "prettier-plugin-tailwindcss": "^0.8.1",
      turbo: "^2.11.14",
      typescript: "^5",
    },
    packageManager: "pnpm@11.25.0",
    engines: { node: ">=20.9.0" },
  },
  "pnpm-workspace.yaml":
    'packages:\n  - "apps/*"\n  - "packages/*"\n\nallowBuilds:\n  esbuild: true\n  sharp: true\n  unrs-resolver: true\n  msw: false\n',
  "tsconfig.json": { extends: "@workspace/typescript-config/base.json" },
  "biome.jsonc": null,
  "apps/web/package.json": {
    name: "web",
    version: "0.0.1",
    type: "module",
    private: true,
    scripts: { dev: "next dev", build: "next build", start: "next start", lint: "eslint", typecheck: "tsc --noEmit" },
    dependencies: { "@workspace/ui": "workspace:*", next: "16.3.6", "next-themes": "^0.4.6", react: "19.3.1", "react-dom": "19.3.1" },
    devDependencies: {
      "@tailwindcss/postcss": "^4",
      "@types/node": "^20",
      "@types/react": "^19",
      "@types/react-dom": "^19",
      "@workspace/eslint-config": "workspace:^",
      "@workspace/typescript-config": "workspace:*",
      eslint: "^10",
      typescript: "^5",
    },
  },
  "apps/web/tsconfig.json": {
    extends: "@workspace/typescript-config/nextjs.json",
    compilerOptions: {
      paths: { "@/*": ["./*"], "@workspace/ui/*": ["../../packages/ui/src/*"] },
      plugins: [{ name: "next" }],
    },
    include: ["next-env.d.ts", "next.config.ts", "**/*.ts", "**/*.tsx", "**/*.mts", ".next/types/**/*.ts", ".next/dev/types/**/*.ts"],
    exclude: ["node_modules"],
  },
  "apps/web/components.json": {
    style: "base-nova",
    rsc: true,
    tsx: true,
    tailwind: { config: "", css: "../../packages/ui/src/styles/globals.css", baseColor: "neutral", cssVariables: true },
    iconLibrary: "lucide",
    aliases: shadcnAliases("@/components"),
  },
  "apps/web/next.config.ts": `import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui"],
}

export default nextConfig
`,
  "apps/web/app/layout.tsx": `import { Geist, Geist_Mono } from "next/font/google"

import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={\`\${fontSans.variable} \${fontMono.variable} font-sans antialiased\`}
    >
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
`,
  "apps/web/app/page.tsx": `import { Button } from "@workspace/ui/components/button"

export default function Page() {
  return (
    <div className="flex min-h-svh p-6">
      <div className="flex max-w-md min-w-0 flex-col gap-4 text-sm leading-loose">
        <div>
          <h1 className="font-medium">Project ready!</h1>
          <p>You may now add components and start building.</p>
          <p>We&apos;ve already added the button component for you.</p>
          <Button className="mt-2">Button</Button>
        </div>
      </div>
    </div>
  )
}
`,
  "apps/web/components/theme-provider.tsx": `"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange {...props}>
      {children}
    </NextThemesProvider>
  )
}

export { ThemeProvider }
`,
  ...typescriptConfig("packages/typescript-config"),
  ...typescriptConfig("apps/web/node_modules/@workspace/typescript-config"),
  ...typescriptConfig("packages/ui/node_modules/@workspace/typescript-config"),
  "packages/design-system/package.json": null,
  "packages/design-system/components.json": null,
  "packages/design-system/tsconfig.json": null,
  "packages/design-system/components/ui/button.tsx": null,
  "packages/ui/package.json": {
    name: "@workspace/ui",
    version: "0.0.0",
    type: "module",
    private: true,
    scripts: { lint: "eslint", typecheck: "tsc --noEmit" },
    dependencies: {
      "@base-ui/react": "^1.6.0",
      "class-variance-authority": "^0.7.1",
      "next-themes": "^0.4.6",
      react: "19.3.1",
      "react-dom": "19.3.1",
      zod: "^4.6.7",
    },
    devDependencies: { "@workspace/typescript-config": "workspace:*", tailwindcss: "^4", typescript: "^5" },
    exports: {
      "./globals.css": "./src/styles/globals.css",
      "./postcss.config": "./postcss.config.mjs",
      "./lib/*": "./src/lib/*.ts",
      "./components/*": "./src/components/*.tsx",
      "./hooks/*": "./src/hooks/*.ts",
    },
  },
  "packages/ui/components.json": {
    style: "base-nova",
    rsc: true,
    tsx: true,
    tailwind: { config: "", css: "src/styles/globals.css", baseColor: "neutral", cssVariables: true },
    iconLibrary: "lucide",
    aliases: shadcnAliases("@workspace/ui/components"),
  },
  "packages/ui/tsconfig.json": {
    extends: "@workspace/typescript-config/react-library.json",
    compilerOptions: { paths: { "@workspace/ui/*": ["./src/*"] } },
    include: ["."],
    exclude: ["node_modules", "dist"],
  },
  "packages/ui/src/components/button.tsx": `"use client"\n\n${installable["packages/design-system/components/ui/button.tsx"]}`,
  "packages/ui/src/lib/utils.ts": "export function cn() {}\n",
  "packages/ui/src/styles/globals.css": "",
};

/**
 * The design system moved to the workspace root, which pnpm counts as a package, its components in `folder` there.
 * Files to write over `supportedRepo` or `installable`.
 */
export function rootDesignSystem(folder = "components"): Files {
  return {
    "package.json": { name: "@repo/design-system", private: true, dependencies: { "@base-ui/react": "^1.6.0" } },
    "components.json": { aliases: { ui: `@repo/design-system/${folder}/ui` } },
    "tsconfig.json": {},
    [`${folder}/ui/button.tsx`]: "export function Button() {}\n",
    "packages/design-system/package.json": null,
    "packages/design-system/components.json": null,
    "packages/design-system/tsconfig.json": null,
    "packages/design-system/components/ui/button.tsx": null,
  };
}

/** A cva design system with no `components.json`, shaped like this repo's `fixture/design-system`. */
export const cvaRepo: Files = {
  ...installable,
  "packages/design-system/components.json": null,
  "packages/design-system/tsconfig.json": {
    compilerOptions: { jsx: "preserve", strict: true, paths: { "@repo/design-system/*": ["./*"] } },
  },
  "packages/design-system/lib/utils.ts": "export function cn() {}\n",
};

export const radixRepo: Files = {
  ...installable,
  "packages/design-system/package.json": {
    name: "@repo/design-system",
    dependencies: { "radix-ui": "^1.4.0", "class-variance-authority": "^0.7.1" },
  },
};

export const mjsConfigRepo: Files = {
  ...installable,
  "apps/web/next.config.ts": null,
  "apps/web/next.config.mjs": "export default {};\n",
};

/** The app's routes, and so its root layout, under `src/app`. */
export const srcLayoutRepo: Files = {
  ...installable,
  "apps/web/app/layout.tsx": null,
  "apps/web/app/page.tsx": null,
  "apps/web/src/app/layout.tsx": layout,
  "apps/web/src/app/page.tsx": supportedRepo["apps/web/app/page.tsx"] ?? null,
};

export const noBiomeRepo: Files = { ...installable, "biome.jsonc": null };

/** Two App Router apps. Only `apps/web` imports the design system they both depend on. */
export const severalAppsRepo: Files = {
  ...installable,
  "apps/admin/package.json": {
    name: "admin",
    scripts: { dev: "next dev" },
    dependencies: { "@repo/design-system": "workspace:*", next: "16.3.6", react: "19.2.4" },
  },
  "apps/admin/tsconfig.json": {},
  "apps/admin/app/page.tsx": "export default function Page() {}\n",
  "apps/admin/node_modules/next/package.json": { name: "next", version: "16.3.6" },
};

/** One app, which is the whole repo: no workspace, so the root is where `.git` is. */
export const noWorkspaceRepo: Files = {
  ".git/HEAD": "ref: refs/heads/main\n",
  "package.json": {
    name: "shop",
    scripts: { dev: "next dev" },
    dependencies: { next: "16.3.6", react: "19.2.4" },
  },
  "tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true, paths: { "@/*": ["./*"] } } },
  "next.config.ts": nextConfig,
  "app/layout.tsx": layout,
  "app/page.tsx": 'import { Button } from "@/components/ui/button";\n',
  "components.json": { aliases: { components: "@/components", ui: "@/components/ui" } },
  "components/ui/button.tsx": "export function Button() {}\n",
  "node_modules/next/package.json": { name: "next", version: "16.3.6" },
};

/**
 * A pnpm workspace whose one app is the repo root itself, beside the design system in `packages/`: pnpm lists only the
 * latter. The app has a component of its own that `generate` adapts, a client one with an Editable prop.
 */
export const rootAppRepo: Files = {
  ...installable,
  "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
  "package.json": installable["apps/web/package.json"] ?? null,
  "tsconfig.json": installable["apps/web/tsconfig.json"] ?? null,
  "next.config.ts": nextConfig,
  "app/layout.tsx": layout,
  "app/page.tsx": `${supportedRepo["apps/web/app/page.tsx"]}import { RowMenu } from "../components/row-menu";\n`,
  "components/row-menu.tsx":
    '"use client";\n\nexport function RowMenu(props: { size?: "sm" | "lg" }) {\n  return <div data-size={props.size} />;\n}\n',
  "node_modules/next/package.json": { name: "next", version: "16.3.6" },
  "node_modules/next/dist/compiled/react/cjs/react.development.js":
    installable["apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js"] ?? null,
  "apps/web/package.json": null,
  "apps/web/tsconfig.json": null,
  "apps/web/next.config.ts": null,
  "apps/web/app/layout.tsx": null,
  "apps/web/app/page.tsx": null,
  "apps/web/node_modules/next/package.json": null,
  "apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js": null,
};

/** An app in a pnpm workspace that depends on no design system, and has no components of its own either. */
export const noDesignSystemRepo: Files = {
  ...installable,
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: "next dev -p 3000" },
    dependencies: { next: "16.3.6", react: "19.2.4" },
    devDependencies: { typescript: "^5.9.3" },
  },
  "apps/web/app/page.tsx": "export default function Page() {\n  return null;\n}\n",
  "packages/design-system/package.json": null,
  "packages/design-system/components.json": null,
  "packages/design-system/tsconfig.json": null,
  "packages/design-system/components/ui/button.tsx": null,
};

/**
 * What `shadcn init` leaves in an app, `at` its folder ("" for the root), as `ownComponentsRepo` says: its
 * `components.json`, the `@/*` alias shadcn asks for, a button, and beside the `ui` folder a component the app wrote.
 */
export function ownComponents(at: string): Files {
  const files: Files = {
    "components.json": {
      $schema: "https://ui.shadcn.com/schema.json",
      style: "base-nova",
      rsc: true,
      tsx: true,
      tailwind: { config: "", css: "app/globals.css", baseColor: "neutral", cssVariables: true, prefix: "" },
      iconLibrary: "lucide",
      aliases: { components: "@/components", utils: "@/lib/utils", ui: "@/components/ui", lib: "@/lib", hooks: "@/hooks" },
    },
    "components/ui/button.tsx": `"use client"\n\n${installable["packages/design-system/components/ui/button.tsx"]}`,
    "components/save-bar.tsx": `"use client"

import { Button } from "@/components/ui/button"

export function SaveBar(props: { tone?: "info" | "warn" }) {
  return (
    <div data-tone={props.tone}>
      <Button variant="ghost" />
    </div>
  )
}
`,
    "lib/utils.ts": "export function cn() {}\n",
    "app/page.tsx": `import { SaveBar } from "@/components/save-bar"
import { Button } from "@/components/ui/button"

export default function Page() {
  return (
    <>
      <Button variant="default" />
      <SaveBar tone="info" />
    </>
  )
}
`,
  };
  return Object.fromEntries(Object.entries(files).map(([file, content]) => [at === "" ? file : `${at}/${file}`, content]));
}

/**
 * An app in a pnpm workspace whose design system is its own `components/ui`: it depends on no package that is one.
 * Its `components.json` and folders are as `shadcn init` (4.24.1, `--defaults --base base`) left them in an app of
 * Turborepo's starter.
 */
export const ownComponentsRepo: Files = {
  ...noDesignSystemRepo,
  "apps/web/package.json": {
    name: "web",
    scripts: { dev: "next dev -p 3000" },
    dependencies: { "@base-ui/react": "^1.6.0", "class-variance-authority": "^0.7.1", next: "16.3.6", react: "19.2.4" },
    devDependencies: { typescript: "^5.9.3" },
  },
  "apps/web/tsconfig.json": { compilerOptions: { jsx: "preserve", strict: true, paths: { "@/*": ["./*"] } } },
  ...ownComponents("apps/web"),
};

/** Where a single app's install keeps its ledger (ADR 0017): written out, as `LEDGER` is. */
export const APP_LEDGER = "loupe/loupe.ledger.json";

/** What `create-next-app@16` writes: the body on one line, and a class name for each font. */
const templateLayout = `import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Create Next App",
  description: "Generated by create next app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={\`\${geistSans.variable} \${geistMono.variable} h-full antialiased\`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
`;

const templateNextConfig = `import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
`;

/**
 * A repo with no workspace, its one app at the root: the shape `create-next-app@16` (TypeScript, App Router, Tailwind 4,
 * the `@/*` alias) then `shadcn init` leave, on its own components. pnpm 11 writes a `pnpm-workspace.yaml` with settings
 * and no `packages`. `src`: the app's code under `src/`, where the config files stay at the root.
 */
export function singleApp(packageManager: "npm" | "pnpm", src = false): Files {
  const code: Files = {
    ...ownComponents(""),
    "app/globals.css": '@import "tailwindcss";\n',
    "app/layout.tsx": templateLayout,
  };
  const { "components.json": componentsJson, ...own } = code;
  const css = `${src ? "src/" : ""}app/globals.css`;
  return {
    "package.json": {
      name: "shop",
      version: "0.1.0",
      private: true,
      scripts: { dev: "next dev", build: "next build", start: "next start", lint: "eslint" },
      dependencies: {
        "@base-ui/react": "^1.6.0",
        "class-variance-authority": "^0.7.1",
        clsx: "^2.1.1",
        next: "16.3.6",
        react: "19.2.4",
        "react-dom": "19.2.4",
      },
      devDependencies: { "@tailwindcss/postcss": "^4", "@types/react": "^19", tailwindcss: "^4", typescript: "^5" },
    },
    ...(packageManager === "npm"
      ? { "package-lock.json": '{\n  "lockfileVersion": 3\n}\n' }
      : { "pnpm-lock.yaml": "lockfileVersion: '9.0'\n", "pnpm-workspace.yaml": "allowBuilds:\n  unrs-resolver: false\n" }),
    ".gitignore": "/node_modules\n/.next/\nnext-env.d.ts\n",
    "tsconfig.json": {
      compilerOptions: { jsx: "react-jsx", strict: true, plugins: [{ name: "next" }], paths: { "@/*": [src ? "./src/*" : "./*"] } },
      include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
      exclude: ["node_modules"],
    },
    "next.config.ts": templateNextConfig,
    "postcss.config.mjs": 'const config = {\n  plugins: {\n    "@tailwindcss/postcss": {},\n  },\n};\n\nexport default config;\n',
    "eslint.config.mjs": "export default [];\n",
    "components.json": { ...(componentsJson as object), tailwind: { config: "", css, baseColor: "neutral", cssVariables: true, prefix: "" } },
    ...Object.fromEntries(Object.entries(own).map(([file, content]) => [src ? `src/${file}` : file, content])),
    "node_modules/next/package.json": { name: "next", version: "16.3.6" },
    "node_modules/next/dist/compiled/react/cjs/react.development.js":
      installable["apps/web/node_modules/next/dist/compiled/react/cjs/react.development.js"] ?? null,
  };
}

/** The untested item a single app's `init` needs a yes to: its design system is its own components. */
export const SINGLE_YES = ["--accept-untested", "designSystem"];

/** What an install leaves in a single app after `init`: Loupe, at `at`. */
export function linkSingle(root: string, at: string = version): void {
  const dir = join(root, "node_modules/@danarocha/loupe");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "@danarocha/loupe", version: at }));
}

/** Apps no init records, each leaving the repo by how it's written. */
export const APPS_OUTSIDE = ["../elsewhere", "apps/web/../../..", "/elsewhere"];

/** What `init`, `remove` and `doctor` print for such an app, or for a touch point that names no file. */
export const NOT_INITS = `${LEDGER} isn't one loupe init wrote. Fix or restore it with git, then rerun.`;
/** What they print for an app recorded at a link that leads out. */
export const LINKED_OUT = `${LEDGER} records the app at apps/web, which leads out of the repo through a link. Loupe only edits files inside it. Put the app's folder back in the repo, then rerun.`;

/** Edits the ledger to record `app`, and commits it. */
export function recordApp(root: string, app: string): void {
  editLedger(root, (ledger) => {
    ledger.productLayer.app = app;
  });
  commit(root, "a ledger no init wrote");
}

/** Edits the ledger's root layout to record `file`, and commits it. */
export function recordTouchPointFile(root: string, file: unknown): void {
  editLedger(root, (ledger) => {
    for (const entry of ledger.touchPoints) if (entry.id === "root-layout") entry.file = file as string;
  });
  commit(root, "a ledger no init wrote");
}

/** Moves `apps/web` out of the repo and leaves a link to it, committed: a folder Loupe can read but git can't restore. */
export function linkAppOut(root: string): string {
  const outside = mkdtempSync(join(tmpdir(), "loupe-outside-"));
  temps.push(outside);
  cpSync(join(root, "apps/web"), outside, { recursive: true });
  rmSync(join(root, "apps/web"), { recursive: true });
  symlinkSync(outside, join(root, "apps/web"));
  commit(root, "link the app out");
  return outside;
}

/** A repo whose workspace lists an app beside it by a relative path, `app`, with `outside` that app's folder. */
export function siblingAppRepo(): { root: string; outside: string; app: string } {
  const outside = mkdtempSync(join(tmpdir(), "loupe-outside-"));
  temps.push(outside);
  const app = `../${basename(outside)}`;
  const root = committedRepo({ "pnpm-workspace.yaml": `packages:\n  - ${app}\n  - packages/*\n` });
  cpSync(join(root, "apps/web"), outside, { recursive: true });
  rmSync(join(root, "apps/web"), { recursive: true });
  commit(root, "move the app out");
  return { root, outside, app };
}

/** `makeRepo`, then `git init` and one commit, so the touch points start clean. */
export function committedRepo(files: Files = {}, base: Files = installable): string {
  const root = makeRepo(files, base);
  git(root, "init", "-q", "-b", "main");
  commit(root, "start");
  return root;
}

export function commit(root: string, message = "step"): void {
  git(root, "add", "-A");
  git(root, "commit", "-q", "--allow-empty", "-m", message);
}

/** The ledger as a test sees it: looser than `Ledger` in init/ledger.ts, because tests write ledgers it refuses. */
export type LedgerJson = {
  formatVersion?: number;
  touchPoints: { id: string; file: string; mode: string; sha256: string | null }[];
  files: { path: string; sha256: string }[];
  productLayer: { app: string; name: string; path: string };
  loupe?: { package: string; version: string };
  [key: string]: unknown;
};

/** Changes the ledger the way a person or an older Loupe could have left it. */
export function editLedger(root: string, change: (ledger: LedgerJson) => void): void {
  const file = join(root, LEDGER);
  const ledger = JSON.parse(readFileSync(file, "utf8")) as LedgerJson;
  change(ledger);
  writeFileSync(file, `${JSON.stringify(ledger, null, 2)}\n`);
}

type Copies = { app: string; layer: string };

/**
 * What `pnpm install` leaves behind after `init`: the app's copy of Loupe, its link to the Product layer, through which
 * the checker resolves what the app imports from it, and the Product layer's own copies.
 */
export function link(root: string, copies: Copies = { app: version, layer: version }, app = "apps/web"): void {
  const pkg = (dir: string, json: object) => {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "package.json"), JSON.stringify(json));
  };
  pkg(join(app, "node_modules/@danarocha/loupe"), { name: "@danarocha/loupe", version: copies.app });
  const layer = join(root, app, "node_modules/@repo/loupe");
  mkdirSync(dirname(layer), { recursive: true });
  rmSync(layer, { force: true });
  symlinkSync(join(root, "packages/loupe"), layer);
  pkg("packages/loupe/node_modules/@danarocha/loupe", { name: "@danarocha/loupe", version: copies.layer });
  for (const name of ["@repo/design-system", "next", "react"]) pkg(`packages/loupe/node_modules/${name}`, { name });
}

/** The person's half of an upgrade: the version bump in the app's package.json (pnpm install updates the lockfile too). */
export function bump(root: string, to: string): void {
  const file = join(root, "apps/web/package.json");
  const json = JSON.parse(readFileSync(file, "utf8"));
  json.devDependencies["@danarocha/loupe"] = to;
  writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
}

export type InstallOptions = {
  /** Written over `installable`, as `makeRepo` takes them; `null` deletes a path. */
  files?: Files;
  /** The untested items `loupe init` is given a yes to, as `--accept-untested` names them. */
  accept?: string;
  /** The Loupe version that runs `loupe init`; this build's by default. */
  at?: string;
  /**
   * Leaves the install as an older Loupe did: both packages in the app's "devDependencies", and a Product layer with
   * Loupe as a peer and no `exports`. "0.0.4" also records the package-json hash with the Loupe version in it.
   */
  older?: "0.1.0" | "0.0.4";
  /** Leaves what `pnpm install` leaves in node_modules, at the version that ran init. */
  link?: boolean;
};

/**
 * A committed repo with `loupe init` run on it and its writes committed too, as a person who just installed Loupe
 * has it. `start` is the commit before init. The lockfile is left as init found it; a test that needs
 * `pnpm install`'s changes to it makes them.
 */
export async function installedRepo(options: InstallOptions = {}): Promise<{ root: string; start: string }> {
  const root = committedRepo(options.files);
  const start = git(root, "rev-parse", "HEAD").trim();
  const init = await cli(root, ["init", ...(options.accept ? ["--accept-untested", options.accept] : [])], { version: options.at });
  if (init.code !== 0) throw new Error(`loupe init exited with ${init.code}:\n${init.text}`);
  if (options.older) asOlderInit(root, options.older);
  if (options.link) link(root, { app: options.at ?? version, layer: options.at ?? version });
  commit(root, "init");
  return { root, start };
}

/** Turns a fresh install into what the Loupe the ledger records left, as `older` wrote it. */
function asOlderInit(root: string, older: "0.1.0" | "0.0.4"): void {
  const app = "apps/web/package.json";
  const web = JSON.parse(readFileSync(join(root, app), "utf8"));
  const { "@repo/loupe": range, ...dependencies } = web.dependencies;
  const dev = Object.entries({ ...web.devDependencies, "@repo/loupe": range }).sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync(join(root, app), `${JSON.stringify({ ...web, dependencies, devDependencies: Object.fromEntries(dev) }, null, 2)}\n`);

  const layer = join(root, "packages/loupe");
  const { devDependencies, exports: _, ...pkg } = JSON.parse(readFileSync(join(layer, "package.json"), "utf8"));
  const peerDependencies = { ...devDependencies, ...pkg.peerDependencies };
  const files = {
    "package.json": `${JSON.stringify({ ...pkg, peerDependencies }, null, 2)}\n`,
    "next.js": `// ${pkg.description}
const path = require("node:path");
const loupe = require("@danarocha/loupe/next");

/** Wraps the app's Next config. Adds Loupe's loader under \`next dev\` only. */
exports.withLoupe = (config) =>
  loupe.withLoupe(config, { adaptList: path.join(__dirname, "adapt-list.json") });
`,
  };
  for (const [file, text] of Object.entries(files)) writeFileSync(join(layer, file), text);
  rmSync(join(layer, "mount-off.tsx"));
  editLedger(root, (ledger) => {
    const recorded = ledger.loupe?.version;
    if (recorded === undefined) throw new Error("the ledger records no Loupe version");
    const loupe = older === "0.0.4" ? ["@danarocha/loupe", recorded] : ["@danarocha/loupe"];
    for (const entry of ledger.touchPoints) if (entry.id === "package-json") entry.sha256 = sha256(JSON.stringify([loupe, ["@repo/loupe", range]]));
    ledger.files = ledger.files
      .filter((f) => f.path !== "mount-off.tsx")
      .map((f) => (f.path in files ? { ...f, sha256: fileHash(files[f.path as keyof typeof files]) } : f));
  });
}

type CliOptions = {
  /** Answers to the questions it asks, in order; "" once they run out. */
  answers?: string[];
  /** Runs while a question is open, before its answer. */
  onAsk?: () => void;
  /** Stands in for `pnpm install` during `loupe remove`. Not used with `version`, which covers `init` and `doctor` only. */
  install?: (root: string) => number;
  /** Stands in for `next build` during `loupe doctor --build`. */
  build?: BuildRunner;
  /** Runs `init` or `doctor` as this Loupe version would; `run` itself can't carry one. */
  version?: string;
};

/** `loupe <argv>` at `root`, with everything it printed and every question it asked. */
export async function cli(root: string, argv: readonly string[], options: CliOptions = {}) {
  const out: string[] = [];
  const questions: string[] = [];
  const answers = [...(options.answers ?? [])];
  const io = {
    out: (line: string) => out.push(line),
    err: (line: string) => out.push(line),
    ask: async (question: string) => {
      questions.push(question);
      options.onAsk?.();
      return answers.shift() ?? "";
    },
    cwd: root,
    nodeVersion: "22.22.2",
  };
  const code =
    options.version === undefined
      ? await run(argv, { ...io, install: options.install, build: options.build })
      : await runAs(options.version, argv, io, options.build);
  return { code, text: out.join("\n"), questions };
}

async function runAs(pinned: string, argv: readonly string[], io: Parameters<typeof runInit>[1], build?: BuildRunner): Promise<number> {
  const [command, ...rest] = argv;
  if (command === "init") {
    const parsed = parseInitArgs(rest);
    if (typeof parsed === "string") throw new Error(parsed);
    return (await runInit(parsed, { ...io, version: pinned })).code;
  }
  if (command === "doctor") {
    const parsed = parseDoctorArgs(rest);
    if (typeof parsed === "string") throw new Error(parsed);
    return (await runDoctor(parsed, { out: io.out, err: io.err, cwd: io.cwd, nodeVersion: io.nodeVersion, version: pinned, build })).code;
  }
  throw new Error(`cli can pin a Loupe version for init and doctor, not for ${command}`);
}

/** The files with uncommitted changes, as git lists them. */
export function uncommitted(root: string): string[] {
  return git(root, "status", "--porcelain", "-z", "--untracked-files=all").split("\0").filter(Boolean).map((entry) => entry.slice(3));
}

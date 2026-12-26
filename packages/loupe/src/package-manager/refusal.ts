// Why a repo has no Package manager (ADR 0015): its signs disagree, it has none, or it uses one Loupe has no adapter
// for. There is no question for it and no flag, so each says what was found, and what to fix in the repo where
// a fix is more than another package manager. The check prints one as the
// workspace item, and `remove` prints the same one. Pure, as the rest of the module is.

import type { DetectedPackageManager } from "../compat/repo.js";
import { packageManagerFor } from "./package-manager.js";

export type PackageManagerRefusal = {
  /** What was found, as the check's line prints it. */
  label: string;
  /** Why Loupe can't go on with it. */
  detail: string;
  /** What to do about it, when there is something to do. */
  fix?: string;
};

/** Why there is no Package manager for `detected`; undefined when there is one. */
export function packageManagerRefusal(detected: DetectedPackageManager): PackageManagerRefusal | undefined {
  if (packageManagerFor(detected) !== null) return undefined;
  const { name, field, signs } = detected;
  if (name !== null) {
    const said = field === null ? signs.map((sign) => sign.file).join(" and ") : "packageManager in the root package.json";
    return { label: `${name} repo`, detail: `Loupe installs with pnpm or npm, and this repo uses ${name} (${said}).` };
  }
  if (field !== null) {
    return {
      label: "Unknown package manager",
      detail: `Loupe installs with pnpm or npm, and packageManager in the root package.json says ${field}.`,
    };
  }
  if (signs.length === 0) {
    return {
      label: "No lockfile",
      detail: "The repo root has no lockfile, so Loupe can't tell which package manager installs it.",
      fix: "install the repo with pnpm or npm, or name the one it uses in packageManager in the root package.json.",
    };
  }
  return {
    label: "Several package managers",
    detail: `The repo root has ${listed(signs.map((sign) => `${sign.file} (${sign.name})`))}, so Loupe can't tell which package manager installs it.`,
    fix: "delete what the repo doesn't use, or name the one it uses in packageManager in the root package.json.",
  };
}

/** `words` as a sentence lists them: "a", "a and b", "a, b and c". */
export function listed(words: string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

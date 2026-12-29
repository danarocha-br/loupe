export const windows: boolean;

/** Whether `chmod` can take nothing away here: Windows has no permission bits, and the superuser passes them. */
export const unsealable: boolean;

/** Removes a test's scratch folder, trying again while Windows still holds a program that ran from it. */
export function removeScratch(dir: string): void;

/** `env` with no PATH, under any name it goes by. */
export function withoutPath(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv;

/** `file` written with `/`, as Loupe prints a path and records it. */
export function posix(file: string): string;

/** The text of one of Loupe's own files, with LF line breaks, whatever the checkout wrote. */
export function readLf(file: string | URL): string;

/** A POSIX shell, to split a command as a shell would: `/bin/sh`, or on Windows the one Git comes with. */
export function posixShell(): string;

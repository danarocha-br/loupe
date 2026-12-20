"use client";

import { Avatar } from "@fixture/design-system/components/ui/avatar";
import { Badge } from "@fixture/design-system/components/ui/badge";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

import { useRoster } from "@/components/product/roster";

const SECTIONS = [
  { id: "general", label: "General", href: "/general" },
  { id: "company", label: "Company", href: "/company" },
  { id: "members", label: "Members", href: "/" },
] as const;

type Section = (typeof SECTIONS)[number]["id"];

// Kept from one page to another, as each has its own header: the tab the underline was last on.
let lastSection: Section | undefined;

/** Slides the underline to the tab it is on from the one it was on, once per change of tab. */
function slideUnderline(list: HTMLElement, section: Section) {
  const from = lastSection;
  lastSection = section;
  if (!from || from === section) return;
  if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

  const tab = (id: Section) => list.querySelector<HTMLElement>(`[data-section="${id}"]`);
  const here = tab(section);
  const before = tab(from)?.getBoundingClientRect();
  const now = here?.getBoundingClientRect();
  // On two lines of tabs it has no straight way across.
  if (!here || !before || !now || before.top !== now.top) return;

  here.querySelector("[data-underline]")?.animate(
    {
      transform: [
        `translateX(${before.left - now.left}px) scaleX(${before.width / now.width})`,
        "none",
      ],
    },
    { duration: 200, easing: "cubic-bezier(0, 0, 0.2, 1)" },
  );
}

type OrganizationHeaderProps = {
  name: string;
  address: string;
  status: string;
  section: Section;
};

// The settings' banner: whose settings these are, and the tabs of their sections.
export function OrganizationHeader({ name, address, status, section }: OrganizationHeaderProps) {
  // Counted on the Members tab, while there are any.
  const pending = useRoster().invitations.filter(({ status }) => status === "pending").length;

  const tabs = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (tabs.current) slideUnderline(tabs.current, section);
  }, [section]);

  return (
    <div className="border-b border-border bg-card">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-6 @md:px-6">
        <Avatar name={name} size="lg" shape="square" tone="brand" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h1 className="min-w-0 text-xl wrap-break-word font-semibold">{name}</h1>
            <Badge variant="success">{status}</Badge>
          </div>
          <p className="text-sm wrap-anywhere text-muted-foreground">{address}</p>
        </div>
      </div>
      <nav aria-label="Settings sections" className="mx-auto mt-4 w-full max-w-3xl px-4 @md:px-6">
        <ul ref={tabs} className="flex flex-wrap gap-x-3 @md:gap-x-6">
          {SECTIONS.map(({ id, label, href }) => (
            <li key={id}>
              <Link
                href={href}
                data-section={id}
                aria-current={id === section ? "page" : undefined}
                className="relative flex h-9 items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground transition-[background-color,border-color,color] duration-120 hover:text-foreground focus-visible:focus-ring aria-[current=page]:text-foreground"
              >
                {label}
                {id === "members" && pending > 0 && (
                  <Badge variant="muted" className="tabular-nums">
                    {pending} pending
                  </Badge>
                )}
                {id === section && (
                  <span
                    data-underline
                    className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-accent"
                  />
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

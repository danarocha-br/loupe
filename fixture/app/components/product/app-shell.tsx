"use client";

import { Avatar } from "@fixture/design-system/components/ui/avatar";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import {
  Sidebar,
  SidebarInset,
  SidebarItem,
  SidebarMenu,
  SidebarSheet,
  SidebarTrigger,
} from "@fixture/design-system/components/ui/sidebar";
import { Toaster } from "@fixture/design-system/components/ui/toast";
import { type ReactNode, useState, useSyncExternalStore } from "react";

import { OrbixLogo } from "@/components/product/orbix-logo";

type AppShellProps = {
  /** The header's trail: the section, then the page in it. */
  section: string;
  page: string;
  organization: string;
  person: string;
  children: ReactNode;
};

// Kept from one page to another: each page has its own shell.
let sidebarCollapsed = false;
const listeners = new Set<() => void>();

function collapseSidebar(collapsed: boolean) {
  sidebarCollapsed = collapsed;
  for (const listener of listeners) listener();
}

function useSidebarCollapsed() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => sidebarCollapsed,
    () => false,
  );
}

/** What the sidebar holds, beside the page or in its sheet. Only this page of it is in the demo. */
function Navigation({
  organization,
  person,
  trigger,
}: Pick<AppShellProps, "organization" | "person"> & { trigger?: ReactNode }) {
  return (
    <>
      <div className="flex h-8 items-center gap-2 pr-2.5 pl-3 group-data-collapsed/sidebar:px-3">
        <span className="flex size-6 shrink-0 items-center justify-center">
          <OrbixLogo />
        </span>
        <span className="flex-1 truncate text-sm font-semibold group-data-collapsed/sidebar:sr-only">
          Orbix
        </span>
        {trigger}
      </div>
      <div className="mt-3 px-2 group-data-collapsed/sidebar:px-1">
        <SidebarMenu
          switcher
          label={organization}
          mark={<Avatar name={organization} size="sm" shape="square" tone="brand" />}
          items={[
            {
              label: organization,
              mark: <Avatar name={organization} size="sm" shape="square" tone="brand" />,
              checked: true,
            },
            { label: "Settings", mark: <LineIcon name="settings" size="xs" /> },
            { label: "Create organization", mark: <LineIcon name="plus" size="xs" /> },
          ]}
        />
      </div>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        <SidebarItem icon="bot" label="Agents" href="#agents" />
        <SidebarItem icon="messages" label="Conversations" href="#conversations" />
        <SidebarItem icon="bookOpen" label="Knowledge" href="#knowledge" />
        <SidebarItem icon="lifeBuoy" label="Support" href="#support" className="mt-auto" />
        <SidebarItem icon="send" label="Feedback and ideas" href="#feedback" />
      </nav>
      <div className="p-2 pt-0 group-data-collapsed/sidebar:px-1">
        <SidebarMenu
          side="top"
          label={person}
          mark={<Avatar name={person} size="sm" tone="pear" />}
          items={[
            { label: "Account", mark: <LineIcon name="user" /> },
            { label: "Sign out", mark: <LineIcon name="logOut" /> },
          ]}
        />
      </div>
    </>
  );
}

// Orbix's frame: the sidebar, and the page beside it in a card that scrolls on its own. It asks
// its own width, not the window's, since Loupe docked takes a side of the page.
export function AppShell({ section, page, organization, person, children }: AppShellProps) {
  const collapsed = useSidebarCollapsed();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div data-theme="pastel" className="@container/shell bg-background text-foreground">
      <div className="flex">
        <Sidebar collapsed={collapsed}>
          <Navigation organization={organization} person={person} />
        </Sidebar>
        {/* What is focused or jumped to stops short of the header. */}
        <SidebarInset className="scroll-pt-12">
          <header className="sticky top-0 z-20 flex min-h-10.5 items-center gap-2 border-b border-border bg-popover px-4 py-1 text-sm">
            <SidebarTrigger
              label="Open sidebar"
              className="-ml-1 @3xl/shell:hidden"
              onClick={() => setSheetOpen(true)}
            />
            {/* One button for both, so it keeps the focus it was pressed with. */}
            <SidebarTrigger
              label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="-ml-1 hidden @3xl/shell:inline-flex"
              onClick={() => collapseSidebar(!collapsed)}
            />
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
                <li>{section}</li>
                <li aria-hidden="true">
                  <LineIcon name="chevronRight" size="xs" />
                </li>
                <li aria-current="page" className="text-foreground">
                  {page}
                </li>
              </ol>
            </nav>
          </header>
          {children}
        </SidebarInset>
      </div>
      <SidebarSheet open={sheetOpen} onOpenChange={setSheetOpen} label="Sidebar">
        <Navigation
          organization={organization}
          person={person}
          trigger={<SidebarTrigger label="Close sidebar" onClick={() => setSheetOpen(false)} />}
        />
      </SidebarSheet>
      <Toaster />
    </div>
  );
}

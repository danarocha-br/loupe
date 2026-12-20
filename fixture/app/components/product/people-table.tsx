import { cn } from "@fixture/design-system/lib/utils";
import type { ReactNode } from "react";

type Cell = {
  content: ReactNode;
  /** Left out where the page is too narrow for both, the same in the heading and in each row. */
  wideOnly?: boolean;
};

const WIDE_ONLY = "hidden @xl:table-cell";
// The same insets in a heading and in the cells under it.
const PERSON = "pl-3 @md:pl-4";
const DETAIL = "px-2 @md:px-4";

type PeopleTableProps = {
  /** The id of the heading that names it. */
  labelledBy: string;
  person: string;
  /** Two columns about the person, one of which stays where the page is narrow. */
  details: [Cell, Cell];
  children: ReactNode;
};

/**
 * A list of people. Members and invitations share its columns, so names, roles and actions line
 * up from one list to the other.
 */
export function PeopleTable({ labelledBy, person, details, children }: PeopleTableProps) {
  const [first, second] = details;
  const heading = "border-b border-border py-2 text-left font-medium";

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table
        aria-labelledby={labelledBy}
        className="w-full table-fixed border-separate border-spacing-0 text-sm"
      >
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th className={cn(heading, PERSON)}>{person}</th>
            <th className={cn(heading, DETAIL, "w-22 @xl:w-28", first.wideOnly && WIDE_ONLY)}>
              {first.content}
            </th>
            <th className={cn(heading, DETAIL, "w-22 @xl:w-36", second.wideOnly && WIDE_ONLY)}>
              {second.content}
            </th>
            <th className={cn(heading, "w-10 @md:w-12")}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="[&>tr:not(:first-child)>td]:border-t [&>tr:not(:first-child)>td]:border-border">
          {children}
        </tbody>
      </table>
    </div>
  );
}

type PersonRowProps = {
  /** The person's avatar, or what stands for it. */
  mark: ReactNode;
  name: ReactNode;
  /** The line under the name. */
  line: ReactNode;
  details: [Cell, Cell];
  /** The row's menu. */
  actions: ReactNode;
};

/** A row of a PeopleTable. */
export function PersonRow({ mark, name, line, details, actions }: PersonRowProps) {
  return (
    <tr>
      <td className={cn("py-3", PERSON)}>
        <div className="flex items-center gap-2 @md:gap-3">
          {mark}
          <div className="min-w-0 wrap-anywhere">
            <p className="font-medium">{name}</p>
            <p className="text-xs text-muted-foreground">{line}</p>
          </div>
        </div>
      </td>
      {details.map(({ content, wideOnly }, index) => (
        <td
          key={index === 0 ? "first" : "second"}
          className={cn("py-3 text-muted-foreground", DETAIL, wideOnly && WIDE_ONLY)}
        >
          {content}
        </td>
      ))}
      {/* The button's dots, not its edge, end where the table's other text would. */}
      <td className="py-3 pr-1 text-right @md:pr-2">{actions}</td>
    </tr>
  );
}

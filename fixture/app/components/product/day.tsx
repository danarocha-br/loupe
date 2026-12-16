const format = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** A day, with its year, on one line. */
export function Day({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString().slice(0, 10)} className="whitespace-nowrap tabular-nums">
      {format.format(date)}
    </time>
  );
}

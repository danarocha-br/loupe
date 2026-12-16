/** An email that breaks after its @ where it doesn't fit, before it breaks inside a word. */
export function EmailAddress({ children }: { children: string }) {
  const domain = children.indexOf("@") + 1;

  return (
    <>
      {children.slice(0, domain)}
      <wbr />
      {children.slice(domain)}
    </>
  );
}

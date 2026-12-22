import { useEffect, useRef, type ReactNode } from "react";
import { problem } from "./api.ts";

// the heading takes focus on a new page, so a screen reader starts in the right place
export function Heading({ children, title }: { children: ReactNode; title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = `${title} | bid-desk`; }, [title]);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export const Loading = ({ what }: { what: string }) => <p role="status">Loading {what}...</p>;

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div className="problem" role="alert">
      <p>{problem(error)}</p>
      {retry && <button type="button" onClick={retry}>Try again</button>}
    </div>
  );
}

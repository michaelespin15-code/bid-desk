import { useEffect, useRef } from "react";
import { quoteRange } from "./quote.ts";

// the notice is someone else's text: it is only ever given to React as text, never as markup
export function NoticeText({ text, quote, turn }: { text: string; quote: string | null; turn: number }) {
  const mark = useRef<HTMLElement>(null);
  const range = quote ? quoteRange(quote, text) : null;
  useEffect(() => { mark.current?.scrollIntoView({ block: "center" }); }, [quote, turn]);
  return (
    <div className="notice-text" id="notice-text">
      {range ? (
        <>
          {text.slice(0, range[0])}
          <mark ref={mark}>{text.slice(...range)}</mark>
          {text.slice(range[1])}
        </>
      ) : text}
    </div>
  );
}

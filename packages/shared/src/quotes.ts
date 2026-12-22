import type { Findings } from "./findings.ts";

// a quote may run over a line break in the notice, so any run of spaces counts as one
const oneSpaced = (words: string) => words.replace(/\s+/g, " ").trim();

export function isQuoted(quote: string, text: string): boolean {
  const words = oneSpaced(quote);
  return words !== "" && oneSpaced(text).includes(words);
}

// the findings whose quote is not word for word in the notice
export function unquotedFields(findings: Findings, text: string): (keyof Findings)[] {
  return (Object.keys(findings) as (keyof Findings)[])
    .filter((field) => findings[field] !== null && !isQuoted(findings[field].quote, text));
}

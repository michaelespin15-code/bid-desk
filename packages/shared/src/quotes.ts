import type { Findings } from "./findings.ts";

// the findings whose quote is not word for word in the notice
export function unquotedFields(findings: Findings, text: string): (keyof Findings)[] {
  return (Object.keys(findings) as (keyof Findings)[])
    .filter((field) => findings[field] !== null && !text.includes(findings[field].quote));
}

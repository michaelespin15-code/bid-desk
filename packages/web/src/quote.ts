const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// where a quote sits in the notice, by the same rule as isQuoted: any run of spaces counts as one
export function quoteRange(quote: string, text: string): [number, number] | null {
  const words = quote.split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const found = new RegExp(words.map(escaped).join("\\s+")).exec(text);
  return found && [found.index, found.index + found[0].length];
}

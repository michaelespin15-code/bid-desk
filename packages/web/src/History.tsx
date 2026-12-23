import type { HistoryItem } from "./api.ts";
import { CALLS, changes } from "./checklist.ts";
import { formatInstant } from "./time.ts";

export function History({ items }: { items: HistoryItem[] }) {
  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">History</h2>
      {!items.length && <p>Nobody has decided yet.</p>}
      <ol>
        {items.map((item, index) => (
          <li key={index}>
            <p>
              <strong>{item.userName}</strong> {item.action === "approve" ? "approved" : "corrected"} on{" "}
              {formatInstant(item.at)}. Call: {CALLS[item.suggestion]}.
            </p>
            <ul>
              {changes({ findings: item.previousFindings, suggestion: item.previousSuggestion }, item)
                .map((line) => <li key={line}>{line}</li>)}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

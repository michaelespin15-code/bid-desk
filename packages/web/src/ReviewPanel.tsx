import { useState } from "react";
import type { Findings, Suggestion } from "@bid-desk/shared";
import { ApiError, post, type Review } from "./api.ts";
import { CALLS, describeFinding, FIELD_NAMES, FIELDS, lateNote, type Field } from "./checklist.ts";
import { FindingForm } from "./FindingForm.tsx";
import type { Loaded } from "./hooks.ts";
import type { Page } from "./NoticePage.tsx";
import { Problem } from "./parts.tsx";
import { formatAt, formatInstant } from "./time.ts";

interface Props {
  page: Loaded<Page> & { data: Page };
  lit: string;
  light(quote: string): void;
}

export function ReviewPanel({ page, lit, light }: Props) {
  const { notice, history } = page.data;
  const review = page.data.review!;
  // only what this person changed, so another person's decision never overwrites their edits on screen
  const [draft, setDraft] = useState<Partial<Findings>>({});
  const [call, setCall] = useState<Suggestion | "">("");
  const [editing, setEditing] = useState<Field | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [beaten, setBeaten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");

  const findings: Findings = { ...review.findings, ...draft };
  const edited = Object.keys(draft).length > 0;
  const changed = edited || call !== "";
  const late = lateNote(review.findings, review.suggestion, notice.officialDueAt, new Date());
  const cityDue = notice.officialDueAt;
  const datesDiffer = cityDue && findings.dueAt && !cityDue.startsWith(findings.dueAt.at.slice(0, 16));

  const decide = async (action: "approve" | "correct") => {
    setBusy(true);
    setError(null);
    setSaved("");
    try {
      await post(`/api/reviews/${review.id}/decision`, {
        action, version: review.version,
        ...(action === "correct" && edited && { findings }),
        ...(action === "correct" && call && { suggestion: call }),
      });
      await page.reload();
      setDraft({});
      setCall("");
      setEditing(null);
      setBeaten(false);
      setSaved(action === "approve" ? "Approved." : "Corrections saved.");
    } catch (failure) {
      if (failure instanceof ApiError && failure.body.error === "already_decided") {
        await page.reload();
        setBeaten(true);
      } else {
        setError(failure);
      }
    }
    setBusy(false);
  };

  const keep = (field: Field, value: Findings[Field]) => {
    setDraft((old) => ({ ...old, [field]: value }));
    setEditing(null);
  };
  const undo = (field: Field) => setDraft((old) => {
    const rest = { ...old };
    delete rest[field];
    return rest;
  });

  return (
    <>
      <p className="suggestion">
        {review.status === "pending" ? "Suggested: " : "Call: "}<strong>{CALLS[review.suggestion]}</strong>
      </p>
      {review.status !== "pending" && <DecidedBy review={review} at={history.at(-1)?.at} />}
      {late && <p className="warning">{late}</p>}
      {datesDiffer && <p className="warning">The city&apos;s own due date field says {formatAt(cityDue)}.</p>}
      {beaten && (
        <div className="warning" role="alert">
          <p>
            {review.decidedBy} decided this while you were looking: {review.status === "approved" ? "approved" : "corrected"},{" "}
            call {CALLS[review.suggestion]}.
          </p>
          <p>{changed
            ? "Your changes are still here and are not saved. Saving them now replaces that decision."
            : "You are now seeing that decision."}</p>
        </div>
      )}

      <ul className="findings">
        {FIELDS.map((field) => {
          const quote = findings[field]?.quote;
          const line = describeFinding(field, findings);
          return (
            <li key={field}>
              {quote ? (
                <button type="button" className="finding" aria-pressed={lit === quote}
                  aria-controls="notice-text" onClick={() => light(quote)}>
                  <span className="line">{line}</span>
                  <span className="quote">&ldquo;{quote}&rdquo;</span>
                </button>
              ) : <p className="line none">{line}</p>}
              {field in draft && <p className="unsaved">Changed by you, not saved yet.</p>}
              {editing === field ? (
                <FindingForm field={field} value={findings[field]} text={notice.text}
                  keep={(value) => keep(field, value)} cancel={() => setEditing(null)} />
              ) : (
                <p className="item-actions">
                  <button type="button" className="plain" onClick={() => setEditing(field)}
                    aria-label={`Correct ${FIELD_NAMES[field].toLowerCase()}`}>Correct</button>
                  {field in draft && (
                    <button type="button" className="plain" onClick={() => undo(field)}
                      aria-label={`Undo my change to ${FIELD_NAMES[field].toLowerCase()}`}>Undo</button>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <div className="decide">
        <label>Your call
          <select value={call} onChange={(event) => setCall(event.target.value as Suggestion | "")}>
            <option value="">{edited ? "Work it out from my corrections" : "Leave as it is"}</option>
            {Object.entries(CALLS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <Problem error={error} />
        <div className="buttons">
          {review.status !== "approved" && (
            <button type="button" disabled={busy || changed} onClick={() => void decide("approve")}>
              Approve: {CALLS[review.suggestion]}
            </button>
          )}
          <button type="button" className="second" disabled={busy || !changed || editing !== null}
            onClick={() => void decide("correct")}>
            Save corrections
          </button>
        </div>
        <p role="status">{saved}</p>
      </div>
    </>
  );
}

function DecidedBy({ review, at }: { review: Review; at: string | undefined }) {
  return (
    <p>
      {review.status === "approved" ? "Approved" : "Corrected"} by {review.decidedBy}
      {at && `, ${formatInstant(at)}`}.
    </p>
  );
}

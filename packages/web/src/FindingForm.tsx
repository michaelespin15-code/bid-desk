import { useId, useState, type FormEvent } from "react";
import { isQuoted, type Answer, type Findings } from "@bid-desk/shared";
import { FIELD_NAMES, type Field } from "./checklist.ts";

interface Props {
  field: Field;
  value: Findings[Field];
  text: string;
  keep(value: Findings[Field]): void;
  cancel(): void;
}

const DATED = new Set<Field>(["dueAt", "meeting", "questionsDueAt"]);

export function FindingForm({ field, value, text, keep, cancel }: Props) {
  const was = (value ?? {}) as { at?: string | null; mandatory?: Answer; quote?: string };
  const [present, setPresent] = useState(true);
  const [quote, setQuote] = useState(was.quote ?? "");
  const [date = "", time = ""] = (was.at ?? "").split("T");
  const [problem, setProblem] = useState("");
  const problemId = useId();

  const useSelection = () => {
    const selected = getSelection()?.toString().trim() ?? "";
    if (!selected) return setProblem("Select the sentence in the notice first.");
    setQuote(selected);
    setProblem("");
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!present) return keep(null);
    if (!isQuoted(quote, text)) return setProblem("Those words are not in the notice. Copy them exactly.");
    const form = new FormData(event.currentTarget);
    const day = String(form.get("date") ?? "");
    const hour = String(form.get("time") ?? "");
    const at = day ? (hour ? `${day}T${hour}` : day) : null;
    if (field === "meeting") return keep({ mandatory: form.get("mandatory") as Answer, at, quote });
    keep((DATED.has(field) ? { at: at!, quote } : { quote }) as Findings[Field]);
  };

  return (
    <form className="edit" onSubmit={submit} aria-label={`Correct ${FIELD_NAMES[field].toLowerCase()}`}>
      <label className="check">
        <input type="checkbox" checked={!present} onChange={(event) => setPresent(!event.target.checked)} autoFocus />
        The notice does not say this
      </label>
      {present && (
        <>
          {field === "meeting" && (
            <label>Do you have to attend?
              <select name="mandatory" defaultValue={was.mandatory ?? "unclear"}>
                <option value="yes">Yes, you must attend</option>
                <option value="no">No, it is optional</option>
                <option value="unclear">The notice does not say</option>
              </select>
            </label>
          )}
          {DATED.has(field) && (
            <div className="when">
              <label>Date<input type="date" name="date" defaultValue={date} required={field !== "meeting"} /></label>
              <label>Time, if given<input type="time" name="time" defaultValue={time} /></label>
            </div>
          )}
          <label>The sentence in the notice that says so
            <textarea rows={3} value={quote} maxLength={2000} required
              aria-describedby={problem ? problemId : undefined}
              onChange={(event) => setQuote(event.target.value)} />
          </label>
          {/* keeping the mouse down here would clear the selection before it is read */}
          <button type="button" className="plain" onMouseDown={(event) => event.preventDefault()} onClick={useSelection}>
            Use the words I selected in the notice
          </button>
        </>
      )}
      {problem && <p className="problem" id={problemId} role="alert">{problem}</p>}
      <div className="buttons">
        <button type="submit" className="second">Keep this change</button>
        <button type="button" className="plain" onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}

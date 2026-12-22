import { useState } from "react";
import { get, post, type HistoryItem, type Notice, type Review } from "./api.ts";
import { standing, STANDINGS, type RunState } from "./checklist.ts";
import { useLoad, usePoll, type Loaded } from "./hooks.ts";
import { History } from "./History.tsx";
import { NoticeText } from "./NoticeText.tsx";
import { Heading, Loading, Problem } from "./parts.tsx";
import { ReviewPanel } from "./ReviewPanel.tsx";
import { Link } from "./route.tsx";
import { formatAt } from "./time.ts";

export interface Page { notice: Notice; run: RunState | null; review: Review | null; history: HistoryItem[] }

async function loadPage(id: string): Promise<Page> {
  const found = await get<{ notice: Notice; run: RunState | null; reviewId: string | null }>(`/api/notices/${id}`);
  if (!found.reviewId) return { notice: found.notice, run: found.run, review: null, history: [] };
  const [current, history] = await Promise.all([
    get<{ review: Review; run: RunState | null }>(`/api/reviews/${found.reviewId}`),
    get<{ items: HistoryItem[] }>(`/api/reviews/${found.reviewId}/history`),
  ]);
  return { notice: found.notice, run: current.run, review: current.review, history: history.items };
}

export function NoticePage({ id }: { id: string }) {
  const page = useLoad(() => loadPage(id), id);
  // turn counts clicks, so asking for the same sentence again scrolls to it again
  const [lit, setLit] = useState<{ quote: string; turn: number }>({ quote: "", turn: 0 });
  const { data, error, reload } = page;
  const state = data && standing(data.run, data.review?.status ?? null);
  usePoll(state === "queued" || state === "reading", reload);

  const light = (quote: string) => setLit((old) => ({ quote, turn: old.turn + 1 }));
  const backToChecklist = () => {
    setLit({ quote: "", turn: 0 });
    document.getElementById("checklist")?.scrollIntoView();
    document.getElementById("checklist")?.focus({ preventScroll: true });
  };

  if (!data) {
    return error ? <Problem error={error} retry={() => void reload()} /> : <Loading what="the notice" />;
  }
  const { notice } = data;
  return (
    <>
      <p className="back"><Link to="/">All notices</Link></p>
      <Heading title={notice.title}>{notice.title}</Heading>
      <p className="muted">
        {[notice.agency, notice.method, notice.startDate && `posted ${formatAt(notice.startDate)}`,
          notice.pin && `PIN ${notice.pin}`].filter(Boolean).join(" · ")}
      </p>
      <Problem error={error} retry={() => void reload()} />
      <div className="sheet">
        <section className="checklist" id="checklist" tabIndex={-1} aria-labelledby="checklist-title">
          <h2 id="checklist-title">Checklist</h2>
          <p className="standing" role="status">{STANDINGS[state!]}</p>
          {data.review
            ? <ReviewPanel page={page as Loaded<Page> & { data: Page }} lit={lit.quote} light={light} />
            : <NotRead id={id} run={data.run} reload={reload} />}
        </section>
        <section className="source" aria-labelledby="notice-title">
          <h2 id="notice-title">The notice</h2>
          <NoticeText text={notice.text} quote={lit.quote || null} turn={lit.turn} />
          {lit.quote && (
            <button type="button" className="return" onClick={backToChecklist}>Back to the checklist</button>
          )}
        </section>
      </div>
      {data.review && <History items={data.history} />}
    </>
  );
}

function NotRead({ id, run, reload }: { id: string; run: RunState | null; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const state = standing(run, null);
  const read = async () => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/notices/${id}/run`);
    } catch (failure) {
      setError(failure);
    }
    await reload();
    setBusy(false);
  };
  if (state === "queued") return <p>This notice is in line to be read. This page updates by itself.</p>;
  if (state === "reading") return <p>The notice is being read now. This page updates by itself.</p>;
  return (
    <>
      <p>{state === "failed"
        ? `It did not work: ${run?.error ?? "no reason was recorded"}.`
        : "Reading it lists the due date, meetings, question cutoff, bond and license requirements, each with its sentence."}</p>
      <Problem error={error} />
      <button type="button" onClick={() => void read()} disabled={busy}>
        {state === "failed" ? "Try reading it again" : "Read this notice"}
      </button>
    </>
  );
}

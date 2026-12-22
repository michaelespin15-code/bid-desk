import { get, type Inbox as InboxReply, type InboxItem } from "./api.ts";
import { CALLS, standing, STANDINGS } from "./checklist.ts";
import { useLoad, usePoll } from "./hooks.ts";
import { Heading, Loading, Problem } from "./parts.tsx";
import { Link } from "./route.tsx";
import { formatAt } from "./time.ts";

const FILTERS = [
  { status: "", label: "All", empty: "No notices yet." },
  { status: "pending", label: "Ready for you", empty: "Nothing is waiting for you." },
  { status: "none", label: "Not read", empty: "Every notice has been read." },
  { status: "approved", label: "Approved", empty: "Nothing approved yet." },
  { status: "corrected", label: "Corrected", empty: "Nothing corrected yet." },
];

const address = (status: string, page: number) => {
  const query = new URLSearchParams({ ...(status && { status }), ...(page > 1 && { page: String(page) }) });
  return query.size ? `/?${query}` : "/";
};

export function Inbox({ query }: { query: URLSearchParams }) {
  const filter = FILTERS.find((one) => one.status === query.get("status")) ?? FILTERS[0]!;
  const page = Math.max(1, Number(query.get("page")) || 1);
  const api = new URLSearchParams({ ...(filter.status && { status: filter.status }), page: String(page) });
  const { data, error, reload } = useLoad(() => get<InboxReply>(`/api/notices?${api}`), api.toString());
  const live = data?.items.some((item) => ["queued", "reading"].includes(standing(item.run, item.status)));
  usePoll(live ?? false, reload, 5);
  const pages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <>
      <Heading title="Notices">Notices</Heading>
      <nav className="filters" aria-label="Show">
        {FILTERS.map((one) => (
          <Link key={one.label} to={address(one.status, 1)} aria-current={one === filter ? "page" : undefined}>
            {one.label}
          </Link>
        ))}
      </nav>
      <Problem error={error} retry={() => void reload()} />
      {!data && !error && <Loading what="notices" />}
      {data && !data.items.length && <p>{page > 1 ? "There is nothing on this page." : filter.empty}</p>}
      {data && data.items.length > 0 && (
        <ul className="inbox">{data.items.map((item) => <Row key={item.noticeId} item={item} />)}</ul>
      )}
      {(pages > 1 || page > 1) && (
        <nav className="pages" aria-label="Pages">
          {page > 1 && <Link to={address(filter.status, page - 1)}>Previous</Link>}
          {pages > 0 && <span>Page {page} of {pages}</span>}
          {page < pages && <Link to={address(filter.status, page + 1)}>Next</Link>}
        </nav>
      )}
    </>
  );
}

function Row({ item }: { item: InboxItem }) {
  const state = standing(item.run, item.status);
  return (
    <li>
      <div>
        <Link to={`/notices/${item.noticeId}`}>{item.title}</Link>
        <span className="muted">{item.agency}</span>
      </div>
      <span>{item.officialDueAt ? `Due ${formatAt(item.officialDueAt)}` : "No due date"}</span>
      <span className={`state ${state}`}>
        {STANDINGS[state]}
        {item.suggestion && `: ${CALLS[item.suggestion]}`}
        {state === "failed" && item.run?.error && <span className="muted">{item.run.error}</span>}
      </span>
    </li>
  );
}

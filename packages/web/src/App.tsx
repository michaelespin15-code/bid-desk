import { get, post, ApiError, type Company } from "./api.ts";
import { CreateCompany, JoinCompany, SignIn } from "./Account.tsx";
import { useLoad } from "./hooks.ts";
import { Inbox } from "./Inbox.tsx";
import { NoticePage } from "./NoticePage.tsx";
import { Heading, Loading, Problem } from "./parts.tsx";
import { Link, navigate, usePath } from "./route.tsx";
import { Settings } from "./Settings.tsx";

interface Session { user: { name: string } | null; company: Company | null }

async function loadSession(): Promise<Session> {
  const found = await get<{ user: { name: string } } | null>("/api/auth/get-session");
  if (!found) return { user: null, company: null };
  try {
    return { user: found.user, company: await get<Company>("/api/company") };
  } catch (error) {
    if (error instanceof ApiError && error.body.error === "no_company") return { user: found.user, company: null };
    throw error;
  }
}

export function App() {
  const path = usePath();
  const session = useLoad(loadSession, "session");
  const { data, error, reload } = session;
  if (!data) {
    return (
      <main>
        {error ? <Problem error={error} retry={() => void reload()} /> : <Loading what="bid-desk" />}
      </main>
    );
  }
  const invite = /^\/invite\/([^/?]+)/.exec(path)?.[1];
  const { user, company } = data;
  if (!user) return <main><SignIn invited={invite !== undefined} done={reload} /></main>;

  const signOut = async () => {
    await post("/api/auth/sign-out").catch(() => {});
    navigate("/");
    await reload();
  };
  const joined = async () => {
    await reload();
    navigate("/");
  };
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="top">
        <Link to="/">bid-desk</Link>
        {company && (
          <nav aria-label="Main">
            <Link to="/" aria-current={path === "/" || path.startsWith("/?") ? "page" : undefined}>Notices</Link>
            <Link to="/company" aria-current={path === "/company" ? "page" : undefined}>Company</Link>
          </nav>
        )}
        <div className="account">
          <span>{user.name}{company && `, ${company.name}`}</span>
          <button type="button" className="plain" onClick={() => void signOut()}>Sign out</button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {invite ? <JoinCompany inviteId={invite} done={joined} />
          : !company ? <CreateCompany done={reload} />
            : <Page path={path} company={company} saved={reload} />}
      </main>
    </>
  );
}

function Page({ path, company, saved }: { path: string; company: Company; saved: () => Promise<void> }) {
  const [address = "/", query = ""] = path.split("?");
  const notice = /^\/notices\/([A-Za-z0-9-]{1,40})$/.exec(address)?.[1];
  if (notice) return <NoticePage key={notice} id={notice} />;
  if (address === "/company") return <Settings company={company} saved={saved} />;
  if (address === "/") return <Inbox query={new URLSearchParams(query)} />;
  return (
    <>
      <Heading title="Not found">There is no page at this address</Heading>
      <p><Link to="/">Go to the notices</Link></p>
    </>
  );
}

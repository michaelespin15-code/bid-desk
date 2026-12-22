import { useState, type FormEvent } from "react";
import { post } from "./api.ts";
import { Heading, Problem } from "./parts.tsx";

// one form at a time: it holds the button while it sends and shows what went wrong
function useSubmit(send: (form: FormData) => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await send(form);
    } catch (failure) {
      setError(failure);
    }
    setBusy(false);
  };
  return { busy, error, submit };
}

export function SignIn({ invited, done }: { invited: boolean; done: () => Promise<void> }) {
  const [creating, setCreating] = useState(invited);
  const { busy, error, submit } = useSubmit(async (form) => {
    const body = Object.fromEntries(form);
    await post(creating ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", body);
    await done();
  });
  return (
    <div className="narrow">
      <Heading title={creating ? "Sign up" : "Sign in"}>{creating ? "Sign up for bid-desk" : "Sign in to bid-desk"}</Heading>
      <p>{invited
        ? "You were invited to review notices with a company. Sign up or sign in, then join."
        : "Read New York City contract notices and decide whether to bid."}</p>
      <form onSubmit={submit}>
        {creating && <label>Your name<input name="name" required autoComplete="name" maxLength={100} /></label>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password{creating && " (8 characters or more)"}
          <input name="password" type="password" required minLength={creating ? 8 : undefined}
            autoComplete={creating ? "new-password" : "current-password"} />
        </label>
        <Problem error={error} />
        <button type="submit" disabled={busy}>{creating ? "Sign up" : "Sign in"}</button>
      </form>
      <p>
        <button type="button" className="plain" onClick={() => setCreating(!creating)}>
          {creating ? "I already have an account" : "Create an account"}
        </button>
      </p>
    </div>
  );
}

export function CreateCompany({ done }: { done: () => Promise<void> }) {
  const { busy, error, submit } = useSubmit(async (form) => {
    await post("/api/company", { name: form.get("name") });
    await done();
  });
  return (
    <div className="narrow">
      <Heading title="Your company">Name your company</Heading>
      <p>If someone already set up your company, ask them for an invite link instead.</p>
      <form onSubmit={submit}>
        <label>Company name<input name="name" required maxLength={200} autoComplete="organization" /></label>
        <Problem error={error} />
        <button type="submit" disabled={busy}>Create company</button>
      </form>
    </div>
  );
}

export function JoinCompany({ inviteId, done }: { inviteId: string; done: () => Promise<void> }) {
  const { busy, error, submit } = useSubmit(async () => {
    await post(`/api/company/invites/${encodeURIComponent(inviteId)}/accept`);
    await done();
  });
  return (
    <div className="narrow">
      <Heading title="Join a company">Join the company that invited you</Heading>
      <form onSubmit={submit}>
        <Problem error={error} />
        <button type="submit" disabled={busy}>Join the company</button>
      </form>
    </div>
  );
}

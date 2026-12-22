import { useState, type FormEvent } from "react";
import { post, put, type Company } from "./api.ts";
import { Heading, Problem } from "./parts.tsx";
import { formatInstant } from "./time.ts";

const trades = (typed: string) => typed.split(",").map((trade) => trade.trim()).filter(Boolean);

export function Settings({ company, saved }: { company: Company; saved: () => Promise<void> }) {
  const owner = company.role === "owner";
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setNote("");
    try {
      await put("/api/company", {
        name: String(form.get("name")), trades: trades(String(form.get("trades"))),
        canPostBond: form.has("canPostBond"), licenses: String(form.get("licenses")),
      });
      await saved();
      setNote("Saved.");
    } catch (failure) {
      setError(failure);
    }
  };

  return (
    <div className="narrow">
      <Heading title="Company">{company.name}</Heading>
      <p>{owner ? "These answers decide what bid-desk suggests." : "Only the company owner can change these."}</p>
      <form onSubmit={save}>
        <fieldset disabled={!owner} className="bare">
          <label>Company name<input name="name" defaultValue={company.name} required maxLength={200} /></label>
          <label>Trades, with commas between them
            <input name="trades" defaultValue={company.trades.join(", ")} />
          </label>
          <label className="check">
            <input type="checkbox" name="canPostBond" defaultChecked={company.canPostBond} />
            We can post a bond
          </label>
          <label>Licenses and experience we have
            <textarea name="licenses" rows={4} defaultValue={company.licenses} maxLength={2000} />
          </label>
        </fieldset>
        <Problem error={error} />
        {owner && <button type="submit">Save</button>}
        <p role="status">{note}</p>
      </form>
      {owner && <Invite />}
    </div>
  );
}

function Invite() {
  const [invite, setInvite] = useState<{ link: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const make = async () => {
    setError(null);
    try {
      setInvite(await post("/api/company/invites", { role: "reviewer" }));
    } catch (failure) {
      setError(failure);
    }
  };
  return (
    <section aria-labelledby="invite">
      <h2 id="invite">Add a reviewer</h2>
      <p>A reviewer can approve and correct checklists. Each link works once, for 7 days.</p>
      <button type="button" onClick={() => void make()}>Make an invite link</button>
      <Problem error={error} />
      {invite && (
        <label>Send this link. It stops working {formatInstant(invite.expiresAt)}.
          <input readOnly value={invite.link} onFocus={(event) => event.target.select()} />
        </label>
      )}
    </section>
  );
}

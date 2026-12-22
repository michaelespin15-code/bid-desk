import { createCompany, createReview, membershipOf, saveNotice, updateCompany } from "@bid-desk/db";
import { suggest, type Findings } from "@bid-desk/shared";
import fixtures from "../fixtures/sample.json" with { type: "json" };
import type { Auth } from "./session.ts";

const COMPANIES = [
  { email: "owner@fences.example.com", person: "Rosa Sample", company: "Example Fence and Paint",
    trades: ["painting", "fencing"], canPostBond: true, licenses: "Home improvement contractor" },
  { email: "owner@pest.example.com", person: "Dev Sample", company: "Example Pest Control",
    trades: ["pest control"], canPostBond: false, licenses: "Commercial pesticide applicator" },
];

async function userId(auth: Auth, email: string, name: string, password: string): Promise<string> {
  try {
    return (await auth.api.signUpEmail({ body: { email, name, password } })).user.id;
  } catch {
    // already there from an earlier seed: signing in proves the password still matches
    return (await auth.api.signInEmail({ body: { email, password } })).user.id;
  }
}

async function seedCompany(auth: Auth, sample: (typeof COMPANIES)[number], password: string) {
  const { email, person, company, ...profile } = sample;
  const owner = await userId(auth, email, person, password);
  if (await membershipOf(owner)) return;
  const companyId = await createCompany(owner, person, company);
  await updateCompany(companyId, profile);
  for (const review of fixtures.reviews) {
    const findings = review.findings as Findings;
    await createReview(companyId, {
      noticeId: review.noticeId, runId: null, findings, suggestion: suggest(findings, profile, new Date()),
    });
  }
}

export async function seed(auth: Auth, password: string): Promise<string[]> {
  for (const notice of fixtures.notices) await saveNotice(notice);
  for (const sample of COMPANIES) await seedCompany(auth, sample, password);
  return COMPANIES.map((sample) => sample.email);
}

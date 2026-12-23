import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { HOSTILE } from "./notices.ts";

const PASSWORD = "a-long-test-password";
const SHOTS = process.env.SHOTS_DIR;
let owner: BrowserContext;
let page: Page;

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  owner = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await owner.newPage();
});
test.afterAll(async () => { await owner?.close(); });

async function shot(target: Page, name: string) {
  if (!SHOTS) return;
  const size = target.viewportSize()!;
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await target.setViewportSize({ width, height });
    await target.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
  }
  await target.setViewportSize(size);
}

async function signUp(target: Page, name: string) {
  await target.getByLabel("Your name").fill(name);
  await target.getByLabel("Email").fill(`${name.split(" ")[0]!.toLowerCase()}@example.com`);
  await target.getByLabel(/^Password/).fill(PASSWORD);
  await target.getByRole("button", { name: "Sign up", exact: true }).click();
}

const checklist = (target: Page) => target.locator("#checklist");
const standing = (target: Page) => checklist(target).locator(".standing");

async function read(target: Page, id: string) {
  await target.goto(`/notices/${id}`);
  await target.getByRole("button", { name: "Read this notice" }).click();
}

test("sign up, make a company, read a notice, correct it, approve it, see the history", async () => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to bid-desk");
  await shot(page, "01-sign-in");
  await page.getByRole("button", { name: "Create an account" }).click();
  await signUp(page, "Rosa Sample");

  await page.getByLabel("Company name").fill("Example Fence and Paint");
  await page.getByRole("button", { name: "Create company" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Notices");

  await page.getByRole("link", { name: "Company", exact: true }).click();
  await page.getByLabel("Trades").fill("fencing, painting");
  await page.getByLabel("We can post a bond").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await shot(page, "02-company");

  await page.getByRole("link", { name: "Notices", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Fence repair" })).toContainText("Not read yet");
  await page.getByRole("link", { name: /Fence repair/ }).click();
  await expect(standing(page)).toHaveText("Not read yet");
  await expect(page.locator("#notice-text")).toContainText("Late bids will not be opened.");
  await shot(page, "03-not-read");
  await page.getByRole("button", { name: "Read this notice" }).click();
  await expect(standing(page)).toHaveText(/Waiting in line|Reading/);
  await expect(standing(page)).toHaveText("Reading");
  await shot(page, "04-reading");
  await expect(standing(page)).toHaveText("Ready for you");
  await expect(checklist(page)).toContainText("Suggested: Ask the city");

  // the quote for the meeting runs over a line break in the notice
  const meeting = checklist(page).getByRole("button", { name: /^Meeting: the notice does not say/ });
  await meeting.focus();
  await page.keyboard.press("Enter");
  await expect(meeting).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("mark")).toContainText("February 11, 2030");
  await expect(page.locator("mark")).toBeInViewport();
  await shot(page, "05-ready");

  await checklist(page).getByRole("button", { name: "Correct meeting" }).click();
  const form = page.getByRole("form", { name: "Correct meeting" });
  await form.getByLabel("Do you have to attend?").selectOption("no");
  await form.getByLabel("The sentence in the notice that says so").fill("Attendance is required.");
  await form.getByRole("button", { name: "Keep this change" }).click();
  await expect(form.getByRole("alert")).toHaveText("Those words are not in the notice. Copy them exactly.");

  await page.evaluate(() => {
    const words = document.querySelector("#notice-text")!;
    const node = [...words.childNodes].find((child) => child.textContent!.includes("strongly recommended"))!;
    const start = node.textContent!.indexOf("Attendance is");
    getSelection()!.setBaseAndExtent(node, start, node, node.textContent!.indexOf("recommended.", start) + 12);
  });
  await form.getByRole("button", { name: "Use the words I selected in the notice" }).click();
  await shot(page, "06-correcting");
  await form.getByRole("button", { name: "Keep this change" }).click();
  await expect(checklist(page)).toContainText("Changed by you, not saved yet.");
  await expect(page.getByRole("button", { name: /^Approve/ })).toBeDisabled();
  await page.getByLabel("Your call").selectOption("bid");
  await page.getByRole("button", { name: "Save corrections" }).click();
  await expect(page.getByText("Corrections saved.")).toBeVisible();
  await expect(checklist(page)).toContainText("Call: Bid");
  await expect(standing(page)).toHaveText("Decided");

  await page.getByRole("button", { name: "Approve: Bid" }).click();
  await expect(checklist(page)).toContainText(/Approved by Rosa Sample, .* [ap]m\./);
  const history = page.getByRole("region", { name: "History" });
  await expect(history.locator("ol > li")).toHaveCount(2);
  await expect(history).toContainText(/Rosa Sample corrected on .*[ap]m\. Call: Bid\./);
  await expect(history).toContainText("changed to Meeting: optional, February 11, 2030, 10:00 am");
  await expect(history).toContainText("Call: Ask the city, changed to Bid");
  await shot(page, "07-history");

  await page.getByRole("link", { name: "Notices", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Fence repair" })).toContainText("Decided: Bid");
});

test("a notice that carries markup is shown as words and runs nothing", async () => {
  let dialogs = 0;
  page.on("dialog", (dialog) => { dialogs++; void dialog.dismiss(); });
  await read(page, "hostile-1");
  await expect(standing(page)).toHaveText("Ready for you");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(HOSTILE);
  await expect(page.locator("#notice-text")).toContainText(HOSTILE);
  await checklist(page).getByRole("button", { name: /^Bond or insurance/ }).click();
  await expect(page.locator("mark")).toHaveText(HOSTILE);
  await expect(page.locator("main script, main img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();
  expect(dialogs).toBe(0);
  // nothing in the notice could decide for the person
  await expect(page.getByRole("region", { name: "History" })).toContainText("Nobody has decided yet.");
  await shot(page, "08-hostile");
});

test("a failed reading says why and can be tried again", async () => {
  await read(page, "fail-1");
  await expect(standing(page)).toHaveText("Reading failed");
  await expect(checklist(page)).toContainText("the model's reply could not be read");
  await shot(page, "09-failed");
  await page.getByRole("button", { name: "Try reading it again" }).click();
  await expect(standing(page)).toHaveText(/Waiting in line|Reading/);
  await expect(standing(page)).toHaveText("Reading failed");
  await page.goto("/");
  await expect(page.getByRole("listitem").filter({ hasText: "Snow removal" })).toContainText("could not be read");
  await shot(page, "10-inbox");
});

test("two people decide: the second is told who decided and keeps their edits", async ({ browser }) => {
  await page.goto("/company");
  await page.getByRole("button", { name: "Make an invite link" }).click();
  const link = await page.getByLabel(/^Send this link/).inputValue();
  await read(page, "race-1");
  await expect(standing(page)).toHaveText("Ready for you");

  const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const phone = await other.newPage();
  await phone.goto(new URL(link).pathname);
  await signUp(phone, "Dev Sample");
  await phone.getByRole("button", { name: "Join the company" }).click();
  await phone.goto("/notices/race-1");
  await phone.getByRole("button", { name: "Correct due date" }).click();
  await phone.getByLabel("Time, if given").fill("15:00");
  await phone.getByRole("button", { name: "Keep this change" }).click();

  await page.getByRole("button", { name: /^Approve/ }).click();
  await expect(page.getByText("Approved.")).toBeVisible();

  await phone.getByRole("button", { name: "Save corrections" }).click();
  await expect(phone.getByRole("alert")).toContainText("Rosa Sample decided this while you were looking: approved");
  await expect(phone.getByRole("alert")).toContainText("Your changes are still here and are not saved.");
  await expect(phone.locator("#checklist")).toContainText("Due March 3, 2030, 3:00 pm");
  await shot(phone, "11-beaten");

  // the quote is visible on a phone, and tapping it goes to the sentence and back
  await phone.getByRole("button", { name: /^Meeting: you must attend/ }).click();
  await expect(phone.locator("mark")).toBeInViewport();
  const back = phone.getByRole("button", { name: "Back to the checklist" });
  await expect(back).toBeInViewport();
  // scrolling up without it leaves nothing on top of the checklist
  await phone.evaluate(() => scrollTo(0, 0));
  await expect(back).not.toBeInViewport({ timeout: 5000 });
  await phone.locator("mark").scrollIntoViewIfNeeded();
  await back.click();
  await expect(phone.locator("#checklist")).toBeFocused();

  await phone.getByRole("button", { name: "Save corrections" }).click();
  await expect(phone.getByText("Corrections saved.")).toBeVisible();
  await expect(phone.locator("#checklist")).toContainText("Corrected by Dev Sample");
  await other.close();
});

test("loading, a server error and an empty list each say so", async () => {
  let fail = true;
  await page.route("**/api/notices?*", async (route) => {
    if (!fail) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({ status: 500, json: { error: "server_error" } });
  });
  await page.goto("/");
  await expect(page.getByText("Loading notices...")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("The server had a problem.");
  await shot(page, "12-error");
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: /Pest control/ })).toBeVisible();
  await page.unroute("**/api/notices?*");
  await page.goto("/?status=corrected&page=9");
  await expect(page.getByText("There is nothing on this page.")).toBeVisible();
});

test("no sideways scroll from 360 to 1440, and type stays at working size", async () => {
  for (const path of ["/", "/company", "/notices/fence-1", "/notices/hostile-1"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
    for (let width = 360; width <= 1440; width += 20) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(() => {
        const page = document.documentElement;
        const source = document.querySelector(".source");
        return Math.max(page.scrollWidth - page.clientWidth, source ? source.scrollWidth - source.clientWidth : 0);
      });
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
    const size = (selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(await size("h1")).toBeLessThanOrEqual(32);
    expect(await size("body")).toBe(16);
  }
});

import { expect, test, type Browser, type Page } from "@playwright/test";

const errors: string[] = [];

/** Opens a separate browser session and signs a new person up. */
async function join(browser: Browser, firstName: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await signUp(page, firstName);
  return page;
}

async function signUp(page: Page, firstName: string) {
  const username = `${firstName.toLowerCase()}${Date.now()}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Get started" }).click();
  await page.getByRole("tab", { name: "Sign up" }).click();
  const form = page.getByRole("tabpanel");
  await form.getByLabel("First name").fill(firstName);
  await form.getByLabel("Username").fill(username);
  await form.getByLabel("Email").fill(`${username}@example.com`);
  await form.getByLabel("Password", { exact: true }).fill("correct horse");
  await form.getByLabel("Repeat the password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: `Hello ${firstName}` })).toBeVisible();
}

async function ask(page: Page, title: string) {
  const data = { title, description: "Asked straight through the API.", subjectId: 1 };
  expect((await page.request.post("/api/questions", { data })).status()).toBe(201);
}

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" }).first();

test.afterEach(() => {
  expect(errors.splice(0)).toEqual([]);
});

test("a question is asked, answered and solved", async ({ browser }) => {
  const title = `How does quicksort choose a pivot? ${Date.now()}`;
  const asha = await join(browser, "Asha");
  await mainNav(asha).getByRole("link", { name: "Ask Question" }).click();
  await asha.getByRole("button", { name: "Post question" }).click();
  await expect(asha.getByText("Please select a subject")).toBeVisible();
  await asha.getByRole("combobox", { name: "Subject" }).click();
  await asha.getByRole("option", { name: "Computer Science" }).click();
  await asha.getByLabel("Title").fill(title);
  await asha.getByLabel("Details").fill("I understand partitioning, but not how to pick the pivot.");
  await asha.getByRole("button", { name: "Post question" }).click();
  await expect(asha.getByRole("heading", { name: title })).toBeVisible();

  const ben = await join(browser, "Ben");
  await ben.getByRole("searchbox").fill(title);
  await ben.getByRole("searchbox").press("Enter");
  await ben.getByRole("link", { name: title }).click();
  await ben.getByLabel("Your answer").fill("Take the median of the first, middle and last element.");
  await ben.getByRole("button", { name: "Post answer" }).click();
  await expect(ben.getByRole("heading", { name: "1 answer" })).toBeVisible();

  await asha.reload();
  await asha.getByRole("button", { name: "This solved it" }).click();
  await expect(asha.getByText("Accepted")).toBeVisible();

  await mainNav(ben).getByRole("link", { name: "Profile" }).click();
  await expect(ben.getByText("Points").locator("..")).toContainText("25");
});

test("a live help request is taken and finished", async ({ browser }) => {
  const title = `Proof by induction ${Date.now()}`;
  const chen = await join(browser, "Chen");
  await mainNav(chen).getByRole("link", { name: "Live Help" }).click();
  await chen.getByRole("combobox", { name: "Subject" }).click();
  await chen.getByRole("option", { name: "Mathematics" }).click();
  await chen.getByLabel("What do you need help with?").fill(title);
  await chen.getByRole("button", { name: "Request help" }).click();
  await expect(chen.getByRole("listitem").filter({ hasText: title })).toContainText("Waiting for a helper");

  const dora = await join(browser, "Dora");
  await mainNav(dora).getByRole("link", { name: "Live Help" }).click();
  const request = dora.getByRole("listitem").filter({ hasText: title });
  await request.getByRole("button", { name: "Offer help" }).click();
  await request.getByLabel("Link to your call").fill("https://meet.example.com/induction");
  await request.getByRole("button", { name: "Send link" }).click();
  await expect(request).toContainText("In progress");

  await chen.reload();
  const mine = chen.getByRole("listitem").filter({ hasText: title });
  await expect(mine.getByRole("link", { name: "Join the call" })).toHaveAttribute(
    "href",
    "https://meet.example.com/induction",
  );
  await mine.getByRole("button", { name: "Mark as done" }).click();
  await expect(mine).toContainText("Done");
});

test("what you typed survives a reload and an expired sign-in", async ({ browser }) => {
  const page = await join(browser, "Finn");
  const username = (await (await page.request.get("/api/user")).json()).username;
  await page.goto("/ask-question");
  await page.getByLabel("Title").fill("Why is the sky blue at noon?");
  await page.reload();
  await expect(page.getByLabel("Title")).toHaveValue("Why is the sky blue at noon?");

  await page.context().clearCookies();
  await page.reload();
  const form = page.getByRole("tabpanel");
  await form.getByLabel("Username").fill(username);
  await page.getByRole("tab", { name: "Sign up" }).click();
  await page.getByRole("tab", { name: "Sign in" }).click();
  await expect(form.getByLabel("Username")).toHaveValue(username);
  await form.getByLabel("Password").fill("correct horse");
  await form.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Why is the sky blue at noon?");
});

test("a server that can't be reached doesn't look like being signed out", async ({ browser }) => {
  const page = await join(browser, "Gita");
  await page.route("**/api/user", (route) => route.fulfill({ status: 502, body: "Bad gateway" }));
  await page.goto("/profile");
  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await page.unroute("**/api/user");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Gita" })).toBeVisible();
});

test("losing the connection while starting doesn't look like being signed out", async ({ browser }) => {
  const page = await join(browser, "Jaya");
  await page.route("**/api/user", async (route) => {
    await page.context().setOffline(true);
    await route.abort();
  });
  await page.goto("/profile");
  await page.waitForTimeout(1500); // past the first retry
  await expect(page.getByRole("status")).toBeVisible();
  await page.unroute("**/api/user");
  await page.context().setOffline(false);
  await expect(page.getByRole("heading", { name: "Jaya" })).toBeVisible();
});

test("signing out hides the pages again", async ({ browser }) => {
  const page = await join(browser, "Eve");
  await mainNav(page).getByRole("link", { name: "Community" }).click();

  // Every page reloads the account. Here that reply is so slow that it arrives after signing out.
  const account = await (await page.request.get("/api/user")).json();
  let arrive = () => {};
  const slow = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/api/user", async (route) => {
    await slow;
    await route.fulfill({ json: account });
  });
  const reload = page.waitForRequest("**/api/user");
  await mainNav(page).getByRole("link", { name: "Dashboard" }).click();
  await reload;
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  arrive();
  await page.waitForTimeout(500);
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  await page.unroute("**/api/user");

  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Sign in or create an account" })).toBeVisible();
});

test("signing out of a page other than the first one goes back to the start", async ({ browser }) => {
  const page = await join(browser, "Kofi");
  await mainNav(page).getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("a profile that is saved too late doesn't sign you back in", async ({ browser }) => {
  const page = await join(browser, "Noor");
  await mainNav(page).getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  let arrive = () => {};
  let signedOut = false;
  const slow = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/api/user", async (route) => {
    if (route.request().method() !== "PATCH") {
      if (!signedOut) await route.continue();
      return; // No answer after signing out, or it would hide the mistake again.
    }
    const response = await route.fetch();
    await slow;
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  signedOut = true;
  arrive();
  await page.waitForTimeout(500);
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
});

test("coming back to a tab shows who is signed in now", async ({ browser }) => {
  const page = await join(browser, "Omar");
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Sign out" }).click();
  await signUp(other, "Priya");
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { name: "Hello Priya" })).toBeVisible();
});

test("switching accounts in one tab leaves nothing behind in the other", async ({ browser }) => {
  const title = `Hana's question ${Date.now()}`;
  const page = await join(browser, "Hana");
  await ask(page, title);
  await mainNav(page).getByRole("link", { name: "Live Help" }).click();
  await page.getByLabel("What do you need help with?").fill("Hana's draft");
  await mainNav(page).getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Sign out" }).click();
  await signUp(other, "Ivan");

  await page.route("**/api/me/**", () => {}); // never answers, so only what was kept can show up
  await mainNav(page).getByRole("link", { name: "Live Help" }).click();
  await expect(page.getByRole("link", { name: "Your profile" })).toContainText("Ivan");
  await expect(page.getByLabel("What do you need help with?")).toHaveValue("");
  await mainNav(page).getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("heading", { name: "Ivan" })).toBeVisible();
  await expect(page.getByRole("tabpanel").getByRole("status")).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
});

test("searching keeps the chosen subject", async ({ browser }) => {
  const page = await join(browser, "Lena");
  await page.addInitScript(() => Reflect.deleteProperty(URLSearchParams.prototype, "size")); // Safari 16 has no size
  await page.goto("/community");
  await page.getByRole("button", { name: "Physics" }).click();
  await expect(page).toHaveURL(/\/community\?subject=4$/);
  await page.getByRole("searchbox").fill("gravity");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByText("Results for “gravity”")).toBeVisible();
  await expect(page.getByRole("button", { name: "Physics" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/community\?subject=4$/);

  // A form whose subjects can't be loaded says so.
  await page.route("**/api/subjects", (route) => route.fulfill({ status: 502, body: "Bad gateway" }));
  await page.goto("/ask-question");
  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await page.unroute("**/api/subjects");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("combobox", { name: "Subject" }).click();
  await expect(page.getByRole("option", { name: "Physics" })).toBeVisible();
});

test("long lists can be read to the end", async ({ browser }) => {
  const list = `List ${Date.now()}`;
  const page = await join(browser, "Mina");
  for (let i = 1; i <= 21; i++) await ask(page, `${list} question ${i}.`);
  const cards = page.getByRole("link", { name: list });

  await page.goto(`/community?${new URLSearchParams({ search: list })}`);
  await expect(cards).toHaveCount(20);
  await ask(page, `${list} question 22.`); // pushes question 2 on to the second page as well
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.getByRole("link", { name: `${list} question 1.` })).toBeVisible();
  await expect(page.getByRole("link", { name: `${list} question 2.` })).toHaveCount(1);

  await mainNav(page).getByRole("link", { name: "Profile" }).click();
  await expect(cards).toHaveCount(20);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(cards).toHaveCount(22);
});

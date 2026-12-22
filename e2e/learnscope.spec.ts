import { expect, test, type Browser, type Page } from "@playwright/test";

const errors: string[] = [];

/** Opens a separate browser session and signs a new person up. */
async function join(browser: Browser, firstName: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const username = `${firstName.toLowerCase()}${Date.now()}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Get started" }).click();
  await page.getByRole("tab", { name: "Sign up" }).click();
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(`${username}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByLabel("Repeat the password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: `Hello ${firstName}` })).toBeVisible();
  return page;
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

test("signing out hides the pages again", async ({ browser }) => {
  const page = await join(browser, "Eve");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Sign in or create an account" })).toBeVisible();
});

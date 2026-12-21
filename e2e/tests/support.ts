import { expect, test as base, type Browser, type Page } from '@playwright/test';

export const PASSWORD = 'Campus123';
export const CAMPUS_TIMEZONE = 'Asia/Kolkata';

export const USERS = {
  admin: 'admin@campus.test',
  faculty: 'faculty@campus.test',
  student: 'student@campus.test',
  student2: 'student2@campus.test',
} as const;
export type DemoUser = keyof typeof USERS;

/** Campus-local date (YYYY-MM-DD) `days` from today, as the seed data counts days. */
export function campusDate(days: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CAMPUS_TIMEZONE }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

export async function signIn(page: Page, who: DemoUser): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USERS[who]);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Signing in leaves the login page (the header may be folded away on small screens).
  await expect(page).not.toHaveURL(/\/login/);
}

/** A signed-in page in its own browser context (own cookies), for multi-user flows. */
export async function pageAs(browser: Browser, who: DemoUser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, who);
  return page;
}

/** Every test starts from the demo seed data. */
export const test = base.extend<{ freshData: void }>({
  freshData: [
    async ({ request }, use) => {
      const res = await request.post('http://127.0.0.1:4101/reset');
      expect(res.status(), 'reset the e2e database').toBe(204);
      await use();
    },
    { auto: true },
  ],
});

export { expect };

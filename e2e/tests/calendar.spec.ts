import type { Page } from '@playwright/test';
import { campusDate, expect, signIn, test } from './support';

/** Pages the calendar forward until the given campus date is on screen. */
async function showDate(page: Page, date: string): Promise<void> {
  // The calendar loads lazily; wait for its grid before paging.
  await expect(page.locator('.fc-timegrid-col[data-date]').first()).toBeVisible();
  const column = page.locator(`.fc-timegrid-col[data-date="${date}"]`);
  for (let i = 0; i < 3 && !(await column.isVisible()); i += 1) {
    const title = await page.locator('.fc-toolbar-title').textContent();
    await page.locator('.fc-next-button').click();
    await expect(page.locator('.fc-toolbar-title')).not.toHaveText(title ?? '');
  }
  await expect(column).toBeVisible();
}

/** Drags across a day column from one slot time to another (HH:mm, campus time). */
async function dragSlots(page: Page, date: string, from: string, to: string): Promise<void> {
  const column = await page.locator(`.fc-timegrid-col[data-date="${date}"]`).boundingBox();
  const startLane = page.locator(`.fc-timegrid-slot-lane[data-time="${from}:00"]`);
  const endLane = page.locator(`.fc-timegrid-slot-lane[data-time="${to}:00"]`);
  await startLane.scrollIntoViewIfNeeded();
  const start = await startLane.boundingBox();
  const end = await endLane.boundingBox();
  if (!column || !start || !end) throw new Error('calendar slots not on screen');

  const x = column.x + column.width / 2;
  await page.mouse.move(x, start.y + 2);
  await page.mouse.down();
  await page.mouse.move(x, (start.y + end.y) / 2, { steps: 5 });
  // Ends inside the slot just before `to`, so the selection stops at `to`.
  await page.mouse.move(x, end.y - 2, { steps: 5 });
  await page.mouse.up();
}

test('dragging across free time on a room calendar opens a prefilled booking', async ({ page }) => {
  // The seed data books Seminar Room 101 for someone else, 14:00–15:00 two days from now.
  const date = campusDate(2);
  await signIn(page, 'student2');
  await page.goto('/rooms');
  await page.getByRole('link', { name: 'Seminar Room 101' }).click();
  await expect(page.getByRole('heading', { name: 'Schedule' })).toBeVisible();
  await showDate(page, date);

  const column = page.locator(`.fc-timegrid-col[data-date="${date}"]`);
  // Another person's booking shows only as busy time.
  await expect(column.getByText('Booked', { exact: true })).toBeVisible();
  await expect(column.getByText('Project group meeting')).toHaveCount(0);

  await dragSlots(page, date, '10:00', '11:30');

  await expect(page.getByRole('heading', { name: 'Book Seminar Room 101' })).toBeVisible();
  await expect(page.getByLabel('Date')).toHaveValue(date);
  await expect(page.getByLabel('Start time')).toHaveValue('10:00');
  await expect(page.getByLabel('End time')).toHaveValue('11:30');
  await page.getByLabel('Purpose').fill('Club meeting');
  await page.getByRole('button', { name: 'Book room' }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();

  // Back on the room calendar, the new booking is labelled as the viewer's own.
  await page.goto('/rooms');
  await page.getByRole('link', { name: 'Seminar Room 101' }).click();
  await showDate(page, date);
  await expect(
    page.locator(`.fc-timegrid-col[data-date="${date}"]`).getByText('Your booking: Club meeting'),
  ).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the menu folds away and the calendar shows one day', async ({ page }) => {
    await signIn(page, 'student');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav).toBeHidden();

    await page.getByRole('button', { name: 'Menu' }).click();
    await nav.getByRole('link', { name: 'Rooms', exact: true }).click();
    await expect(nav).toBeHidden();

    await page.getByRole('link', { name: 'Seminar Room 101' }).click();
    await expect(page.locator('.fc-timeGridDay-view')).toBeVisible();
    await expect(page.locator('.fc-timegrid-col[data-date]')).toHaveCount(1);
  });
});

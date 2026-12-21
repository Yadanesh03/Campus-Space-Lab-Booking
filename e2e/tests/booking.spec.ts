import { campusDate, expect, pageAs, signIn, test } from './support';

test('a student finds a free room and books it', async ({ page }) => {
  const date = campusDate(4);
  await signIn(page, 'student');

  await page.getByRole('link', { name: 'Find a free room' }).first().click();
  const search = page.getByRole('form', { name: 'Search free rooms' });
  await search.getByLabel('Date', { exact: true }).fill(date);
  await search.getByLabel('From', { exact: true }).selectOption('10:00');
  await search.getByLabel('To', { exact: true }).selectOption('11:00');
  await search.getByRole('button', { name: 'Search' }).click();

  const results = page.getByRole('list', { name: 'Free rooms' });
  await expect(results.getByText('Seminar Room 102')).toBeVisible();
  // The inactive room never shows up as free.
  await expect(results.getByText('Old Drafting Room')).toHaveCount(0);
  await results.getByRole('link', { name: 'Book Seminar Room 102' }).click();

  await expect(page.getByRole('heading', { name: 'Book Seminar Room 102' })).toBeVisible();
  await expect(page.getByLabel('Date')).toHaveValue(date);
  await expect(page.getByLabel('Start time')).toHaveValue('10:00');
  await expect(page.getByLabel('End time')).toHaveValue('11:00');
  await page.getByLabel('Purpose').fill('Study group');
  await page.getByRole('button', { name: 'Book room' }).click();

  await expect(page.getByRole('heading', { name: 'Seminar Room 102' })).toBeVisible();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'My bookings' }).first().click();
  await expect(page.getByText('Study group')).toBeVisible();

  // The room's search no longer lists it for that slot.
  await page.goto(`/availability?date=${date}&start=10:00&end=11:00`);
  await expect(
    page.getByRole('list', { name: 'Free rooms' }).getByText('Seminar Room 101'),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Free rooms' }).getByText('Seminar Room 102'),
  ).toHaveCount(0);
});

test('booking an occupied slot shows the conflict on the form', async ({ page }) => {
  // The seed data books Seminar Room 101 for 14:00–15:00 two days from now.
  await signIn(page, 'student2');
  await page.getByRole('link', { name: 'Rooms', exact: true }).first().click();
  await page.getByRole('link', { name: 'Seminar Room 101' }).click();
  await page.getByRole('link', { name: 'Book this room' }).click();

  await page.getByLabel('Date').fill(campusDate(2));
  await page.getByLabel('Start time').selectOption('14:30');
  await page.getByLabel('End time').selectOption('15:30');
  await page.getByLabel('Purpose').fill('Club meeting');
  await page.getByRole('button', { name: 'Book room' }).click();

  await expect(page.getByRole('alert')).toContainText(
    'This room is already booked for part of that time',
  );
  await expect(page.getByRole('heading', { name: 'Book Seminar Room 101' })).toBeVisible();

  // Moving to a free slot books fine.
  await page.getByLabel('Start time').selectOption('15:00');
  await page.getByLabel('End time').selectOption('16:00');
  await page.getByRole('button', { name: 'Book room' }).click();
  await expect(page.getByText('Approved', { exact: true })).toBeVisible();
});

test('a lab request is approved by an admin and the student is notified', async ({ browser }) => {
  const student = await pageAs(browser, 'student');
  await student.goto('/rooms');
  await student.getByRole('link', { name: 'Physics Lab' }).click();
  await student.getByRole('link', { name: 'Book this room' }).click();
  await student.getByLabel('Date').fill(campusDate(4));
  await student.getByLabel('Start time').selectOption('13:00');
  await student.getByLabel('End time').selectOption('14:00');
  await student.getByLabel('Purpose').fill('Optics experiment');
  await student.getByRole('button', { name: 'Request booking' }).click();
  await expect(student.getByText('Pending approval', { exact: true })).toBeVisible();
  const bookingUrl = student.url();

  const admin = await pageAs(browser, 'admin');
  await admin.getByRole('link', { name: 'Approvals' }).first().click();
  const request = admin.getByRole('listitem').filter({ hasText: 'Optics experiment' });
  await request.getByRole('button', { name: 'Approve' }).click();
  await request.getByLabel('Note (optional)').fill('Bring lab coats');
  await request.getByRole('button', { name: 'Confirm approval' }).click();
  await expect(admin.getByText('Optics experiment')).toHaveCount(0);

  await student.reload();
  const bell = student.getByRole('button', { name: 'Notifications, 1 unread' });
  await expect(bell).toBeVisible();
  await bell.click();
  const notification = student
    .getByRole('region', { name: 'Notifications' })
    .getByRole('button', { name: /Physics Lab.*was approved\. Note: Bring lab coats/ });
  await notification.click();
  expect(student.url()).toBe(bookingUrl);
  await expect(student.getByText('Approved', { exact: true })).toBeVisible();
  await expect(student.getByRole('button', { name: 'Notifications' })).toBeVisible();
});

test('a blackout cancels the bookings it covers and tells their owners', async ({ browser }) => {
  // The seed data books Seminar Room 101 for the student, 14:00–15:00 two days from now.
  const day = campusDate(2);
  const admin = await pageAs(browser, 'admin');
  await admin.getByRole('link', { name: 'Blackouts' }).first().click();
  await admin
    .getByLabel('Room', { exact: true })
    .selectOption({ label: 'Seminar Room 101 (Main Block)' });
  await admin.getByLabel('Start date').fill(day);
  await admin.getByLabel('Start time').selectOption('12:00');
  await admin.getByLabel('End date').fill(day);
  await admin.getByLabel('End time').selectOption('18:00');
  await admin.getByLabel('Reason').fill('Projector replacement');
  await admin.getByRole('button', { name: 'Preview affected bookings' }).click();

  const preview = admin.getByRole('region', { name: 'Preview' });
  await expect(preview).toContainText('1 booking will be cancelled');
  await expect(preview).toContainText('Sara Student');
  await preview.getByRole('button', { name: 'Confirm and cancel 1' }).click();
  await expect(admin.getByText('Projector replacement')).toBeVisible();

  const student = await pageAs(browser, 'student');
  await student.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await student
    .getByRole('region', { name: 'Notifications' })
    .getByRole('button', { name: /Seminar Room 101.*Projector replacement/ })
    .click();
  await expect(student.getByText('Cancelled', { exact: true })).toBeVisible();
  await expect(
    student.getByRole('definition').filter({ hasText: 'Room unavailable (blackout)' }),
  ).toBeVisible();

  // The window stays closed to new bookings.
  await student.goto('/rooms');
  await student.getByRole('link', { name: 'Seminar Room 101' }).click();
  await student.getByRole('link', { name: 'Book this room' }).click();
  await student.getByLabel('Date').fill(day);
  await student.getByLabel('Start time').selectOption('14:00');
  await student.getByLabel('End time').selectOption('15:00');
  await student.getByLabel('Purpose').fill('Project group meeting');
  await student.getByRole('button', { name: 'Book room' }).click();
  await expect(student.getByRole('alert')).toContainText('This room is unavailable');
  await expect(student.getByRole('alert')).toContainText('Projector replacement');
});

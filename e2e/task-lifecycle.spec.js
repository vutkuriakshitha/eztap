// The whole EZTAP story with two real users, in two separate browsers:
// sign up -> post -> apply -> hire -> private contact -> start -> done -> complete -> review -> vouch.
import { test, expect } from '@playwright/test';

const stamp = Date.now();
const customer = { name: 'Asha Rao', email: `asha${stamp}@example.com`, password: 'secret123' };
const helper = { name: 'Vikram Shah', email: `vikram${stamp}@example.com`, password: 'secret123' };
const title = `Fix kitchen tap ${stamp}`;

const AUTH = 'http://127.0.0.1:9099/emulator/v1/projects/demo-eztap';

// Click the email-verification link that the Auth emulator "sent".
async function verifyEmail(page, email) {
  const { oobCodes } = await (await fetch(`${AUTH}/oobCodes`)).json();
  const code = oobCodes.filter((c) => c.email === email && c.requestType === 'VERIFY_EMAIL').pop();
  await page.goto(`/reset-password?mode=verifyEmail&oobCode=${code.oobCode}`);
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
}

async function signUp(page, who, asHelper) {
  await page.goto('/signup');
  if (asHelper) await page.getByRole('button', { name: 'I want to earn as a helper' }).click();
  await page.getByLabel('Full name').fill(who.name);
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  // First visit shows the welcome tour.
  await page.getByRole('button', { name: 'Skip tour' }).click();
  await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
}

test('customer and helper complete a task end to end', async ({ browser }) => {
  const c = await (await browser.newContext()).newPage();
  const h = await (await browser.newContext()).newPage();

  // 1. Both sign up.
  await signUp(c, customer, false);
  await signUp(h, helper, true);
  await verifyEmail(h, helper.email);

  // 2. Customer posts a task with private contact details.
  await c.goto('/post-task');
  await c.getByLabel('Task title').fill(title);
  await c.getByLabel('Category').selectOption('Plumbing');
  await c.getByLabel('Description').fill('The kitchen tap has been leaking for two days.');
  await c.getByLabel('Your budget (₹)').fill('600');
  await c.getByLabel('Area or landmark (optional, shown publicly)').fill('Gachibowli');
  await c.getByLabel('Full address (optional)').fill('Flat 12, Road 4, Gachibowli');
  await c.getByLabel('Your mobile number (optional)').fill('98765 43210');
  await c.getByRole('button', { name: 'Post Task' }).click();
  await expect(c.getByRole('heading', { name: title })).toBeVisible();
  const taskUrl = c.url();

  // 3. Helper finds it by category and applies. The private address is not shown yet.
  await h.goto('/browse-tasks?category=Plumbing');
  await h.getByRole('link', { name: new RegExp(title) }).click();
  await expect(h.getByText('Flat 12, Road 4')).toHaveCount(0);
  await h.getByLabel('Message to the customer (optional)').fill('I can come today evening.');
  await h.getByRole('button', { name: 'Apply Now' }).click();
  await expect(h.getByText('Application sent!')).toBeVisible();

  // 4. Customer gets a notification and hires the helper.
  await c.reload();
  await expect(c.getByRole('button', { name: 'Notifications' })).toContainText('1');
  await expect(c.getByText('I can come today evening.')).toBeVisible();
  await c.getByRole('button', { name: 'Hire' }).click();
  await expect(c.getByText(`${helper.name} has been hired.`)).toBeVisible();

  // 5. The hired helper now sees the private contact details, live, and starts work.
  await h.goto(taskUrl);
  await expect(h.getByText('Flat 12, Road 4, Gachibowli')).toBeVisible();
  await expect(h.getByRole('link', { name: '9876543210' })).toBeVisible();
  await h.getByRole('button', { name: 'Start Work' }).click();
  await expect(h.getByRole('button', { name: "I've finished the work" })).toBeVisible();
  await h.getByRole('button', { name: "I've finished the work" }).click();
  await expect(h.getByText('Waiting for the customer to confirm.')).toBeVisible();

  // 6. Customer sees the update without refreshing, completes, reviews and vouches.
  await expect(c.getByText(`${helper.name} says the work is finished.`)).toBeVisible();
  await c.getByRole('button', { name: 'Mark as Completed' }).click();
  await c.getByLabel('Rating').selectOption('5');
  await c.getByLabel('Review (optional)').fill('Quick and tidy work.');
  await c.getByRole('button', { name: 'Submit Review' }).click();
  await expect(c.getByText('your review has been submitted')).toBeVisible();

  await c.getByRole('link', { name: `vouch for ${helper.name}` }).click();
  await c.getByLabel('You hired this helper. Say how it went (optional)').fill('Reliable.');
  await c.getByRole('button', { name: /Vouch for/ }).click();
  await expect(c.getByText('your vouch is now on their profile')).toBeVisible();

  // 7. The helper's public profile shows the review.
  await h.goto(c.url());
  await expect(h.getByText('Quick and tidy work.')).toBeVisible();
});

test('a hired helper can withdraw and the customer can cancel', async ({ browser }) => {
  const c = await (await browser.newContext()).newPage();
  const h = await (await browser.newContext()).newPage();
  await signUp(c, { ...customer, email: `c2${stamp}@example.com` }, false);
  await signUp(h, { ...helper, email: `h2${stamp}@example.com` }, true);
  await verifyEmail(h, `h2${stamp}@example.com`);

  await c.goto('/post-task');
  await c.getByLabel('Task title').fill(`Paint a door ${stamp}`);
  await c.getByLabel('Description').fill('One wooden door needs a fresh coat of paint.');
  await c.getByLabel('Your budget (₹)').fill('900');
  await c.getByRole('button', { name: 'Post Task' }).click();
  await expect(c).toHaveURL(/\/tasks\//);
  const taskUrl = c.url();

  await h.goto(taskUrl);
  await h.getByRole('button', { name: 'Apply Now' }).click();
  await expect(h.getByText('Application sent!')).toBeVisible();

  await c.reload();
  await c.getByRole('button', { name: 'Hire' }).click();
  await expect(c.getByText('has been hired.')).toBeVisible();

  h.once('dialog', (d) => d.accept());
  await h.reload();
  await h.getByRole('button', { name: 'Withdraw' }).click();
  await expect(h.getByText('You have withdrawn from this task.')).toBeVisible();

  // The task is open again for the customer (live update), who then cancels it.
  await expect(c.locator('.status-pill')).toHaveText('Open');
  c.once('dialog', (d) => d.accept());
  await c.getByRole('button', { name: 'Cancel task' }).click();
  await expect(c.locator('.status-pill')).toHaveText('Cancelled');
});

test('unknown pages show a 404 page', async ({ page }) => {
  await page.goto('/this-does-not-exist');
  await expect(page.getByText('Page not found')).toBeVisible();
});

test('if the profile cannot be saved at sign-up, the user gets a retry button, not a frozen page', async ({ page }) => {
  // Block the database while signing up (the login itself still works).
  await page.route('**://127.0.0.1:8080/**', (route) => route.abort());
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Nisha Iyer');
  await page.getByLabel('Email').fill(`nisha${stamp}@example.com`);
  await page.getByLabel('Password').fill('secret123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'We could not finish setting up your account' })).toBeVisible({ timeout: 45_000 });

  // Database back: "Try again" finishes the setup with the choices from sign-up.
  await page.unroute('**://127.0.0.1:8080/**');
  await page.getByRole('button', { name: 'Try again' }).first().click();
  await expect(page.getByRole('heading', { name: /My Tasks/ })).toBeVisible({ timeout: 30_000 });
});

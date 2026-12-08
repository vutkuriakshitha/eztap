// Checks that prove a helper is real, and the report -> suspend flow.
import { test, expect } from '@playwright/test';

const AUTH = 'http://127.0.0.1:9099/emulator/v1/projects/demo-eztap';
const DB = 'http://127.0.0.1:8080/v1/projects/demo-eztap/databases/(default)/documents';
const stamp = Date.now();

async function signUp(page, name, email, asHelper) {
  await page.goto('/signup');
  if (asHelper) await page.getByRole('button', { name: 'I want to earn as a helper' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('secret123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByRole('button', { name: 'Skip tour' }).click();
}

async function myUid(page) {
  await page.goto('/admin');
  return (await page.locator('code').last().textContent()).trim();
}

test('a helper must verify their email before applying', async ({ browser }) => {
  const c = await (await browser.newContext()).newPage();
  const h = await (await browser.newContext()).newPage();
  await signUp(c, 'Kiran Das', `kiran${stamp}@example.com`, false);
  await c.goto('/post-task');
  await c.getByLabel('Task title').fill(`Water plants ${stamp}`);
  await c.getByLabel('Description').fill('Water the balcony plants for one week.');
  await c.getByLabel('Your budget (₹)').fill('300');
  await c.getByRole('button', { name: 'Post Task' }).click();
  await expect(c).toHaveURL(/\/tasks\//);

  await signUp(h, 'Farah Khan', `farah${stamp}@example.com`, true);
  await h.goto(c.url());
  await expect(h.getByText('helpers must verify their email before applying')).toBeVisible();
  await expect(h.getByRole('button', { name: 'Apply Now' })).toHaveCount(0);
});

test('a helper verifies their phone with an SMS code and gets the badge', async ({ page }) => {
  await signUp(page, 'Ravi Kumar', `ravi${stamp}@example.com`, true);
  await expect(page.getByText('1 of 5 checks done').or(page.getByText('0 of 5 checks done'))).toBeVisible();
  await page.getByLabel('Mobile number').first().fill('98765 12345');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByText('Code sent to +91 9876512345')).toBeVisible();

  // The Auth emulator keeps the SMS code instead of sending it.
  const { verificationCodes } = await (await fetch(`${AUTH}/verificationCodes`)).json();
  const code = verificationCodes.filter((v) => v.phoneNumber === '+919876512345').pop().code;
  await page.getByLabel('6-digit code').fill(code);
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('Your phone number is verified.')).toBeVisible();

  // The badge shows on the public profile, and the number does not.
  await page.getByRole('link', { name: 'View my public profile' }).click();
  await expect(page.getByText('📱 Phone verified').first()).toBeVisible();
  await expect(page.getByText('9876512345')).toHaveCount(0);
});

test('a member reports a profile and an admin suspends it', async ({ browser }) => {
  const bad = await (await browser.newContext()).newPage();
  const victim = await (await browser.newContext()).newPage();
  const admin = await (await browser.newContext()).newPage();

  await signUp(bad, 'Shady Seller', `shady${stamp}@example.com`, true);
  const badUid = await myUid(bad);
  await signUp(victim, 'Meera Pillai', `meera${stamp}@example.com`, false);
  await signUp(admin, 'Team Lead', `lead${stamp}@example.com`, false);
  const adminUid = await myUid(admin);

  // Make the third account an admin (in production this is done by hand in the console).
  const res = await fetch(`${DB}/admins?documentId=${adminUid}`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { role: { stringValue: 'admin' } } }),
  });
  expect(res.ok).toBeTruthy();

  // Report.
  await victim.goto(`/helpers/${badUid}`);
  await victim.getByRole('button', { name: 'Report this profile' }).click();
  await victim.getByLabel('What is wrong?').selectOption('scam');
  await victim.getByLabel('Details (optional)').fill('Asked me to pay in advance by UPI.');
  await victim.getByRole('button', { name: 'Send report' }).click();
  await expect(victim.getByText('The EZTAP team will review your report.')).toBeVisible();

  // Admin suspends.
  await admin.reload();
  await admin.goto('/admin');
  await admin.getByRole('tab', { name: 'Reports' }).click();
  await expect(admin.getByText('Asked me to pay in advance by UPI.')).toBeVisible();
  await admin.getByRole('button', { name: 'Suspend account' }).click();
  await expect(admin.getByText('Shady Seller: suspended.')).toBeVisible();

  // The public profile warns everyone, and the suspended user is blocked.
  await victim.reload();
  await expect(victim.getByText('This account is suspended')).toBeVisible();
  await bad.goto('/dashboard');
  await bad.reload();
  await expect(bad.getByText('Your account is suspended by the EZTAP team.').first()).toBeVisible();
});

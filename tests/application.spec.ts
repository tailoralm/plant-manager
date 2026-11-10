import { test, expect } from '@playwright/test';
import knex from 'knex';
import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';
const database = knex({ client: 'pg', connection: process.env.E2E_DATABASE_URL });
test.beforeAll(async () => {
  await database('plants').delete();
  await database('users').delete();
});
test.afterAll(async () => {
  await database.destroy();
});
test('complete plant care workflow with accessible mobile and desktop navigation', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /Content Security Policy|Refused to execute|Refused to apply/.test(message.text())
    )
      errors.push(message.text());
  });
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Taylor Gardener');
  await page.getByLabel('Email address').fill('browser@example.com');
  await page.getByLabel('Password', { exact: true }).fill('A browser test password 123');
  await page.getByLabel('Confirm password').fill('A browser test password 123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A little greener, every day.' })).toBeVisible();
  await page.getByRole('button', { name: 'Create your first space' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Space name').fill('Living room');
  await dialog.getByLabel('Description').fill('A bright window corner.');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Add your first plant' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Plant name').fill('Boston fern');
  await dialog.getByLabel('Description').fill('A green friend beside the window.');
  await dialog.getByLabel('Species').fill('Nephrolepis exaltata');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('heading', { name: 'Boston fern', exact: true }).click();
  await expect(page).toHaveURL(/\/plants\//);
  const plantUrl = page.url();
  const plantId = plantUrl.split('/').at(-1)!;
  await page.goto('/monitoring');
  await page.getByRole('button', { name: 'Create alert', exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Alert name').fill('Fern needs water');
  await dialog
    .getByLabel('Measurement', { exact: false })
    .selectOption({ label: 'Soil humidity (%)' });
  await dialog.getByLabel('Watch').selectOption(`plant:${plantId}`);
  await dialog.getByLabel('Threshold').fill('20');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fern needs water' })).toBeVisible();
  await page.goto(plantUrl);
  await page.getByRole('button', { name: 'Record measurement', exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Measurement', { exact: false })
    .selectOption({ label: 'Soil humidity (%)' });
  await dialog.getByLabel('Value').fill('12');
  await dialog.getByRole('button', { name: 'Record measurement', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('Needs attention', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Measurements', exact: true }).click();
  await expect(page.getByRole('cell', { name: '12 %', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comments', exact: true }).click();
  await page.getByRole('button', { name: 'Add a comment', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your note').fill('Two lovely new fronds today.');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Two lovely new fronds today.')).toBeVisible();
  await page.getByRole('button', { name: 'Edit comment' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your note').fill('Three lovely new fronds today.');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Three lovely new fronds today.')).toBeVisible();
  await page.getByRole('tab', { name: 'Photos', exact: true }).click();
  await page.getByRole('button', { name: 'Add the first photo' }).click();
  dialog = page.getByRole('dialog');
  const image = await sharp({
    create: { width: 300, height: 300, channels: 3, background: '#428959' },
  })
    .png()
    .toBuffer();
  await dialog
    .getByLabel('Choose a photo')
    .setInputFiles({ name: 'fern.png', mimeType: 'image/png', buffer: image });
  await dialog.getByLabel('Caption').fill('Fresh green fronds');
  await dialog.getByRole('button', { name: 'Add photo', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'View Fresh green fronds' }).click();
  await expect(
    page.getByRole('dialog').getByRole('img', { name: 'Fresh green fronds' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close photo' }).click();
  await expect(page.getByRole('button', { name: 'Main photo', exact: true })).toBeVisible();
  await page.goto('/spaces');
  await page.getByRole('button', { name: 'Create space', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Space name').fill('Balcony');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).not.toBeVisible();
  await page.goto(plantUrl);
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Destination').selectOption({ label: 'Balcony' });
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('tab', { name: 'Space history' }).click();
  await expect(page.getByRole('heading', { name: 'Living room', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Balcony', exact: true })).toBeVisible();
  await page.goto('/monitoring');
  await expect(page.getByRole('img', { name: /Measurement trends/ })).toBeVisible();
  await page.getByText(/View chart data/).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Boston fern', exact: true })).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Create type' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Display name').fill('Has new leaves');
  await dialog.getByLabel('Unique key').fill('has_new_leaves');
  await dialog.getByLabel('Value kind').selectOption('boolean');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Has new leaves', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/settings/sensors');
  await expect(page.getByRole('heading', { name: 'Sensors and integrations' })).toBeVisible();
  await page.getByRole('button', { name: 'Add a sensor', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Sensor name').fill('Window sensor');
  await dialog.getByLabel('Tuya device ID').fill('device-fixture');
  await dialog.getByLabel('Numeric status code').fill('humidity_value');
  await dialog.getByLabel('Measurement type').selectOption({ label: 'Soil humidity (%)' });
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Window sensor' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('Fern needs water', { exact: true })).toBeVisible();
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-dashboard.png`,
    fullPage: true,
  });
  const darkAccessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(darkAccessibility.violations).toEqual([]);
  await page.getByLabel('Color theme', { exact: true }).selectOption('light');
  const lightAccessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(lightAccessibility.violations).toEqual([]);
  await page.getByLabel('Color theme', { exact: true }).selectOption('dark');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await expect(page.locator('.garden-banner')).toHaveCSS('display', 'flex');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(19, 34, 27)');
  await expect(page.locator('.sidebar')).toHaveCSS(
    'display',
    testInfo.project.name === 'phone' ? 'none' : 'flex',
  );
  await page.goto('/settings');
  await page.locator('main').getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email address').fill('browser@example.com');
  await page.getByLabel('Password', { exact: true }).fill('A browser test password 123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A little greener, every day.' })).toBeVisible();
  expect(errors).toEqual([]);
});

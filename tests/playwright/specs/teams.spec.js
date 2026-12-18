// End-to-end tests for the main user flows:
//   open the site → register a team → see it in the list → delete it
const { test, expect } = require('@playwright/test');

const uniqueName = (prefix) => `${prefix} ${Date.now()}`;

async function registerTeam(page, name, members = 'Alice, Bob', idea = 'An automated test idea') {
  await page.fill('#team-name', name);
  await page.fill('#members', members);
  await page.fill('#project-idea', idea);
  await page.click('#submit-btn');
}

test.describe('Hackathon app', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('home page loads and the API is healthy', async ({ page }) => {
    await expect(page).toHaveTitle(/Hackathon/i);
    await expect(page.locator('#status-text')).toHaveText('API Connected & Healthy', { timeout: 15_000 });
    await expect(page.locator('#register-form')).toBeVisible();
  });

  test('user can register a team and see it in the list', async ({ page }) => {
    const name = uniqueName('PW Team');
    await registerTeam(page, name, 'Ali, Sara, Usman', 'AI study planner');

    await expect(page.locator('#toast')).toContainText('registered successfully');
    const item = page.locator('.team-item', { hasText: name });
    await expect(item).toBeVisible();
    await expect(item).toContainText('Ali, Sara, Usman');
    await expect(item).toContainText('AI study planner');
  });

  test('form is cleared and stats update after registering', async ({ page }) => {
    const before = Number(await page.locator('#stat-teams').innerText());
    await registerTeam(page, uniqueName('PW Stats'));
    await expect(page.locator('#stat-teams')).toHaveText(String(before + 1));
    await expect(page.locator('#team-name')).toHaveValue('');
  });

  test('duplicate team names are rejected', async ({ page }) => {
    const name = uniqueName('PW Dup');
    await registerTeam(page, name);
    await expect(page.locator('.team-item', { hasText: name })).toBeVisible();

    await registerTeam(page, name);
    await expect(page.locator('#toast')).toContainText('already registered');
  });

  test('user can delete a team', async ({ page }) => {
    const name = uniqueName('PW Delete');
    await registerTeam(page, name);
    const item = page.locator('.team-item', { hasText: name });
    await expect(item).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());   // "Are you sure?" confirm box
    await item.locator('button.btn-danger').click();

    await expect(page.locator('#toast')).toContainText('removed');
    await expect(item).toHaveCount(0);
  });

  test('backend metrics endpoint is exposed for Prometheus', async ({ request }) => {
    const res = await request.get(process.env.API_URL ? `${process.env.API_URL}/metrics` : 'http://localhost:5000/metrics');
    expect(res.ok()).toBeTruthy();
    expect(await res.text()).toContain('http_requests_total');
  });
});

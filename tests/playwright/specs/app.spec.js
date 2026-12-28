// End-to-end tests for all 6 pages of the Hackathon app:
//   Dashboard → Teams (register, search, edit, delete) → Judging → Leaderboard → Schedule → DevOps
const { test, expect } = require('@playwright/test');

const uniqueName = (prefix) => `${prefix} ${Date.now()}`;

async function registerTeam(page, name, { members = 'Alice, Bob', idea = 'An automated test idea', track } = {}) {
  await page.goto('/teams.html');
  await expect(page.locator('#track option')).not.toHaveCount(0);
  await page.fill('#team-name', name);
  await page.fill('#members', members);
  if (track) await page.selectOption('#track', track);
  await page.fill('#project-idea', idea);
  await page.click('#submit-btn');
  await expect(page.locator('.team-item', { hasText: name })).toBeVisible();
}

test.describe('Dashboard and menu', () => {
  test('dashboard loads, the API is healthy and live numbers are shown', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Dashboard/);
    await expect(page.locator('#status-text')).toHaveText('API Connected & Healthy', { timeout: 15_000 });
    await expect(page.locator('#countdown')).not.toBeEmpty();
    await expect(page.locator('#track-chart .track-row')).toHaveCount(5);
    await expect(page.locator('#footer-version')).toContainText('version');
  });

  test('the menu links to all 6 pages', async ({ page }) => {
    await page.goto('/');
    const pages = [['Teams', /Teams/], ['Judging', /Judging/], ['Leaderboard', /Leaderboard/],
      ['Schedule', /Schedule/], ['DevOps', /DevOps/], ['Dashboard', /Dashboard/]];
    for (const [label, title] of pages) {
      await page.click(`.nav a:has-text("${label}")`);
      await expect(page).toHaveTitle(title);
      await expect(page.locator('.nav a.active')).toHaveText(label);
    }
  });
});

test.describe('Teams page', () => {
  test('user can register a team with a track and see it in the list', async ({ page }) => {
    const name = uniqueName('PW Team');
    await registerTeam(page, name, { members: 'Ali, Sara, Usman', idea: 'AI study planner', track: 'Cloud & DevOps' });
    await expect(page.locator('#toast')).toContainText('registered successfully');
    const item = page.locator('.team-item', { hasText: name });
    await expect(item).toContainText('Ali, Sara, Usman');
    await expect(item).toContainText('Cloud & DevOps');
    await expect(item).toContainText('3 member(s)');
    await expect(page.locator('#team-name')).toHaveValue('');
  });

  test('duplicate team names are rejected', async ({ page }) => {
    const name = uniqueName('PW Dup');
    await registerTeam(page, name);
    await page.fill('#team-name', name);
    await page.fill('#members', 'Someone');
    await page.fill('#project-idea', 'Same name again');
    await page.click('#submit-btn');
    await expect(page.locator('#toast')).toContainText('already registered');
  });

  test('search and track filter narrow the list', async ({ page }) => {
    const name = uniqueName('PW Search');
    await registerTeam(page, name, { track: 'Mobile Apps', idea: 'zebra-crossing safety app' });
    await page.fill('#search', 'zebra-crossing');
    await expect(page.locator('.team-item', { hasText: name })).toBeVisible();
    await page.selectOption('#track-filter', 'Web Development');
    await expect(page.locator('.team-item', { hasText: name })).toHaveCount(0);
    await page.selectOption('#track-filter', 'Mobile Apps');
    await expect(page.locator('.team-item', { hasText: name })).toBeVisible();
  });

  test('user can edit a team', async ({ page }) => {
    const name = uniqueName('PW Edit');
    await registerTeam(page, name);
    await page.locator('.team-item', { hasText: name }).locator('button[data-action="edit"]').click();
    await expect(page.locator('#edit-dialog')).toBeVisible();
    await page.fill('#edit-name', `${name} v2`);
    await page.selectOption('#edit-track', 'Web Development');
    await page.click('#edit-save');
    await expect(page.locator('#toast')).toContainText('updated');
    const item = page.locator('.team-item', { hasText: `${name} v2` });
    await expect(item).toBeVisible();
    await expect(item).toContainText('Web Development');
  });

  test('user can delete a team', async ({ page }) => {
    const name = uniqueName('PW Delete');
    await registerTeam(page, name);
    const item = page.locator('.team-item', { hasText: name });
    page.once('dialog', (dialog) => dialog.accept());   // "Are you sure?" confirm box
    await item.locator('button.btn-danger').click();
    await expect(page.locator('#toast')).toContainText('removed');
    await expect(item).toHaveCount(0);
  });
});

test.describe('Judging and leaderboard', () => {
  test('a judge scores a team and it appears on the leaderboard', async ({ page }) => {
    const name = uniqueName('PW Judged');
    await registerTeam(page, name, { track: 'AI & Machine Learning' });

    await page.goto('/judging.html');
    await page.selectOption('#score-team', { label: `${name} · AI & Machine Learning` });
    await page.fill('#judge-name', 'Playwright Judge');
    await page.locator('#innovation').fill('10');
    await page.locator('#technical').fill('10');
    await page.locator('#presentation').fill('10');
    await expect(page.locator('#score-total')).toHaveText('30');
    await page.click('#score-submit');
    await expect(page.locator('#toast')).toContainText('30 / 30');
    await expect(page.locator('#scores-body')).toContainText(name);

    // The same judge cannot score the same team twice
    await page.click('#score-submit');
    await expect(page.locator('#toast')).toContainText('already scored');

    await page.goto('/leaderboard.html');
    const row = page.locator('.leaderboard-row', { hasText: name });
    await expect(row).toBeVisible();
    await expect(row).toContainText('30.0');
    await expect(page.locator('#podium .podium-place').first()).toBeVisible();
  });
});

test.describe('Schedule page', () => {
  test('organiser adds a schedule item and posts an announcement', async ({ page }) => {
    const title = uniqueName('PW Session');
    await page.goto('/schedule.html');
    await expect(page.locator('#schedule-list .schedule-item').first()).toBeVisible();
    await page.fill('#schedule-title', title);
    await page.fill('#schedule-time', '2027-01-15T15:30');
    await page.fill('#schedule-location', 'Lab 5');
    await page.click('#schedule-submit');
    await expect(page.locator('#schedule-list')).toContainText(title);
    await expect(page.locator('#schedule-list')).toContainText('15:30');

    const message = uniqueName('PW announcement');
    await page.fill('#announcement-message', message);
    await page.check('#announcement-important');
    await page.click('#announcement-submit');
    const card = page.locator('.announcement', { hasText: message });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Important');
  });
});

test.describe('DevOps page', () => {
  test('shows the 3 tiers, the running version and links to every tool', async ({ page }) => {
    await page.goto('/devops.html');
    await expect(page.locator('#tier-backend')).toContainText('Healthy', { timeout: 15_000 });
    await expect(page.locator('#tier-database')).toHaveText('Connected');
    await expect(page.locator('#info-version')).not.toHaveText('…');
    for (const tool of ['SonarQube', 'Jenkins', 'Grafana', 'Prometheus', 'GitHub Actions', 'Kubernetes']) {
      await expect(page.locator('.link-card', { hasText: tool }).first()).toBeVisible();
    }
  });

  test('backend metrics endpoint is exposed for Prometheus', async ({ request }) => {
    const res = await request.get(process.env.API_URL ? `${process.env.API_URL}/metrics` : 'http://localhost:5000/metrics');
    expect(res.ok()).toBeTruthy();
    const text = await res.text();
    for (const metric of ['http_requests_total', 'hackathon_teams_by_track', 'hackathon_scores_submitted', 'hackathon_actions_total']) {
      expect(text).toContain(metric);
    }
  });
});

import { test, expect } from '@playwright/test';

/**
 * End-to-end browser tests for Community Issue Map (CM-PROJ-038).
 * Run against live backend (:5000) with seeded fictional data and frontend (:3000):
 *   npx --prefix frontend playwright test
 */
const SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'ChangeMe123!';

test.describe('Community Issue Map E2E Journeys', () => {
  test('Public landing, map modes, issues directory, analytics, and transparency render without JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Report local problems/i })).toBeVisible();

    await page.goto('/map');
    await expect(page.getByRole('heading', { name: /Public Community Issue Map/i })).toBeVisible();
    await page.getByRole('button', { name: /Heatmap/i }).click();
    await page.getByRole('button', { name: /List/i }).click();

    await page.goto('/issues');
    await expect(page.getByRole('heading', { name: /Public Issues Directory/i })).toBeVisible();

    await page.goto('/analytics');
    await expect(page.getByRole('heading', { name: /Civic Insights/i })).toBeVisible();

    await page.goto('/transparency');
    await expect(page.getByRole('heading', { name: /Public Transparency/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Resident logs in, submits report via 3-step wizard with AI suggestion, gets RPT tracking ID, and is blocked from staff dashboards', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email address/i).fill('maya.resident@example.com');
    await page.getByLabel(/Password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/my-reports/);

    // RBAC protection
    await page.goto('/moderator');
    await expect(page.getByRole('heading', { name: /Access Restricted/i })).toBeVisible();
    await page.goto('/coordinator');
    await expect(page.getByRole('heading', { name: /Access Restricted/i })).toBeVisible();

    // 3-step submission wizard
    await page.goto('/submit');
    await page.getByLabel(/Issue title/i).fill('E2E deep pothole on Birch Lane');
    await page
      .getByLabel(/Detailed description/i)
      .fill('Deep asphalt crater creating a hazard for cyclists and compact cars near the crossing.');
    await page.getByRole('button', { name: /Analyze Draft/i }).click();
    await expect(page.getByText(/Suggested category:/i)).toBeVisible();

    await page.getByRole('button', { name: /Next Step/i }).click();
    await page.getByLabel(/Approximate location/i).fill('Birch Lane & 2nd Ave, Market District');
    await page.getByRole('button', { name: /Next Step/i }).click();

    await page.getByRole('button', { name: /Submit Report/i }).click();
    await expect(page.getByRole('heading', { name: /Report Submitted Successfully/i })).toBeVisible();
    await expect(page.getByText(/RPT-\d{4}-[0-9A-F]{6}/)).toBeVisible();
  });

  test('Moderator reviews pending queue, opens Assistant dossier, and sees controls', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email address/i).fill('moderator@example.com');
    await page.getByLabel(/Password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/moderator/);
    await expect(page.getByRole('heading', { name: /Moderation Queue/i })).toBeVisible();

    const reviewBtn = page.getByRole('button', { name: 'Review' }).first();
    await expect(reviewBtn).toBeVisible();
    await reviewBtn.click();
    await expect(page.getByText(/Moderator Assistant/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve & Create Issue/i })).toBeVisible();
  });

  test('Coordinator views approved issues, filters, and assignment/status controls', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email address/i).fill('coordinator@example.com');
    await page.getByLabel(/Password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/coordinator/);
    await expect(page.getByRole('heading', { name: /Approved Issues/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Assign|Reassign/i }).first()).toBeVisible();
  });

  test('Notifications page shows preference controls for signed-in user', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Email address/i).fill('maya.resident@example.com');
    await page.getByLabel(/Password/i).fill(SEED_PASSWORD);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/my-reports/);

    await page.goto('/notifications');
    await expect(page.getByText(/Notification Preferences/i)).toBeVisible();
    await expect(page.getByText(/Neighborhood subscription alerts/i)).toBeVisible();
  });
});

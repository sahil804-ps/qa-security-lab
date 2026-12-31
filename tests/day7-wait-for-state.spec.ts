import { test, expect } from '@playwright/test';

/**
 * Day 7 of qa-security-lab — wait for state, not the clock.
 *
 * `await page.waitForTimeout(5000)` is not a fix for a flaky test.
 * It is slow when the app is fast, and still flaky when the app is slow.
 *
 * Instead, use Playwright's web-first assertions (`expect(locator)...`).
 * They auto-retry until the expected state is reached or the timeout
 * expires, so the test moves on as soon as the UI is actually ready.
 *
 * Run with: npx playwright test tests/day7-wait-for-state.spec.ts
 */
test.describe('Day 7: wait for state, not the clock', () => {
  test('waits for the loaded message instead of sleeping', async ({ page }) => {
    // A tiny self-contained page: clicking the button reveals a status
    // message after a delay, like a real async API response would.
    await page.setContent(`
      <button id="load">Load profile</button>
      <p role="status" id="status"></p>
      <script>
        document.getElementById('load').addEventListener('click', () => {
          setTimeout(() => {
            document.getElementById('status').textContent = 'Profile loaded';
          }, 1200);
        });
      </script>
    `);

    await page.getByRole('button', { name: 'Load profile' }).click();

    // No waitForTimeout here. This assertion polls until the text
    // appears, so it passes at ~1.2s — not after an arbitrary 5s sleep,
    // and it would still pass if the delay grew to 3s.
    await expect(page.getByRole('status')).toHaveText('Profile loaded');
  });

  test('waits for an element to become visible and enabled', async ({ page }) => {
    await page.setContent(`
      <button id="save" disabled style="display:none">Save</button>
      <script>
        setTimeout(() => {
          const btn = document.getElementById('save');
          btn.style.display = 'block';
          btn.disabled = false;
        }, 800);
      </script>
    `);

    const saveButton = page.getByRole('button', { name: 'Save' });

    // Assert the states the test actually depends on, in order.
    // Each web-first assertion retries until true or timeout.
    await expect(saveButton).toBeVisible();
    await expect(saveButton).toBeEnabled();

    // Safe to interact now — no fixed sleep needed before the click.
    await saveButton.click();
  });
});

const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const origin = process.env.SYNQ_TEST_ORIGIN;
const sessionDir = process.env.SYNQ_TEST_SESSION_DIR;
if (!origin || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessionDir || !process.env.CHROMIUM) {
  throw new Error('Set loopback SYNQ_TEST_ORIGIN, disposable SYNQ_TEST_SESSION_DIR and CHROMIUM.');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
  try {
    for (const [viewport, lang] of [[{ width: 1440, height: 980 }, 'en'], [{ width: 900, height: 800 }, 'ro'], [{ width: 390, height: 844 }, 'ro']]) {
      const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true });
      const requests = [];
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (/^\/api\/v1\/partners\/(?:research|live)(?:\/|$)/.test(url.pathname)) requests.push(url.pathname);
        return route.continue();
      });
      await context.addCookies([{ name: 'session', value: readFileSync(join(sessionDir, 'brand'), 'utf8'), url: origin, secure: true }]);
      await context.addInitScript(language => localStorage.setItem('synq:language', language), lang);
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      page.setDefaultTimeout(7500);
      await page.goto(origin + '/#discover');
      const catalog = page.getByRole('button', { name: /^(Catalog documentat|Documented catalog)$/ });
      await catalog.click();
      const roles = page.getByRole('combobox', { name: lang === 'ro' ? /^Rolul partenerului/ : /^Partner role/ });
      await roles.selectOption('artist');
      const results = page.locator('.sd-results');
      const report = page.locator('.sd-report');
      const byron = results.getByRole('button', { name: /^byron/i });
      await byron.click();
      await report.getByRole('heading', { name: 'byron', exact: true }).waitFor();
      await report.getByRole('heading', { name: lang === 'ro' ? 'Ce arată sursele' : 'What the sources show' }).waitFor();
      assert.equal(await report.locator('[data-discover-action-slot][aria-hidden=true]').count(), 1);
      assert.equal(await report.getByRole('link', { name: /^(Vezi pagina publică de contact|View public contact page)$/ }).count(), 0);
      if (viewport.width === 900) await report.getByRole('button', { name: 'Închide detaliile' }).click();
      const firstTwo = results.getByRole('checkbox', { name: /^(Compară|Compare) / });
      await firstTwo.nth(0).focus();
      await firstTwo.nth(0).press('Space');
      await results.getByRole('status').filter({ hasText: /1\/3.*(Mai alege unul|Select one more)/ }).waitFor();
      await firstTwo.nth(1).focus();
      await firstTwo.nth(1).press('Space');
      await report.getByRole('heading', { name: lang === 'ro' ? 'Ce schimbă alegerea' : 'What makes the difference' }).waitFor();
      if (viewport.width === 390) {
        await page.waitForFunction(() => document.activeElement?.classList.contains('sd-report'));
        await page.keyboard.press('Escape');
        await firstTwo.nth(1).evaluate(node => { if (node !== document.activeElement) throw new Error('Focus was not restored') });
        assert.equal(await firstTwo.nth(0).isChecked(), false);
        assert.equal(await firstTwo.nth(1).isChecked(), false);
        await firstTwo.nth(0).press('Space');
        await firstTwo.nth(1).press('Space');
        await report.getByRole('heading', { name: 'Ce schimbă alegerea' }).waitFor();
      }
      assert.equal(await report.locator('[data-discover-action-slot]').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      if (viewport.width === 1440) {
        await page.getByRole('button', { name: 'Matches', exact: true }).click();
        await page.getByRole('combobox', { name: /^Searching as/ }).selectOption('festival');
        await page.getByRole('combobox', { name: /^Goal/ }).selectOption('build_lineup');
        await page.getByRole('button', { name: 'Find matches' }).click();
        const matches = page.getByRole('region', { name: 'Matches', exact: true });
        const matchResults = matches.getByRole('region', { name: 'Results', exact: true });
        const matchReport = matches.getByRole('complementary', { name: 'Partner report', exact: true });
        await matchReport.getByRole('heading', { name: 'Why they could fit' }).waitFor();
        assert.equal(await matchReport.locator('[data-discover-action-slot][aria-hidden=true]').count(), 1);
        assert.equal(await matchReport.getByRole('link', { name: 'View public contact page' }).count(), 0);
        await matchResults.getByRole('button', { name: 'List', exact: true }).click();
        const shortlist = matchResults.getByRole('checkbox', { name: /^Compare / });
        await shortlist.nth(0).setChecked(true);
        await shortlist.nth(1).setChecked(true);
        await matchReport.getByRole('heading', { name: 'What makes the difference' }).waitFor();
        if (process.env.SYNQ_TEST_REPORT_SCREENSHOT) {
          await page.screenshot({ path: process.env.SYNQ_TEST_REPORT_SCREENSHOT, fullPage: true });
        }
      }
      assert.deepEqual(requests, []);
      assert.deepEqual(pageErrors, []);
      await context.close();
    }
    console.log('PASS real Discover artist report and comparison at 1440 EN, 900 RO and 390 RO; no Contact action or online provider calls.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

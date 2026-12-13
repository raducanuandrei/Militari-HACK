const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !executablePath) throw Error('Use loopback QA')

;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  try {
    for (const [width, lang] of [[320, 'ro'], [390, 'en']]) {
      const ctx = await browser.newContext({ viewport: { width, height: 844 }, ignoreHTTPSErrors: true })
      await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      await ctx.addCookies([{ name: 'session', value: readFileSync(join(sessions, 'brand'), 'utf8'), url: origin, secure: true }])
      await ctx.addInitScript(lang => localStorage.setItem('synq:language', lang), lang)
      const page = await ctx.newPage()
      const t = (ro, en) => lang === 'ro' ? ro : en
      await page.goto(origin)
      // Public profile publication is not needed for using private search defaults.
      const saved = await page.evaluate(async () => {
        const path = '/api/v1/partners/account-profile'
        const record = await (await fetch(path)).json()
        return (await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ viewer: record.viewer, revision: record.revision, profile: {
            name: 'Test Studio', role: 'brand', category: 'Sport și fitness', goal: 'Clienți noi',
            details: { rateEur: '400', offerings: 'Keep this private' },
          } })
        })).status
      })
      assert.equal(saved, 200)
      await page.reload()
      await page.getByRole('button', { name: t('Potriviri', 'Matches'), exact: true }).click()
      await page.locator('.sd-filter-context').getByText(t('Din profilul tău', 'From your profile')).waitFor()
      assert.equal(await page.getByRole('combobox', { name: t('Cauți ca', 'Searching as') }).count(), 0)
      const details = page.locator('.sd-more-filters')
      assert.equal(await details.evaluate(el => el.open), false)
      assert.equal(await page.getByRole('combobox', { name: t('Domeniu', 'Industry') }).count(), 0)
      const search = page.getByRole('button', { name: t('Caută potriviri', 'Find matches'), exact: true })
      const [sent] = await Promise.all([page.waitForRequest(r => r.url().endsWith('/partners/discover')), search.click()])
      const payload = sent.postDataJSON()
      assert.equal(payload.goal, 'Clienți noi')
      assert.equal(payload.category, 'Sport și fitness')
      assert.ok(!JSON.stringify(payload).match(/Keep this private|400|Test Studio/))
      await details.locator('summary').click()
      assert.equal(await page.getByRole('combobox', { name: t('Domeniu', 'Industry') }).inputValue(), 'Sport și fitness')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await ctx.close()
    }
    console.log('profile role, goal and category reused; phone filter panel stays compact in RO and EN')
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

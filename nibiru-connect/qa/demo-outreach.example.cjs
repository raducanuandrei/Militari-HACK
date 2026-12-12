const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const origin = process.env.SYNQ_TEST_ORIGIN
if (process.env.SYNQ_TEST_DEMO !== '1' || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin ?? '') || !process.env.CHROMIUM) {
  throw new Error('Use SYNQ_TEST_DEMO=1 with the disposable loopback test-server.py fixture.')
}
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  try {
    for (const [language, width] of [['ro', 390], ['en', 1440]]) {
      const en = language === 'en'
      const context = await browser.newContext({ viewport: { width, height: 900 }, ignoreHTTPSErrors: true })
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      await page.goto(origin)
      await page.getByRole('button', { name: language.toUpperCase(), exact: true }).click()
      await page.getByRole('button', { name: 'Intră în SYNQ', exact: true }).click()
      await page.getByRole('button', { name: 'Citește brief-ul', exact: true }).click()
      await page.getByRole('button', { name: 'Vezi momentele potrivite' }).click()
      const exactTitle = en ? 'Why does this match your brief?' : 'De ce se potrivește cu brief-ul tău?'
      await page.getByRole('heading', { name: exactTitle, exact: true }).first().waitFor()
      await page.getByRole('button', { name: en ? 'Prepare collaboration email' : 'Pregătește e-mailul de colaborare' }).first().click()
      const dialog = page.getByRole('dialog', { name: en ? 'Collaboration email' : 'E-mail de colaborare' })
      assert.equal(await dialog.getByLabel(en ? 'To' : 'Destinatar', { exact: true }).inputValue(), '')
      const text = await dialog.locator('textarea').inputValue()
      assert.match(text, /Nordic Spark/)
      assert.doesNotMatch(text, /[€]|5[. ]?000|90 de zile/)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow')
      await context.close()
    }
    console.log('PASS auth-free demo drafts without Gmail or AI on 390px RO and desktop EN')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })

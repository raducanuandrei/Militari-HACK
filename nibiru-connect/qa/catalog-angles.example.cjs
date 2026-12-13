const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright-core')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !executablePath) throw Error('Run with a disposable, loopback-only QA fixture.')

;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  try {
    for (const [width, lang] of [[1440, 'en'], [900, 'ro'], [390, 'en'], [320, 'ro']]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, ignoreHTTPSErrors: true, hasTouch: true, reducedMotion: 'reduce' })
      const errors = []
      const providerCalls = []
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        if (/^\/api\/v1\/partners\/(?:research|live)(?:\/|$)/.test(url.pathname)) providerCalls.push(url.pathname)
        return route.continue()
      })
      await context.addCookies([{ name: 'session', value: readFileSync(join(sessions, 'brand'), 'utf8'), url: origin, secure: true }])
      await context.addInitScript(language => localStorage.setItem('synq:language', language), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', err => errors.push(err.message))
      const select = (ro, en) => lang === 'ro' ? ro : en
      const button = (ro, en) => page.getByRole('button', { name: select(ro, en), exact: true })
      await page.goto(origin + '/#discover')
      await button('Potriviri', 'Matches').click()
      const filters = page.locator('.sd-filters')
      await filters.locator('.sd-more-filters summary').click()
      const target = filters.getByRole('combobox', { name: select('Rolul partenerului', 'Partner role') })
      const requester = filters.getByRole('combobox', { name: select('Cauți ca', 'Searching as') })
      const goal = filters.getByRole('combobox', { name: select('Obiectiv', 'Goal') })
      const industry = filters.getByRole('combobox', { name: select('Domeniu', 'Industry') })
      const find = button('Caută potriviri', 'Find matches')
      const photo = page.locator('.sd-slide-photo')
      const name = photo.locator('strong')
      const body = page.locator('.sd-slide-body')
      const report = page.locator('.sd-match-report')
      const more = button('Arată mai multe rezultate', 'Show more results')
      async function search(partner) {
        await find.click()
        await photo.waitFor()
        while (await more.isVisible()) {
          await Promise.all([
            page.waitForResponse(response => response.url().endsWith('/partners/discover')),
            more.click(),
          ])
          await page.getByText(select('Se caută potriviri…', 'Finding matches…')).waitFor({ state: 'hidden' })
        }
        for (let i = 0; i < 30 && !(await name.textContent()).includes(partner); i++) await photo.press('ArrowRight')
        assert.equal(await name.textContent(), partner)
        return body.innerText()
      }
      await target.selectOption('brand')
      await industry.selectOption({ value: '' })
      const generic = /your team name|numele echipei|our events project|Ask whether the partner takes|Confirmă dacă obiectivul|caught our attention/
      const first = await search('Carrefour România')
      assert.match(first, /Act for Good/)
      assert.match(first, /loialitate|loyalty/)
      assert.doesNotMatch(first, generic)
      await photo.tap()
      await report.getByRole('heading', { name: 'Carrefour România', exact: true }).waitFor()
      assert.doesNotMatch(await report.innerText(), generic)
      await report.locator('.synq-email-action').first().click()
      const editor = page.getByRole('dialog')
      const mail = await editor.locator('textarea').inputValue()
      assert.match(mail, /Act for Good/)
      assert.match(mail, /producători locali|local producers/)
      assert.doesNotMatch(mail, generic)
      assert.equal(await editor.locator('input[type=email]').count() && await editor.locator('input[type=email]').inputValue() || '', '')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await page.keyboard.press('Escape')
      if (width === 900) await button('Închide detaliile', 'Close details').click()
      await requester.selectOption('festival')
      await goal.selectOption('find_sponsors')
      const sponsor = await search('Carrefour România')
      assert.notEqual(sponsor, first)
      assert.match(sponsor, /sponsorizare de festival|festival sponsorship/)
      assert.match(sponsor, /financiară|cash support/)
      await target.selectOption('creator')
      await goal.selectOption('sell_festival_tickets')
      const creator = await search('JamilaCuisine')
      assert.match(creator, /Lidl/)
      assert.match(creator, /bilete|tickets/)
      assert.doesNotMatch(creator, generic)
      assert.deepEqual(errors, [])
      assert.deepEqual(providerCalls, [])
      console.log('catalog angles', width, lang, 'ok')
      await context.close()
    }
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

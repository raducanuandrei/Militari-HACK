// Serve the built production app under a .test hostname over the disposable
// signed-session server. No local partner fixtures, external accounts or keys.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright-core')
const { SYNQ_TEST_ORIGIN: fixture, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath, SYNQ_TEST_ARTIFACTS: shots } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(fixture) || !sessions || !executablePath || process.env.SYNQ_TEST_PARTNERS === '1') {
  throw Error('Run with a disposable signed-session test-server.py and no sandbox directory.')
}
const origin = fixture.replace('127.0.0.1', 'synq-review.test')
;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  try {
    for (const [width, lang] of [[1440, 'en'], [390, 'ro'], [320, 'en'], [930, 'ro']]) {
      const t = (ro, en) => lang === 'ro' ? ro : en
      const context = await browser.newContext({ viewport: { width, height: 900 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })
      const errors = [], forbidden = [], searches = []
      await context.route('**/*', async route => {
        const req = route.request()
        const url = new URL(req.url())
        const catalog = url.pathname === '/api/v1/partners/discover' && req.method() === 'POST'
        if (url.origin !== origin || (!catalog && req.method() !== 'GET') || /\/(stripe|gmail|email|research|live)(\/|$)/.test(url.pathname)) {
          forbidden.push(url.pathname)
          return route.abort()
        }
        if (catalog) searches.push(req.postDataJSON())
        const headers = { ...await req.allHeaders(), host: new URL(fixture).host }
        if (headers.origin) headers.origin = fixture
        if (headers.referer) headers.referer = headers.referer.replace(origin, fixture)
        const response = await route.fetch({ url: fixture + url.pathname + url.search, headers, maxRedirects: 0 })
        return route.fulfill({ response })
      })
      await context.addCookies([{ name: 'session', value: readFileSync(join(sessions, 'brand'), 'utf8'), url: origin, secure: true }])
      await context.addInitScript(language => localStorage.setItem('synq:language', language), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      page.on('pageerror', err => errors.push(err.message))
      const button = (ro, en) => page.getByRole('button', { name: t(ro,en), exact: true })
      const capture = async stage => {
        if (shots) await page.screenshot({path:join(shots, 'practice-' + width + '-' + stage + '.png')})
        assert.ok(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)), 'horizontal overflow at ' + stage)
      }
      try {
        await page.goto(origin + '/#discover')
        await button('Catalog documentat', 'Documented catalog').click()
        const results = page.locator('.sd-results')
        await results.getByRole('button', { name:/Atlas Parc/ }).click()
        assert.equal(await results.locator('[data-route=on]').count(), 5)
        await page.getByRole('heading', { name: 'Atlas Parc' }).waitFor()
        await button('Negociază · Demo', 'Negotiate · Demo').click()
        await page.getByRole('dialog',{name:/Atlas Parc/}).waitFor()
        await page.keyboard.press('Escape')
        await page.locator('.sd-practice').waitFor({state:'hidden'})
        if (width === 930) await button('Închide detaliile', 'Close details').click()
        await page.locator('input[type=search]').fill('Noct')
        assert.equal(await results.locator('.sd-row').count(), 1)
        await button('Potriviri', 'Matches').click()
        await page.getByRole('combobox', {name:/^(Cauți ca|Searching as)/}).selectOption('festival')
        await page.getByRole('combobox', {name:/^(Obiectiv|Goal)/}).selectOption('build_lineup')
        await page.locator('.sd-more-filters summary').click()
        await page.getByRole('combobox', {name:/^(Domeniu|Industry)/}).selectOption('')
        await button('Caută potriviri', 'Find matches').click()
        const photo = page.locator('.sd-slide-photo')
        await photo.getByText('On SYNQ', {exact:true}).waitFor()
        await photo.getByText('Demo', {exact:true}).waitFor()
        await photo.locator('img').evaluate(img=>img.decode())
        await photo.scrollIntoViewIfNeeded()
        await capture('slide')
        await button('Următorul partener', 'Next partner').click()
        await photo.getByText('Off SYNQ', {exact:true}).waitFor()
        await button('Partenerul anterior', 'Previous partner').click()
        await button('Arată mai multe rezultate', 'Show more results').click()
        await button('Arată mai multe rezultate', 'Show more results').waitFor({state:'hidden'})
        assert.equal(searches.length, 2)
        assert.equal(searches[1].excludeIds.length, 10)
        assert.ok(!JSON.stringify(searches).includes('sample:'))
        await results.getByRole('button', {name:/Nego/}).click()
        await page.getByRole('dialog',{name:/Mira Stelar/}).waitFor()
        await page.getByLabel(t('Mesaj demo', 'Demo message'),{exact:true}).fill('Test 123')
        await button('Trimite mesajul', 'Send message').click()
        await page.locator('.sd-practice-log').getByText('Test 123').waitFor()
        await button('Propune o ofertă', 'Propose offer').click()
        const fee = page.getByLabel(t('Ofertă (EUR)', 'Offer amount (EUR)'))
        await fee.fill('0')
        assert.ok(await button('Trimite oferta', 'Send offer').isDisabled())
        await fee.fill('1300')
        await button('Trimite oferta', 'Send offer').click()
        await button('Acceptă oferta v2', 'Accept offer v2').waitFor()
        assert.equal(await button('Generează contract','Generate contract').count(), 0)
        await capture('counter')
        await button('Acceptă oferta v2', 'Accept offer v2').click()
        await button('Generează contract','Generate contract').click()
        assert.equal(await page.locator('.contract-kind select').inputValue(), 'artist-festival')
        await button('Generează ciorna', 'Generate draft').click()
        const draft = await page.locator('.contract-paper').innerText()
        assert.match(draft, /DEMO/)
        assert.match(draft, /1[. ]?400,00/)
        assert.doesNotMatch(draft, /1[. ]?300,00/)
        assert.match(draft, /Mira Stelar/)
        assert.match(draft, /Atlas Parc/)
        await capture('draft')
        await page.keyboard.press('Escape')
        await button('Reia simularea', 'Restart simulation').click()
        await button('Propune o ofertă', 'Propose offer').waitFor()
        assert.doesNotMatch(await page.locator('.sd-practice-log').innerText(),/Test 123/)
        await button('Închide simularea','Close simulation').click()
        await photo.getByText('Mira Stelar').waitFor()
        assert.deepEqual(errors, [])
        assert.deepEqual(forbidden, [])
        console.log('PASS',width,lang,'5 Demo profiles, photo + mixed catalog pagination, message → €1300 → €1400 → draft → reset. No provider or write traffic.')
      } catch (e) {
        console.error(errors,forbidden, (await page.locator('body').innerText()).slice(-900))
        if (shots) await page.screenshot({path:join(shots,'practice-error.png')})
        throw e
      } finally { await context.close() }
    }
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

// Serve the built production app under a .test hostname over the disposable
// signed-session server. Only a same-name synthetic listing is mocked below.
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
        const catalog = ['/api/v1/partners/discover', '/api/v1/partners/connect/members/search'].includes(url.pathname) && req.method() === 'POST'
        if (url.origin !== origin || (!catalog && req.method() !== 'GET') || /\/(stripe|gmail|email|research|live)(\/|$)/.test(url.pathname)) {
          forbidden.push(url.pathname)
          return route.abort()
        }
        if (catalog) searches.push(req.postDataJSON())
        // A same-name published listing must not pick up a demo ID, badge or action.
        if (catalog && req.postDataJSON().query === 'Noct') return route.fulfill({ json: {
          viewer: req.postDataJSON().viewer, members: [{ name: 'Noct Vale', role:'artist', service:'Live concert',
            partnerId:'member-' + 'a'.repeat(32), revision:'a'.repeat(24), feeCents:10000 }],
        }})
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
        if (shots) await page.screenshot({path:join(shots, 'members-' + width + '-' + stage + '.png')})
        assert.ok(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)), 'horizontal overflow at ' + stage)
      }
      try {
        await page.goto(origin + '/#discover')
        const results = page.locator('.sd-results')
        const rows = results.locator('.sd-row')
        const role = page.getByRole('combobox', { name:t('Rolul partenerului', 'Partner role'), exact:true })
        const query = page.getByRole('searchbox')
        const search = button('Caută după nume', 'Search by name')
        await button('Membri SYNQ', 'SYNQ members').waitFor()
        assert.equal(await button('Membri SYNQ', 'SYNQ members').getAttribute('aria-pressed'), 'true')
        await rows.first().waitFor()
        assert.equal(await rows.count(), 5)
        assert.equal(await rows.locator('.sd-route-sample').count(), 5)
        assert.equal(await rows.locator('[data-route=on]').count(), 5)
        await capture('initial')
        await button('Vezi 5 profiluri Demo', 'See 5 demo profiles').click()
        assert.ok(await results.evaluate(el => document.activeElement === el))
        assert.equal(await query.inputValue(), '')
        assert.equal(await role.inputValue(), '')
        assert.equal(searches.length, 0)
        await capture('list')
        for (const [value, names] of [['artist', ['Mira Stelar', 'Noct Vale']], ['creator', ['Studio Pixel']], ['brand', ['Riva Works']], ['festival', ['Atlas Parc']]]) {
          await role.selectOption(value)
          assert.deepEqual(await rows.locator('b').allTextContents(), names)
        }
        await role.selectOption('')
        await query.fill('Noct')
        await search.click()
        await rows.first().getByText(/#aaaaaaaa/).waitFor()
        assert.equal(await rows.count(), 2)
        assert.equal(await rows.first().locator('.sd-route-sample').count(), 0)
        assert.equal(await rows.last().locator('.sd-route-sample').count(), 1)
        await rows.last().click()
        await button('Negociază · Demo', 'Negotiate · Demo').click()
        await page.getByRole('dialog',{ name:/Noct Vale/ }).waitFor()
        await page.keyboard.press('Escape')
        await page.locator('.sd-practice').waitFor({ state:'hidden' })
        if (width === 930) await button('Închide detaliile', 'Close details').click()
        await query.fill('Zzzzz')
        await search.click()
        await button('Vezi profilurile Demo', 'Show demo profiles').click()
        assert.equal(await rows.count(), 5)
        await query.fill('Mira')
        const searched = page.waitForResponse(response => response.url().endsWith('/connect/members/search'))
        await search.click()
        await searched
        await page.locator('.sd-filters button[type=submit]:enabled').waitFor()
        assert.deepEqual(await rows.locator('b').allTextContents(), ['Mira Stelar'])
        await rows.first().click()
        await button('Continuă negocierea · Demo', 'Continue negotiation · Demo').click()
        await page.getByRole('dialog',{ name:/Mira Stelar/ }).waitFor()
        await page.keyboard.press('Escape')
        await page.locator('.sd-practice').waitFor({ state:'hidden' })
        if (width === 930) await button('Închide detaliile', 'Close details').click()
        await button('Potriviri', 'Matches').click()
        for (const [target, name] of [['artist', 'Mira Stelar'], ['creator', 'Studio Pixel'], ['brand', 'Riva Works']]) {
          await role.selectOption(target)
          await button('Caută potriviri', 'Find matches').click()
          const photo = page.locator('.sd-slide-photo')
          await photo.getByText(name, {exact:true}).waitFor()
          await photo.getByText('On SYNQ', {exact:true}).waitFor()
          await photo.getByText('Demo', {exact:true}).waitFor()
        }
        await role.selectOption('festival')
        await button('Caută în catalogul de festivaluri', 'Search the festival catalog').click()
        await results.getByRole('button',{name:/Atlas Parc/}).waitFor()
        await page.waitForLoadState('networkidle')
        assert.ok(!JSON.stringify(searches).includes('sample:'))
        assert.deepEqual(errors, [])
        assert.deepEqual(forbidden, [])
        console.log('PASS', width, lang, 'Members, four roles, duplicate name, empty state, negotiation launch, local catalog. No provider or write traffic.')
      } catch (e) {
        console.error(errors,forbidden, (await page.locator('body').innerText()).slice(-900))
        if (shots) await page.screenshot({path:join(shots,'members-error.png')})
        throw e
      } finally { await context.unrouteAll({ behavior: 'wait' }); await context.close() }
    }
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

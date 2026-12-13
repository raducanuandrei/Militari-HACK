const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright-core')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !executablePath) throw Error('Run with a disposable, loopback-only QA fixture.')

// No provider or outbound requests. All public findings below are synthetic.
const sources = [{ title: 'QA 1', url: 'https://one.example/' }, { title: 'QA 2', url: 'https://two.example/' }]
const suggestionsHtml = '<div><a href="https://google.com/">Checked</a></div>'
function card(name, i, lang) {
  const local = (ro, en) => lang === 'ro' ? ro : en
  const slug = 'artist-' + name.toLowerCase().replace(/ +/g, '-')
  const rationale = local('Exemplu de test, fără date reale despre artist.', 'Sample report for layout testing. Not real artist research.')
  const benefitRequester = local('Exemplu de audiență nouă', 'Sample access to new audiences')
  const benefitPartner = local('Exemplu de promovare', 'Sample campaign visibility')
  const criteria = [
    { key: 'audience', status: 'supports', detail: local('Exemplu de public comun', 'Sample audience overlap'), sourceUrl: sources[0].url },
    { key: 'delivery', status: 'concern', detail: local('Exemplu de termen strâns', 'Sample tight deadline'), sourceUrl: sources[1].url },
    { key: 'precedent', status: 'supports', detail: local('Exemplu de proiect similar', 'Sample comparable project'), sourceUrl: sources[0].url },
  ].slice(0, i === 2 ? 1 : 3)
  return {
    id: 'grounded-000000000000000' + i, targetKind: 'artist', name, category: 'Pop', rationale,
    fit: i === 2 ? null : 73, evidenceCoverage: i === 2 ? 40 : 100,
    evidence: [...criteria.map(item => ({ detail: item.detail, url: item.sourceUrl })), ...[rationale, benefitRequester, benefitPartner].map(detail => ({ detail, url: sources[0].url }))],
    report: { criteria, benefitRequester, benefitPartner, verificationQuestion: local('Data este disponibilă?', 'Is the date available?') },
    portrait: i === 2 ? null : { url: '/partner-portraits/' + slug + '.jpg', creditUrl: '/partner-portraits/credits.html#' + slug },
    businessContact: i ? null : { available: true, sourceUrl: 'https://contact.example/' },
  }
}

;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  try {
    for (const [width, lang] of [[1440, 'en'], [390, 'ro']]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, ignoreHTTPSErrors: true, hasTouch: true, reducedMotion: 'reduce' })
      const calls = []
      const errors = []
      await context.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        if (url.pathname === '/api/v1/session') {
          const res = await route.fetch()
          return route.fulfill({ response: res, json: { ...await res.json(), groundedResearchAvailable: true, liveResearchAvailable: false } })
        }
        if (url.pathname === '/api/v1/partners/research') {
          calls.push(route.request().postDataJSON())
          const base = { answer: 'Sample summary', suggestionsHtml, sources }
          const cards = ['Delia', 'Killa Fonic', 'INNA', 'byron'].map((name, i) => card(name, i, lang))
          return route.fulfill({ json: calls.length === 1 ? { ...base, cards } : calls.length === 2 ? base :
            { ...base, answer: 'No matches', sources: [], cards: [] } })
        }
        if (url.pathname.endsWith('/partners/live') || /mail|outreach|invitation/.test(url.pathname)) {
          errors.push(url.pathname); return route.abort()
        }
        return route.continue()
      })
      await context.addCookies([{ name: 'session', value: readFileSync(join(sessions, 'brand'), 'utf8'), url: origin, secure: true }])
      await context.addInitScript(language => localStorage.setItem('synq:language', language), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', err => errors.push(err.message))
      const button = (ro, en) => page.getByRole('button', { name: lang === 'ro' ? ro : en, exact: true })
      await page.goto(origin + '/#discover')
      await button('Potriviri', 'Matches').click()
      await button('Căutare online', 'Online search').click()
      assert.equal(calls.length, 0)
      const find = button('Caută parteneri prin Google Search', 'Find partners with Google Search')
      await find.click()
      const photo = page.locator('.sd-slide-photo')
      await photo.waitFor()
      assert.equal(await photo.locator('.sd-route').innerText(), 'Off SYNQ')
      assert.equal(await page.locator('.sd-match-report .sd-route').innerText(), 'Off SYNQ')
      assert.equal(calls[0].language, lang)
      assert.equal(calls[0].structured, true)
      assert.equal(calls[0].webResearch, true)
      assert.equal('budget' in calls[0] || 'partnerName' in calls[0], false)
      assert.equal(await photo.locator('strong').innerText(), 'Delia')
      await photo.locator('img').evaluate(image => image.decode())
      assert.equal(await photo.locator('.sd-slide-score b').innerText(), '73')
      if (width > 1000) assert.equal(await page.locator('.sd-slide-peek:visible').count(), 2)
      const report = page.locator('.sd-match-report')
      await report.locator('.sd-partner-research').waitFor()
      assert.equal(await report.locator('.sd-research-signal').count(), 3)
      assert.equal(await report.locator('.sd-research-benefits section').count(), 2)
      assert.equal(await report.locator('a[href^="mailto:"]').count(), 0)
      assert.equal(await button('Invită prin SYNQ', 'Invite through SYNQ').isDisabled(), true)
      assert.equal(await page.getByText('Checked').count(), 1)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (process.env.SYNQ_TEST_CAROUSEL_SCREENSHOT) await page.locator('.sd-grid-research').screenshot({ path: process.env.SYNQ_TEST_CAROUSEL_SCREENSHOT + '-grounded-' + width + '.png' })
      await button('Următorul partener', 'Next partner').click()
      assert.equal(await photo.locator('strong').innerText(), 'Killa Fonic')
      await button('Următorul partener', 'Next partner').click()
      assert.equal(await photo.locator('strong').innerText(), 'INNA')
      assert.equal(await photo.locator('.sd-slide-score b').innerText(), '–')
      assert.equal(await photo.locator('img').count(), 0)
      assert.equal(await report.locator('h2').innerText(), 'INNA')
      await button('Vezi raportul', 'View report').click()
      await page.locator('.sd-match-report:focus').waitFor()
      assert.deepEqual(await report.locator('.sd-research-scores strong').allTextContents(), [lang === 'ro' ? 'Fără scor' : 'Unscored', '40%'])
      assert.equal(await report.locator('.sd-research-gaps').innerText(), lang === 'ro' ? 'Fără dovezi: Capacitate de livrare · Experiență' : 'No evidence yet: Delivery · Track record')
      assert.equal(await report.locator('.sd-before-offer p').innerText(), lang === 'ro' ? 'Data este disponibilă?' : 'Is the date available?')
      await button('Înapoi la rezultate', 'Back to results').click()
      await page.locator('.sd-slide-body button:focus').waitFor()
      assert.equal(await photo.locator('strong').innerText(), 'INNA')
      await button('Listă', 'List').click()
      assert.equal(await page.locator('.sd-row').count(), 4)
      assert.equal(calls.length, 1)
      await find.click()
      await page.getByText('Sample summary').waitFor()
      assert.equal(await page.locator('.sd-row').count(), 0)
      await find.click()
      await page.getByText('No matches', { exact: true }).waitFor()
      assert.equal(await page.getByText('Checked').count(), 1)
      assert.equal(calls.length, 3)
      assert.deepEqual(errors, [])
      await context.close()
      console.log('PASS grounded carousel, score, report, disabled invitation, no charge on slide, legacy & empty response', lang, width)
    }
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

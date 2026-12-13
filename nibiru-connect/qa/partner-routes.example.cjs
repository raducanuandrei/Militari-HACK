const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright-core')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !executablePath) throw Error('Run with a disposable, loopback-only QA fixture.')
if (process.env.SYNQ_TEST_PARTNERS !== '1') throw Error('Enable synthetic partner fixtures only in the disposable QA server.')

;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  try {
    const errors = []
    const connect = origin + '/api/v1/partners/connect'
    const open = async (role, language, width) => {
      const context = await browser.newContext({ viewport: { width, height: 980 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin || /\/(stripe|gmail|email|research|live)(\/|$)/.test(url.pathname)) {
          errors.push(url.pathname); return route.abort()
        }
        return route.continue()
      })
      await context.addCookies([{ name: 'session', value: readFileSync(join(sessions, role), 'utf8'), url: origin, secure: true }])
      await context.addInitScript(lang => localStorage.setItem('synq:language', lang), language)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', err => errors.push(err.message))
      await page.goto(origin + '/#discover')
      return page
    }
    const snap = async (locator, file) => {
      if (process.env.SYNQ_TEST_ARTIFACTS) await locator.screenshot({path: join(process.env.SYNQ_TEST_ARTIFACTS, file + '.png')})
    }
    const artist = await open('artist', 'en', 1440)
    const directory = await (await artist.request.get(connect + '/directory')).json()
    // The string "Demo" must never control routing or trigger the sandbox badge.
    const published = await artist.request.post(connect + '/members', { headers: { Origin: origin }, data: {
      viewer: directory.viewer, revision: null, member: { name: 'QA Indigo Demo', role: 'artist', feeCents: 50000, service: 'Live' },
    }})
    assert.equal(published.status(), 200)
    const page = await open('brand', 'en', 1440)
    const button = name => page.getByRole('button', { name, exact: true })
    await page.getByLabel('Name or alias').fill('Demo')
    await button('Search by name').click()
    const active = page.locator('.sd-row').filter({ hasText: 'QA Indigo Demo' })
    await active.waitFor()
    assert.equal(await active.locator('.sd-route-labels').innerText(), 'On SYNQ')
    assert.equal(await page.locator('.sd-results .sd-route-sample').count(), 4)
    await page.locator('.sd-row').filter({ hasText: 'Mira Stelar Demo' }).click()
    await page.getByText('Fictional listing. Test conversation in Connect.').waitFor()
    await active.click()
    assert.equal(await page.locator('.sd-report .sd-route-sample').count(), 0)
    assert.equal(await page.locator('.sd-report .sd-route').innerText(), 'On SYNQ')
    await page.getByLabel('Message for partner').fill('Test connection')
    await button('Send in Connect').click()
    await button('Propose offer').waitFor()
    const ro = await open('wrong-account', 'ro', 1440)
    const click = name => ro.getByRole('button', { name, exact: true }).click()
    await click('Potriviri')
    await click('Caută potriviri')
    const photo = ro.locator('.sd-slide-photo')
    await photo.locator('.sd-slide-demo').waitFor()
    assert.equal(await photo.locator('.sd-route').innerText(), 'On SYNQ')
    await ro.getByText('Profil fictiv. Discuție de test în Connect.').waitFor()
    await snap(ro.locator('.sd-grid'), 'routed-sample')
    await click('Următorul partener')
    assert.equal(await photo.locator('.sd-route').innerText(), 'Off SYNQ')
    assert.equal(await photo.locator('.sd-slide-demo').count(), 0)
    assert.equal(await ro.getByRole('button', { name: 'Invită prin SYNQ' }).isDisabled(), true)
    assert.equal(await ro.getByRole('button', { name: /Deschide în Connect/ }).count(), 0)
    await snap(ro.locator('.sd-grid'), 'routed-external')
    await click('Listă')
    assert.equal(await ro.locator('.sd-results [data-route=on]').count(), 1)
    assert.ok(await ro.locator('.sd-results [data-route=off]').count() > 0)
    await click('Catalog documentat')
    assert.ok(await ro.locator('.sd-results [data-route=off]').count() > 0)
    assert.equal(await ro.locator('.sd-results [data-route=on]').count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS signed member including Demo alias → Connect → offer; separate sample badges, external invite disabled, RO/EN.')
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

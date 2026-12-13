const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath, SYNQ_TEST_ARTIFACTS: shots } = process.env
const interactive = process.argv.includes('--interactive')
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin ?? '') || !sessions || !executablePath || process.env.SYNQ_TEST_PARTNERS !== '1') {
  throw Error('Run qa/partner-tour.py with a dedicated loopback fixture.')
}

async function run() {
  const browser = await chromium.launch({ executablePath, headless: !interactive })
  const errors = []
  const forbidden = []
  try {
    async function enter(role, lang, width) {
      const context = await browser.newContext({ viewport: { width, height: 980 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin === origin && url.pathname === '/api/v1/partners/billing/presets' && route.request().method() === 'GET') return route.continue()
        if (url.origin !== origin || /\/(stripe|gmail|billing|email|research|live)(\/|$)/.test(url.pathname)) {
          forbidden.push(url.pathname)
          return route.abort()
        }
        return route.continue()
      })
      await context.addCookies([{ name: 'session', value: fs.readFileSync(path.join(sessions, role), 'utf8'), url: origin,
        expires: Math.floor(Date.now()/1000) + 1800, httpOnly: true, secure: true, sameSite: 'Strict' }])
      await context.addInitScript(language => localStorage.setItem('synq:language', language), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', err => errors.push(err.message))
      await page.goto(origin + '/#discover')
      return page
    }
    const page = await enter('brand', interactive ? 'ro' : 'en', 1440)
    const button = name => page.getByRole('button', { name, exact: true })
    const capture = async (target, name) => {
      if (shots) await target.screenshot({path: path.join(shots, name + '.png')})
    }
    if (interactive) {
      await button('Potriviri').click()
      await button('Caută potriviri').click()
      await page.locator('.sd-slide-demo').waitFor()
      await page.locator('.sd-modes').first().scrollIntoViewIfNeeded()
      await page.locator('.sd-slide-photo').scrollIntoViewIfNeeded()
      console.log('Demo: Open in Connect → Propose offer → Accept v2 → Generate contract. Closing this window ends the session.')
      await page.waitForEvent('close', { timeout: 1_800_000 }).catch(() => {})
      return
    }

    await page.getByLabel('Name or alias').fill('Demo')
    await button('Search by name').click()
    await page.getByRole('button', { name: /Mira Stelar Demo/ }).waitFor()
    assert.equal(await page.locator('.sd-results button.sd-row').count(), 4)
    await button('Matches').click()
    const select = page.getByRole('combobox', { name: /^Partner role/ })
    for (const [target, sample] of [['brand', 'Riva Works Demo'], ['creator', 'Studio Pixel Demo'], ['artist', 'Mira Stelar Demo']]) {
      await select.selectOption(target)
      await button('Find matches').click()
      const photo = page.locator('.sd-slide-photo')
      await photo.locator('.sd-slide-demo').waitFor()
      assert.equal(await photo.getAttribute('aria-label'), 'Open report: ' + sample)
      await photo.locator('img').evaluate(image => image.decode())
      assert.equal(await page.locator('.sd-match-report a, .sd-match-report [href^=mailto]').count(), 0)
      await button('Next partner').click()
      assert.equal(await page.locator('.sd-slide-demo').count(), 0)
      await button('Previous partner').click()
      await photo.locator('.sd-slide-demo').waitFor()
    }
    await button('RO').click()
    await page.getByText('Artist · set live', { exact: false }).first().waitFor()
    await button('EN').click()
    await page.locator('.sd-modes').first().evaluate(node => node.scrollIntoView({block: 'start'}))
    await capture(page, '01-SYNQ-Discover')
    await button('Open in Connect · Demo').click()
    await button('Propose offer').click()
    const editor = page.locator('.synq-c-editor')
    assert.equal(await editor.getByLabel(/Service/).inputValue(), 'Live set · 45 min')
    assert.equal(Number(await editor.getByLabel('Offer amount (EUR)').inputValue()), 1500)
    await editor.getByLabel('Offer amount (EUR)').fill('1300')
    await editor.getByLabel('Deadline').fill('2030-07-14')
    await editor.getByLabel(/Deliverables/).fill('45-minute set and soundcheck')
    await editor.getByLabel(/rights/i).fill('Organic use for 30 days')
    await button('Send offer').click()
    await button('Accept offer v2').waitFor()
    await capture(page, '02-SYNQ-Connect')
    await button('Accept offer v2').click()
    await button('Confirm acceptance').click()
    await button('Generate contract').click()
    await page.locator('.contract-kind select').selectOption('brand-artist')
    await button('Generate draft').click()
    await page.locator('.contract-paper').getByText(/\[DEMO\] Live set/).first().waitFor()
    await capture(page, '03-SYNQ-Contract')
    await page.getByRole('dialog',{name:'Draft contract'}).getByRole('button',{name:'Close',exact:true}).click()
    await button('RO').click()
    await page.setViewportSize({width:390,height:844})
    await button('Termeni').click()
    await button('Generează contract').click()
    const mobileContract = page.getByRole('dialog',{name:'Ciornă de contract'})
    await mobileContract.getByLabel('Ce tip de colaborare este?').selectOption('brand-artist')
    await mobileContract.getByRole('button',{name:'Generează ciorna',exact:true}).press('Enter')
    await mobileContract.getByRole('heading',{name:'2 din 2 · Verifică și exportă'}).waitFor()
    assert.match(await mobileContract.getByRole('region',{name:'De completat sau de verificat'}).innerText(),/Denumirea legală a părții A/)
    assert.ok(await mobileContract.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1))
    await capture(page, '05-SYNQ-Contract-mobile')
    const dossiers = async p => {
      const response = await p.context().request.get(origin + '/api/v1/partners/connect/dossiers')
      assert.equal(response.status(), 200)
      return (await response.json()).dossiers
    }
    await page.reload()
    const [dossier] = await dossiers(page)
    assert.equal(dossier.acceptedVersion, 2)
    assert.equal(dossier.terms.feeCents, 140000)
    assert.equal(dossier.terms.service, '[DEMO] Live set · 45 min')
    const third = await enter('wrong-account', 'ro', 390)
    assert.deepEqual(await dossiers(third), [])
    await third.getByRole('button', { name: 'Potriviri', exact: true }).click()
    await third.getByRole('button', { name: 'Caută potriviri', exact: true }).click()
    const card = third.locator('.sd-slide-photo')
    await card.scrollIntoViewIfNeeded()
    await capture(third, '04-SYNQ-mobile')
    await card.click()
    await third.getByRole('button', { name: 'Deschide în Connect · Demo' }).waitFor()
    await third.getByRole('button', { name: 'Catalog documentat', exact: true }).click()
    await third.getByRole('combobox', { name: 'Rolul partenerului' }).selectOption('festival')
    await third.getByRole('button', { name: 'Caută festivaluri' }).click()
    await third.getByRole('button', { name: /Atlas Parc Demo/ }).click()
    await third.getByRole('button', { name: 'Deschide în Connect · Demo' }).waitFor()
    assert.deepEqual(forbidden, [])
    assert.deepEqual(errors, [])
    console.log('PASS 4 fictional members, 3 role slides + festival, RO/EN, listed €1,500 → offer €1,300 → simulated counter €1,400 → accepted v2 → desktop and RO mobile guided draft, reload + unrelated account, no external traffic')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })

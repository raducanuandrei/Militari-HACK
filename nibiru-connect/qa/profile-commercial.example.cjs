const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright-core')

// Two disposable signed sessions. No external traffic or actual outreach.
const origin = process.env.SYNQ_TEST_ORIGIN
const sessions = process.env.SYNQ_TEST_SESSION_DIR
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin ?? '') || !sessions || !process.env.CHROMIUM) {
  throw new Error('Use the disposable loopback test-server.py fixture.')
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] })
  try {
    async function open(session, lang, width, hash) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, ignoreHTTPSErrors: true })
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
      await context.addCookies([{ name: 'session', value: await fs.readFile(path.join(sessions, session), 'utf8'), url: origin, secure: true }])
      await context.addInitScript(locale => localStorage.setItem('synq:language', locale), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(origin + '/#' + hash)
      await page.locator('.synq-workspace').waitFor()
      return { context, page, errors }
    }

    const owner = await open('artist', 'ro', 390, 'profile')
    const other = await open('brand', 'en', 1440, 'discover')
    const profile = owner.page.getByRole('form', { name: 'Profil privat' })
    await profile.getByLabel('Nume privat').fill('Nume intern QA')
    await profile.getByLabel('Rol privat').selectOption('creator')
    await profile.getByLabel('Domeniu').selectOption('Food & lifestyle')
    await profile.getByLabel('Obiectiv').selectOption('Expunere')
    await profile.getByLabel('Tariful tău privat (EUR)', { exact: true }).fill('990,00')
    await profile.getByLabel('Ce livrezi pentru acest tarif').fill('Livrabil intern privat')
    await profile.getByLabel('Proiecte anterioare (private)').fill('Proiect confidențial')
    await profile.getByRole('button', { name: 'Salvează profilul privat' }).click()
    await owner.page.getByText('Proiect confidențial', { exact: true }).waitFor()

    const listed = owner.page.getByRole('form', { name: 'Listarea mea în SYNQ', exact: true })
    await listed.getByLabel('Nume de afișare').fill('Atelier UGC QA')
    await listed.getByLabel('Rol afișat').selectOption('creator')
    assert.equal(await listed.getByLabel('Tarif orientativ (EUR, opțional)').inputValue(), '')
    assert.equal(await listed.getByLabel('Proiecte anterioare (opțional)').inputValue(), '')
    await listed.getByLabel('Tarif orientativ (EUR, opțional)').fill('350,50')
    await listed.getByText('Descrie ce primește partenerul pentru acest tarif înainte să publici.').waitFor()
    await listed.getByLabel('Serviciu oferit (opțional)').fill('Două videoclipuri UGC și o revizie')
    await listed.getByLabel('Proiecte anterioare (opțional)').fill('Trei clipuri pentru lansarea unui produs cosmetic')
    const preview = listed.getByRole('region', { name: 'CE VOR VEDEA MEMBRII' })
    await preview.getByText(/Trei clipuri pentru lansarea unui produs cosmetic/).waitFor()
    assert.doesNotMatch(await preview.innerText(), /990|intern|confidențial/i)
    const publish = listed.getByRole('button', { name: 'Publică listarea' })
    assert.equal(await publish.isEnabled(), false)
    await listed.getByRole('button', { name: 'Salvează ciorna' }).click()
    await listed.getByText('Ciornă salvată. Doar tu o poți vedea.').waitFor()

    await other.page.getByRole('button', { name: 'SYNQ members', exact: true }).click()
    await other.page.getByLabel('Name or alias').fill('Atelier UGC QA')
    const search = other.page.getByRole('button', { name: 'Search by name' })
    await search.click()
    await other.page.getByText('No other listed member matches that name.').waitFor()

    await owner.page.reload()
    await listed.getByLabel('Proiecte anterioare (opțional)').waitFor()
    assert.match(await listed.getByLabel('Proiecte anterioare (opțional)').inputValue(), /^Trei clipuri/)
    await listed.getByRole('checkbox').check()
    await publish.click()
    await listed.getByText('Listarea este vizibilă membrilor SYNQ.').waitFor()
    assert.ok(await owner.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))

    await search.click()
    await other.page.getByRole('button', { name: /Atelier UGC QA/ }).click()
    const report = other.page.getByRole('complementary', { name: 'Partner report' })
    await report.getByText('Past work', { exact: true }).waitFor()
    const reportText = await report.innerText()
    assert.match(reportText, /350[.,]50/)
    assert.match(reportText, /Două videoclipuri UGC și o revizie/)
    assert.match(reportText, /Trei clipuri pentru lansarea unui produs cosmetic/)
    assert.doesNotMatch(reportText, /990|intern|confidențial/i)
    assert.deepEqual(owner.errors, [])
    assert.deepEqual(other.errors, [])
    console.log('PASS commercial profile: private details isolated, draft persists, explicit publication, RO mobile and EN report.')
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })

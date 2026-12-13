const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')

// Browser regression suite for the isolated signed-session fixture only.
const origin = process.env.SYNQ_TEST_ORIGIN
const sessions = process.env.SYNQ_TEST_SESSION_DIR
const artifactDir = process.env.SYNQ_TEST_ARTIFACTS
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin ?? '') || !sessions || !process.env.CHROMIUM) {
  throw new Error('Use the disposable loopback test-server.py fixture.')
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  try {
    const capture = async (target, name) => {
      if (artifactDir) await target.screenshot({ path: path.join(artifactDir, name + '.png') })
    }
    async function open(role, { width = 1440, lang = 'ro' } = {}) {
      const session = fs.readFileSync(sessions + '/' + role, 'utf8')
      const context = await browser.newContext({
        viewport: { width, height: 900 }, ignoreHTTPSErrors: true,
        permissions: ['clipboard-read', 'clipboard-write'],
      })
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
      await context.addCookies([{ name: 'session', value: session, url: origin, secure: true }])
      await context.addInitScript(locale => localStorage.setItem('synq:language', locale), lang)
      const page = await context.newPage()
      page.setDefaultTimeout(7500)
      await enter(page)
      return { context, page }
    }
    async function enter(page) {
      const sessionCheck = page.waitForResponse(response => response.url().endsWith('/api/v1/session'))
      await page.goto(origin)
      const workspace = page.locator('.synq-workspace')
      const manual = page.locator('[data-mode="user"]').getByRole('button', { name: 'Intră în SYNQ', exact: true })
      await manual.or(workspace).first().waitFor()
      if (!await workspace.isVisible()) await manual.click()
      await workspace.waitFor()
      assert.equal((await sessionCheck).status(), 200)
    }
    async function findDrafts(page, lang) {
      const en = lang === 'en'
      await page.getByRole('button', { name: en ? 'Matches' : 'Potriviri', exact: true }).click()
      await page.getByRole('button', { name: en ? 'Find matches' : 'Caută potriviri', exact: true }).click()
      await page.getByRole('button', { name: en ? 'List' : 'Listă', exact: true }).click()
      const rows = page.locator('.sd-results .sd-row')
      await rows.nth(1).waitFor()
      const compact = page.locator('.sd-match-row .synq-why--result').first()
      const more = compact.locator('details > summary')
      await more.click()
      assert.equal(await compact.locator('details').evaluate(element => element.open), true)
      assert.ok(await compact.locator('details dl > div').count() >= 2)
      await more.click()
      assert.equal(await compact.locator('details').evaluate(element => element.open), false)
      const copy = []
      const explanations = []
      for (let i = 0; i < 2; i++) {
        await rows.nth(i).click()
        const report = page.getByRole('complementary', { name: en ? 'Partner report' : 'Raportul partenerului' })
        const rationale = report.getByText(en ? /why .*match.*brief|why they could fit/i : /de ce se potrivește cu brief-ul|de ce s-ar potrivi/i).first()
        await rationale.waitFor()
        const reasonBlock = rationale.locator('xpath=..')
        explanations.push(await reasonBlock.innerText())
        await report.getByRole('button', { name: en ? /prepare.*collaboration.*email/i : /pregătește e-mailul de colaborare/i }).click()
        const editor = page.getByRole('dialog')
        await editor.waitFor()
        if (i === 0) await capture(editor, 'email-' + lang)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow')
        const to = editor.getByLabel(en ? /^(to|recipient)$/i : /^destinatar$/i)
        const subject = editor.getByLabel(en ? /^subject$/i : /^subiect$/i)
        const message = editor.getByLabel(en ? /^message$/i : /^mesaj$/i)
        assert.equal(await to.inputValue(), '')
        const original = await message.inputValue()
        assert.ok(original.length > 50)
        copy.push([await subject.inputValue(), original])
        await to.fill('example@example.invalid')
        await subject.fill('QA only')
        await message.fill('Test copiere: ciornă privată.')
        await editor.getByRole('button', { name: en ? /copy message/i : /copiază mesajul/i }).click()
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Test copiere: ciornă privată.')
        await page.keyboard.press('Escape')
        await editor.waitFor({ state: 'hidden' })
      }
      assert.notEqual(copy[0][0], copy[1][0])
      assert.notEqual(copy[0][1], copy[1][1])
      assert.notEqual(explanations[0], explanations[1])
    }
    const desktop = await open('brand', { lang: 'en' })
    assert.equal(await desktop.page.getByRole('dialog').count(), 0)

    const mobile = await open('new-ro', { width: 390 })
    const popup = mobile.page.getByRole('dialog', { name: 'Listează-te în SYNQ' })
    await popup.waitFor()
    await capture(popup, 'listing-invitation-mobile')
    await popup.getByRole('button', { name: 'Personalizează listarea' }).click()
    await mobile.page.waitForURL('**/#profile/listing')
    const form = mobile.page.getByRole('form', { name: 'Listarea mea în SYNQ', exact: true })
    await form.waitFor()
    await capture(form, 'listing-profile-mobile')
    assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'listing fits on mobile')
    await form.locator('input').first().fill('QA Draft Private')
    await form.getByRole('button', { name: 'Salvează ciorna' }).click()
    await form.getByText('Ciornă salvată. Doar tu o poți vedea.').waitFor()

    // A separate browser context, same synthetic account, must not re-open the invitation.
    const reconnected = await open('new-ro', { width: 390 })
    assert.equal(await reconnected.page.getByRole('dialog', { name: 'Listează-te în SYNQ' }).count(), 0)
    await reconnected.page.getByRole('link', { name: 'Profil', exact: true }).click()
    const saved = reconnected.page.getByRole('form', { name: 'Listarea mea în SYNQ' }).locator('input').first()
    await saved.waitFor()
    await reconnected.page.waitForFunction(() => Array.from(document.forms).some(f =>
      Array.from(f.elements).some(e => e.value === 'QA Draft Private')))
    assert.equal(await saved.inputValue(), 'QA Draft Private')

    const dismissed = await open('new-en', { lang: 'en' })
    const invite = dismissed.page.getByRole('dialog', { name: 'Get listed on SYNQ' })
    await invite.getByRole('button', { name: 'Maybe later' }).click()
    await invite.waitFor({ state: 'hidden' })
    await enter(dismissed.page)
    assert.equal(await invite.count(), 0)

    await desktop.page.getByRole('button', { name: 'SYNQ members', exact: true }).click()
    await desktop.page.getByLabel('Name or alias').fill('QA Draft Private')
    await desktop.page.getByRole('button', { name: 'Search by name' }).click()
    await desktop.page.getByText('No other listed member matches that name.').waitFor()
    console.log('PASS one-time listing invite; saved draft stays private')
    if (process.env.SYNQ_TEST_LISTING_ONLY === '1') return

    await findDrafts(desktop.page, 'en')
    await reconnected.page.getByRole('link', { name: 'Descoperă', exact: true }).click()
    await findDrafts(reconnected.page, 'ro')
    console.log('PASS desktop EN and mobile RO: distinct match explanations and editable email drafts; one-time listing invite; saved draft stays private')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })

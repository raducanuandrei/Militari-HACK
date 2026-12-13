const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright-core')
const { SYNQ_TEST_ORIGIN: origin, SYNQ_TEST_SESSION_DIR: sessions, CHROMIUM: executablePath } = process.env
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !executablePath) throw Error('Use loopback QA')

;(async () => {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
  try {
    async function client(user) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 850 }, ignoreHTTPSErrors: true })
      await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      await ctx.addInitScript(() => localStorage.setItem('synq:language', 'en'))
      const signIn = async who => ctx.addCookies([{ name: 'session', value: readFileSync(join(sessions, who), 'utf8'), url: origin, secure: true }])
      if (user) await signIn(user)
      return { page: await ctx.newPage(), signIn }
    }
    const {page} = await client('brand')
    await page.goto(origin + '/#discover')
    await page.getByRole('button', { name: 'Matches', exact: true }).click()
    await page.getByRole('combobox', { name: 'Partner role' }).selectOption('brand')
    await page.locator('.sd-more-filters summary').click()
    await page.getByRole('combobox', { name: 'Industry' }).selectOption('')
    await page.getByRole('button', { name: 'Find matches', exact: true }).click()
    const photo = page.locator('.sd-slide-photo')
    await photo.waitFor()
    const more = page.getByRole('button', { name: 'Show more results' })
    while (await more.isVisible()) {
      await Promise.all([page.waitForResponse(r => r.url().endsWith('/partners/discover')), more.click()])
      await page.getByText('Finding matches…').waitFor({ state: 'hidden' })
    }
    for (let i=0; i<30 && !await photo.getByText('Carrefour România').isVisible(); i++) await photo.press('ArrowRight')
    assert.ok(await photo.getByText('Carrefour România').isVisible())
    await photo.click()
    await page.getByRole('button', { name: 'Prepare collaboration email' }).click()
    const editor = page.getByRole('dialog')
    await editor.getByText('partner@example.test', { exact: true }).waitFor()
    assert.equal(await editor.locator('input[type=email]').count(), 0)
    assert.equal(await editor.getByRole('button', { name: 'Open in email app' }).count(), 0)
    await editor.locator('textarea').fill('Proposal visible only in SYNQ.')
    await editor.getByRole('button', { name: 'Send invitation' }).click()
    await editor.getByText('The invitation was accepted for delivery.').waitFor()
    assert.equal(new URL(page.url()).origin, origin)
    const email = JSON.parse(readFileSync(join(sessions, 'captured'), 'utf8'))
    assert.equal(email.recipient, 'partner@example.test')
    assert.ok(!JSON.stringify(email).includes('Proposal visible only'))
    const hash = new URL(email.url).hash

    const wrong = await client('wrong-account')
    await wrong.page.goto(origin + '/' + hash)
    await wrong.page.getByRole('button', { name: 'Open proposal' }).click()
    await wrong.page.getByRole('alert').getByText(/not available for this account/).waitFor()

    const recipient = await client()
    const landing = recipient.page
    await landing.route('**/api/v1/login?**', async route => {
      await recipient.signIn('artist')
      await route.fulfill({ status: 302, headers: { location: '/?auth=complete#discover' } })
    })
    await landing.goto(origin + '/' + hash)
    await landing.getByRole('heading', { name: 'You received an invitation' }).waitFor()
    await landing.getByRole('button', { name: 'Sign in', exact: true }).click()
    await landing.getByRole('button', { name: 'Open proposal' }).click()
    await landing.getByText('Proposal visible only in SYNQ.', { exact: true }).waitFor()
    assert.match(new URL(landing.url()).hash, /^#invitation\//)
    await landing.reload()
    await landing.getByText('Proposal visible only in SYNQ.', { exact: true }).waitFor()
    console.log('catalog → background notification → verified same-app sign-in → private proposal: OK')
  } finally { await browser.close() }
})().catch(err => { console.error(err); process.exitCode = 1 })

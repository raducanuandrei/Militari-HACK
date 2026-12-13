// Run with the disposable HTTPS server from qa/test-server.py, never a deployment.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const origin = process.env.SYNQ_TEST_ORIGIN
const sessions = process.env.SYNQ_TEST_SESSION_DIR
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !process.env.CHROMIUM) {
  throw Error('A loopback test server and disposable sessions are required.')
}

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']})
  try {
    const context = await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:360,height:740}})
    await context.addCookies([{name:'session',value:fs.readFileSync(sessions+'/brand','utf8'),url:origin,secure:true}])
    const forbidden = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin || /\/(research|live|gmail|stripe|email|checkout|portal|sync|login|callback|logout)(\/|$)/.test(url.pathname)) {
        forbidden.push(url.pathname)
        return route.abort()
      }
      return route.continue()
    })

    const page = await context.newPage()
    page.setDefaultTimeout(7500)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => {
      delete AbortSignal.any
      delete AbortSignal.timeout
      localStorage.setItem('synq:language','en')
    })
    const home = origin + '/?auth=complete#discover'
    const main = name => page.getByRole('main',{name,exact:true})
    const link = name => page.getByRole('link',{name,exact:true})
    await page.goto(home)
    await main('Discover').waitFor()
    await page.waitForURL(origin + '/#discover')
    await link('Connect').click()
    await main('Connect').waitFor()
    await page.locator('.connect.synq-connected').waitFor()
    assert.deepEqual(errors, [])

    // Simulate a stale lazy chunk. No automatic retry or exposed error details.
    await page.route(/\/assets\/BillingPage-[\w-]+\.js$/, r=>r.abort(), {times:1})
    await link('Subscription').click()
    const reload = page.getByRole('button',{name:'Reload page'})
    await reload.waitFor()
    assert(!/https?:|@|SYNQ QA/.test(await page.locator('body').innerText()))
    await reload.click()
    await main('Subscription').waitFor()
    assert.equal(page.url(), origin + '/#billing')

    // A missing entry script must leave a reachable retry even with no JS.
    await page.route(/\/assets\/index-[\w-]+\.js$/, r=>r.abort(), {times:1})
    await page.goto(home)
    const retry = page.getByRole('link',{name:/Reîncarcă.*Reload/})
    await retry.waitFor()
    await retry.click()
    await main('Discover').waitFor()
    assert.deepEqual(forbidden, [])
    console.log('PASS auth handoff without AbortSignal shortcuts; Connect; blocked lazy and entry chunks + user retry; no provider requests.')
  } finally { await browser.close() }
})().catch(err=>{console.error(err); process.exitCode=1})

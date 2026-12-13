// Run with the same disposable HTTPS fixture and environment as browser-flow.example.cjs.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const origin = process.env.SYNQ_TEST_ORIGIN
const sessions = process.env.SYNQ_TEST_SESSION_DIR
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessions || !process.env.CHROMIUM) {
  throw Error('A loopback test server and disposable sessions are required.')
}
const names = {
  ro: ['Descoperă','Connect','Campanii','Profil','Abonament'],
  en: ['Discover','Connect','Campaigns','Profile','Subscription'],
}
const routes = ['discover','connect','campaigns','profile','billing']

;(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']})
  try {
    const context = await browser.newContext({ignoreHTTPSErrors:true})
    await context.addCookies([{name:'session',value:fs.readFileSync(sessions+'/brand','utf8'),url:origin,secure:true}])
    await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
    const p = await context.newPage()
    p.setDefaultTimeout(7500)
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.goto(origin+'/#profile/listing')
    const nav = p.getByRole('navigation',{name:/Navigare principală|Main navigation/})
    const listing = p.getByRole('form',{name:/Listarea mea în SYNQ|SYNQ listing/})
    await listing.waitFor()
    assert(await listing.evaluate(e=>document.activeElement===e))
    assert.equal(await nav.locator('[aria-current="page"]').getAttribute('href'),'#profile')
    for (const width of [1440,390,320]) {
      await p.setViewportSize({width,height:width>800?900:750})
      for (const lang of ['ro','en']) {
        await p.getByRole('button',{name:lang.toUpperCase(),exact:true}).click()
        const links = nav.getByRole('link')
        assert.deepEqual(await links.evaluateAll(items=>items.map(a=>a.getAttribute('aria-label'))), names[lang])
        for (const [i,route] of routes.entries()) {
          const label = names[lang][i]
          const link = nav.getByRole('link',{name:label,exact:true})
          if (width>800) { await link.focus(); await link.press('Enter') }
          else await link.click()
          await p.getByRole('main',{name:label,exact:true}).waitFor()
          await p.waitForFunction(title=>document.title===title && document.activeElement?.tagName==='H1',label+' · SYNQ')
          assert.equal(p.url(),origin+'/#'+route)
          assert.equal(await nav.locator('[aria-current="page"]').count(),1)
          assert.equal(await link.getAttribute('aria-current'),'page')
          if (route==='connect' && lang==='en') {
            if (width<=800) {
              const chat = await p.locator('.connect.synq-connected').boundingBox()
              const menu = await nav.boundingBox()
              assert(chat.y + chat.height <= menu.y, 'Menu covers the chat composer')
            }
            await p.screenshot({path:'SYNQ-menu-'+width+'.png'})
          }
          const targets = await links.evaluateAll(items=>items.map(a=>{
            const {left,top,width,height} = a.getBoundingClientRect()
            const hit = document.elementFromPoint(left+width/2,top+height/2)
            return width>=44 && height>=44 && a.contains(hit) && a.scrollWidth<=a.clientWidth
          }))
          assert(targets.every(Boolean), 'Menu tap target not accessible: '+[width,lang,route,targets].join(' '))
        }
        await p.goBack()
        await p.getByRole('main',{name:names[lang][3],exact:true}).waitFor()
        await p.goForward()
        await p.getByRole('main',{name:names[lang][4],exact:true}).waitFor()
      }
    }
    assert.deepEqual(errors,[])
    console.log('PASS menu: 5 routes × RO/EN × 1440/390/320, listing deep-link focus, keyboard, history, target size, current page and hit testing')
  } finally { await browser.close() }
})().catch(err=>{console.error(err); process.exitCode=1})

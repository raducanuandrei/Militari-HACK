const assert = require('node:assert/strict')
const { join, resolve, sep } = require('node:path')
const { chromium } = require('playwright-core')
// Build apps/web first. No real API, provider, or signed session needed.
const executablePath = process.env.CHROMIUM
const dist = resolve(__dirname, '../apps/web/dist')
const sources = [{ title: 'QA 1', url: 'https://one.example/' }]
function card(name, i, lang) {
  const local = (ro, en) => lang === 'ro' ? ro : en
  const slug = 'artist-' + name.toLowerCase().replace(/ +/g, '-')
  const rationale = local('Exemplu de test, fără date reale despre artist.', 'Sample report for layout testing. Not real artist research.')
  const criteria = [
    { key: 'precedent', status: 'supports', detail: local('Exemplu de public comun', 'Sample audience overlap'), sourceUrl: sources[0].url },
    { key: 'delivery', status: 'partial', detail: local('Exemplu de termen strâns', 'Sample tight deadline'), sourceUrl: sources[0].url },
  ]
  return {
    id: 'grounded-000000000000000' + i, targetKind: 'artist', name, category: 'Pop', rationale,
    fit: null, evidenceCoverage: 33,
    evidence: [...criteria.map(item => ({ detail: item.detail, url: item.sourceUrl })), { detail: rationale, url: sources[0].url }],
    report: { criteria, benefitRequester: '', benefitPartner: '', verificationQuestion: local('Data este disponibilă?', 'Is the date available?') },
    portrait: i === 2 ? null : { url: '/partner-portraits/' + slug + '.jpg', creditUrl: '/partner-portraits/credits.html#' + slug },
    businessContact: null,
  }
}

;(async () => {
  const browser = await chromium.launch({ executablePath, args:['--no-sandbox','--disable-dev-shm-usage'] })
  try {
    for (const [width,lang] of [[390,'ro'],[1440,'en'],[320,'en']]) {
      const t = (ro,en)=>lang==='en'?en:ro
      const context=await browser.newContext({viewport:{width,height:900},ignoreHTTPSErrors:true,reducedMotion:'reduce'})
      const errors = [], statuses = [], posts = []
      const host = 'https://synq-review.test'
      await context.addCookies([{name:'session',value:'synthetic',url:host,secure:true}])
      await context.addInitScript(lang=>localStorage.setItem('synq:language',lang),lang)
      await context.route('**/*',async route=>{
        const req=route.request()
        const url=new URL(req.url())
        if(url.origin!==host){errors.push(url.origin); return route.abort()}
        if(url.pathname.startsWith('/api/')) {
          if((await req.allHeaders())['cookie']) errors.push('cookie')
          if(url.pathname==='/api/v1/partners/qys/status') {
            statuses.push(req.method())
            return route.fulfill({json:{available:true}})
          }
          if(url.pathname==='/api/v1/partners/qys'){
            posts.push(req.postDataJSON())
            if(posts.length===2)return route.fulfill({status:429,json:{detail:'credits exhausted'}})
            const cards=['Delia','Killa Fonic','INNA','byron'].map((name,i)=>card(name,i,lang))
            return route.fulfill({json:{answer:'test',sources,suggestionsHtml:posts.length===1?'':'<script>fake()</script>',cards}})
          }
          if(url.pathname==='/api/v1/partners/public-catalog')return route.fulfill({status:503,json:{}})
          errors.push(url.pathname); return route.abort()
        }
        const path = join(dist, url.pathname==='/'?'index.html':url.pathname)
        if (!path.startsWith(dist + sep)) return route.abort()
        return route.fulfill({path})
      })
      const page=await context.newPage()
      page.setDefaultTimeout(4500)
      page.on('pageerror',err=>errors.push(err.message))
      const button=(ro,en)=>page.getByRole('button',{name:t(ro,en),exact:true})
      const qys=button('Caută cu QYS','Search with QYS')
      try{
        await page.goto(host+'/?demo=1#discover')
        await button('Festival','Festival').click()
        await button('Artiști','Artists').click()
        await button('Caut artiști pentru lineup','Find artists for the lineup').click()
        await page.locator('.synq-refinements summary').click()
        await page.getByLabel(t('Oraș preferat (opțional)','Preferred city (optional)')).fill('Private City')
        await button('Vezi rezumatul','Review your brief').click()
        await page.getByLabel(t('Nume afișat','Display name')).fill('Private Name')
        await button('Intră în SYNQ','Enter SYNQ').click()
        await qys.waitFor()
        await button('Catalog documentat','Documented catalog').click()
        await button('Potriviri','Matches').click()
        assert.deepEqual(posts,[])
        await qys.click()
        await page.locator('.sd-slide-score').waitFor()
        assert.equal(await page.locator('.sd-slide-score b').innerText(),'–')
        const text=await page.locator('.sd-slide-body').innerText()
        assert.ok(text.includes(t('Exemplu de public comun','Sample audience overlap')))
        assert.ok(text.includes(t('Exemplu de termen strâns','Sample tight deadline')))
        assert.ok((await page.locator('.sd-match-report .sd-link').count())>=2)
        assert.doesNotMatch(await page.locator('body').innerText(),/Gemini|Google Search/i)
        await page.locator('.sd-slide-photo img').evaluate(el=>el.decode())
        await page.locator('.sd-slide-photo').scrollIntoViewIfNeeded()
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
        assert.deepEqual(statuses,['GET'])
        assert.deepEqual(posts,[{category:'Oricare',targetKind:'artist',goal:'Expunere',language:lang,market:'RO',requesterRole:'festival'}])
        await qys.click()
        const fallback=button('Caută în catalog','Search the catalog')
        await fallback.waitFor()
        assert.doesNotMatch(await page.locator('body').innerText(),/credit/i)
        assert.equal(await page.locator('.sd-slide-score').count(),0)
        await qys.click()
        await fallback.waitFor()
        assert.equal(posts.length,3)
        assert.equal(await page.locator('.sd-slide-score').count(),0)
        await fallback.click()
        await page.locator('.sd-slide-photo').getByText('Mira Stelar',{exact:true}).waitFor()
        assert.deepEqual(errors,[])
        console.log('PASS',width,lang,'one status, no cookies/names/city, explicit QYS, photo, criteria, sources, no invented score, no provider, 429/HTML rejection + local fallback')
      }catch(err){
        console.error((await page.locator('body').innerText()).slice(-1800),errors,posts,statuses)
        throw err
      }finally{await context.close()}
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})

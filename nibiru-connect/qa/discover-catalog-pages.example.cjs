const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');

const origin = process.env.SYNQ_TEST_ORIGIN;
const sessionDir = process.env.SYNQ_TEST_SESSION_DIR;
if (!origin || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessionDir || !process.env.CHROMIUM) {
  throw new Error('Use HTTPS on loopback with a disposable QA session and Chromium.');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:960},ignoreHTTPSErrors:true});
    const requests = [];
    await context.addCookies([{name:'session',value:await fs.readFile(sessionDir + '/brand','utf8'),url:origin,secure:true}]);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/v1/partners/discover') requests.push(route.request().postDataJSON());
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(origin + '/#discover');
    await page.getByRole('button',{name:'Potriviri',exact:true}).click();
    const finds = page.getByRole('button',{name:'Caută potriviri',exact:true});
    const select = label => page.getByRole('region',{name:/^(Potriviri|Matches)$/}).getByRole('combobox',{name:new RegExp('^'+label)});
    await select('Cauți ca').selectOption('festival');
    assert.deepEqual(await select('Rolul partenerului').locator('option').evaluateAll(options => options.map(o=>o.value).sort()),
      ['artist','brand','creator','festival']);
    await select('Rolul partenerului').selectOption('artist');
    await select('Obiectiv').selectOption('build_lineup');
    await select('Domeniu').selectOption('');
    await finds.click();
    const results = page.getByRole('region',{name:/^(Rezultate|Results)$/});
    await results.getByRole('button', {name:'Listă',exact:true}).click();
    const rows = results.locator('button.sd-row');
    const more = results.getByRole('button',{name:'Arată mai multe rezultate',exact:true});
    await more.waitFor();
    assert.equal(await rows.count(),10);
    assert.equal(requests[0].goal,'Expunere');
    await rows.nth(1).click();
    const report = page.getByRole('complementary',{name:'Raportul partenerului'});
    const selected = await report.locator('h2').first().innerText();
    await more.click();
    await more.waitFor({state:'hidden'});
    const names = await rows.locator('b').allTextContents();
    assert.equal(names.length,14);
    assert.equal(new Set(names).size,14);
    assert.equal(requests[1].excludeIds.length,10);
    assert.equal(await report.locator('h2').first().innerText(),selected);
    await page.getByRole('button',{name:'EN',exact:true}).click();
    assert.equal(await select('Goal').inputValue(),'build_lineup');
    assert.equal(await rows.count(),14);
    await page.getByRole('checkbox',{name:/^Compare /}).nth(0).setChecked(true);
    await page.getByRole('checkbox',{name:/^Compare /}).nth(1).setChecked(true);
    await page.getByRole('heading',{name:'What makes the difference'}).waitFor();
    await page.getByRole('checkbox',{name:/^Compare /}).nth(2).setChecked(true);
    assert.ok(await page.getByRole('checkbox',{name:/^Compare /}).nth(3).isDisabled());
    await results.getByRole('status').filter({hasText:/3\/3/}).waitFor();
    await page.screenshot({path:'SYNQ-artist-comparison-desktop.png'});
    await select('Partner role').selectOption('brand');
    assert.equal(await select('Goal').inputValue(),'');
    assert.equal(await rows.count(),0);
    assert.equal(await select('Goal').locator('option[value="build_lineup"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS contextual filters, all 14 catalog artists, no duplicates, comparison, RO/EN state, stale results cleared');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});

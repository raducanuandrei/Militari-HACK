const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// Manual QA runner. Test sessions must belong to a disposable, loopback-only backend.
const origin = process.env.SYNQ_TEST_ORIGIN;
const root = process.env.SYNQ_TEST_SESSION_DIR;
if (!origin || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !root || !process.env.CHROMIUM) {
  throw new Error('Set loopback SYNQ_TEST_ORIGIN, disposable SYNQ_TEST_SESSION_DIR and CHROMIUM.');
}
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM, args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    const make = async(role) => {
      const c = await b.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:true});
      await c.addCookies([{name:'session',value:fs.readFileSync(root+'/'+role,'utf8'),url:origin,secure:true}]);
      await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
      await c.addInitScript(() => {
        window.print = () => { if (window.parent !== window) window.parent.__qaPrintedContract = document.body.innerText };
      });
      const p=await c.newPage(); p.setDefaultTimeout(7500); p.on('pageerror', e=>console.error('page error',e.message));
      return {c,p};
    };
    const brand=await make('brand'), artist=await make('artist'), other=await make('wrong-account');
    const openWorkspace = async ({p}, view = '') => {
      await p.goto(origin + '/' + view);
      await p.getByRole('navigation', {name: 'Navigare principală'}).waitFor();
      await p.getByRole('button', {name: 'EN', exact: true}).click();
    };
    await openWorkspace(artist, '#profile');
    const profile=artist.p.getByRole('form',{name:'Private profile'});
    await profile.getByLabel('Private name').fill('QA Private Artist');
    await profile.getByLabel('Private role').selectOption('artist');
    await profile.getByLabel('Industry').selectOption({index:1});
    await profile.getByLabel('Goal').selectOption({index:1});
    await profile.getByRole('button',{name:'Save private profile'}).click();
    await artist.p.getByText('A private profile is saved.').first().waitFor();
    const listing=artist.p.getByRole('form',{name:'SYNQ listing'});
    await listing.locator('input').nth(0).fill('Mara Demo');
    await listing.locator('select').selectOption('artist');
    await listing.locator('input,textarea').nth(1).fill('Acoustic set');
    await listing.locator('input,textarea').nth(2).fill('1500');
    await listing.getByRole('checkbox').check();
    await listing.getByRole('button',{name:/publish/i}).click();
    await artist.p.getByRole('button',{name:/unlist profile/i}).waitFor();
    await openWorkspace(brand);
    await brand.p.getByRole('link',{name:'Discover',exact:true}).click();
    await brand.p.getByLabel('Name or alias').fill('Mara Demo');
    await brand.p.getByRole('button',{name:'Search by name'}).click();
    await brand.p.getByRole('button',{name:/Mara Demo/}).click();
    await brand.p.screenshot({path:'SYNQ-Discover-desktop.png'});
    await brand.p.getByLabel('Message for partner').fill('QA: Are you available for our summer event?');
    await brand.p.getByRole('button',{name:'Send in Connect'}).click();
    await brand.p.getByRole('button',{name:'Propose offer',exact:true}).waitFor();
    const api = '/api/v1/partners/connect';
    const inbox = await brand.c.request.get(origin+api+'/inbox');
    assert.equal(inbox.status(),200);
    const snapshot = await inbox.json();
    const tid=snapshot.threads[0].threadId;
    await brand.p.getByRole('button',{name:'Propose offer',exact:true}).click();
    const dealForm = brand.p.locator('.synq-c-editor');
    await dealForm.getByLabel(/Service/).fill('Acoustic set');
    await dealForm.getByLabel('Offer amount (EUR)').fill('1300');
    await dealForm.getByLabel('Deadline').fill('2027-07-14');
    await dealForm.getByLabel(/Deliverables/).fill('45-min set + soundcheck');
    await dealForm.getByLabel(/rights/i).fill('Organic use for 30 days');
    // A transient poll failure must not discard an in-progress reply or offer.
    const reply = brand.p.getByLabel('Reply', {exact:true});
    const sendOffer = dealForm.getByRole('button',{name:'Send offer',exact:true});
    const refresh = brand.p.getByRole('button',{name:'Refresh messages',exact:true});
    const sendReply = brand.p.getByRole('button',{name:'Send reply',exact:true});
    const paused = brand.p.getByText('Refresh before sending or accepting an offer.');
    const checkDrafts = async () => {
      assert.equal(await reply.inputValue(),'Unsent reply');
      assert.equal(await dealForm.getByLabel('Offer amount (EUR)').inputValue(),'1300');
      assert.equal(await dealForm.getByLabel(/rights/i).inputValue(),'Organic use for 30 days');
    };
    await reply.fill('Unsent reply');
    await brand.p.route('**'+api+'/inbox', route=>route.fulfill({status:503,body:'Unavailable'}));
    await refresh.click();
    await brand.p.getByText('Messages are out of date.',{exact:false}).waitFor();
    await checkDrafts();
    assert(await sendReply.isDisabled());
    assert(await sendOffer.isDisabled());
    await brand.p.unroute('**'+api+'/inbox');
    await refresh.click();
    await paused.waitFor({state:'hidden'});
    assert(await sendReply.isEnabled());
    await brand.p.route('**'+api+'/deals/*', route=>route.abort('connectionfailed'));
    await refresh.click();
    await paused.waitFor();
    await checkDrafts();
    assert(await sendOffer.isDisabled());
    await brand.p.unroute('**'+api+'/deals/*');
    await refresh.click();
    await paused.waitFor({state:'hidden'});
    await checkDrafts();
    await sendOffer.click();
    await brand.p.getByText('Latest version · v1', {exact:false}).first().waitFor();
    await artist.p.getByRole('link',{name:'Connect',exact:true}).click();
    await artist.p.getByText('Latest version · v1', {exact:false}).first().waitFor();
    await artist.p.getByRole('button',{name:'Counteroffer',exact:true}).click();
    await artist.p.getByLabel('Offer amount (EUR)').fill('1450');
    await artist.p.getByRole('button',{name:'Send counteroffer',exact:true}).click();
    await artist.p.getByText('Latest version · v2', {exact:false}).first().waitFor();
    await brand.p.getByRole('button',{name:'Refresh messages',exact:true}).click();
    await brand.p.getByRole('button',{name:/Accept offer v2/}).click();
    await brand.p.getByRole('button',{name:'Confirm acceptance'}).click();
    await brand.p.getByText('Terms agreed · v2', {exact:false}).first().waitFor();
    await brand.p.screenshot({path:'SYNQ-Connect-desktop.png'});
    await brand.p.getByRole('button',{name:'Generate contract',exact:true}).click();
    const modal = brand.p.getByRole('dialog',{name:'Draft contract'});
    const preview = modal.locator('.contract-paper');
    const generate = modal.getByRole('button',{name:'Generate draft',exact:true});
    assert.equal(await generate.isEnabled(), false);
    for (const kind of ['brand-brand','brand-creator']) {
      await modal.getByLabel('What kind of partnership is this?').selectOption(kind);
      assert.equal(await preview.count(),0);
      if (kind === 'brand-brand') {
        await modal.getByLabel('Brand A — Legal name').fill('North Bank QA');
        await modal.getByLabel('Brand B — Legal name').fill('Retail Studio QA');
        await modal.getByText('Date, reference and other details (optional)',{exact:true}).click();
        await modal.getByLabel('Number / reference').fill('SYNQ QA 001');
        await modal.getByLabel('Document date').fill('2027-07-01');
      }
      await generate.click();
      await modal.getByRole('heading',{name:'2 of 2 · Review and export',exact:true}).waitFor();
      await preview.getByText(/oferta v2 acceptată/).waitFor();
      await preview.getByText(/Organic use for 30 days/).waitFor();
      await preview.getByText(/45-min set/).waitFor();
      assert.match(await preview.innerText(),/1[\s.]?450,00/);
      assert.doesNotMatch(await preview.innerText(),/1[\s.]?300,00/);
      const needsReview = modal.getByRole('region',{name:'Incomplete or to confirm'});
      assert.match(await needsReview.innerText(),/Exclusivity not specified in the offer/);
      if (kind === 'brand-brand') {
        assert.match(await preview.innerText(),/North Bank QA/);
        assert.match(await preview.innerText(),/Retail Studio QA/);
        assert.match(await preview.innerText(),/SYNQ QA 001.*2027-07-01/);
        assert.doesNotMatch(await needsReview.innerText(),/Legal name of party/);
        await modal.getByRole('button',{name:'Print / PDF',exact:true}).click();
        await brand.p.waitForFunction(() => window.__qaPrintedContract?.includes('SYNQ QA 001'));
      } else {
        assert.match(await needsReview.innerText(),/Legal name of party A/);
        assert.match(await preview.innerText(),/\[DE COMPLETAT ȘI VALIDAT\]/);
        assert.doesNotMatch(await preview.innerText(),/North Bank QA|Retail Studio QA/);
      }
      const downloading = brand.p.waitForEvent('download');
      await modal.getByRole('button',{name:'Download Word'}).click();
      const download = await downloading;
      assert.equal(download.suggestedFilename(),'SYNQ-Ciorna-'+kind+'-v2.docx');
      assert(fs.statSync(await download.path()).size>1000);
      await modal.getByRole('button',{name:'Back to details',exact:true}).click();
      if (kind === 'brand-brand') assert.equal(await modal.getByLabel('Brand A — Legal name').inputValue(),'North Bank QA');
    }
    await modal.getByRole('button',{name:'Close',exact:true}).click();
    // A definitive denial removes private content, even when a draft exists.
    await brand.p.route('**'+api+'/inbox', route=>route.fulfill({status:403,body:'Denied'}));
    await refresh.click();
    await brand.p.getByText('Could not load your chats.',{exact:false}).waitFor();
    assert.equal(await reply.count(),0);
    assert.equal(await brand.p.locator('.synq-c-accepted').count(),0);
    await brand.p.unroute('**'+api+'/inbox');
    await refresh.click();
    await brand.p.getByText('Terms agreed · v2', {exact:false}).first().waitFor();
    assert.equal(await reply.inputValue(),'');

    await brand.p.getByRole('link',{name:'Campaigns',exact:true}).click();
    await brand.p.getByText('Terms agreed, not signed · v2').waitFor();
    await brand.p.getByRole('button',{name:'Finance',exact:true}).click();
    await brand.p.getByLabel('Estimated margin per customer (EUR)').fill('50');
    await brand.p.getByText('Break-even customers: 29').waitFor();
    await brand.p.screenshot({path:'SYNQ-Dosar-desktop.png'});
    await brand.p.reload();
    await brand.p.getByText('Terms agreed, not signed · v2').waitFor();
    const accepted=await brand.c.request.get(origin+api+'/deals/'+tid+'/dossier');
    const archive=await accepted.json();
    assert.equal(archive.acceptedVersion,2); assert.equal(archive.terms.feeCents,145000);
    const unassociated=await other.c.request.get(origin+api+'/dossiers'); assert.deepEqual((await unassociated.json()).dossiers,[]);
    const artistArchive=await artist.c.request.get(origin+api+'/dossiers'); assert.equal((await artistArchive.json()).dossiers[0].id,archive.id);
    console.log('PASS browser: profile + listing, search and chat, preserve drafts on transient errors, guided accepted-v2 B2B and creator draft, DOCX and Print/PDF, clear on denial, agree and reload dossier, Finance, uninvolved account isolation');
  } finally { await b.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});

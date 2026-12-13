const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const origin = process.env.SYNQ_TEST_ORIGIN;
const sessionDir = process.env.SYNQ_TEST_SESSION_DIR;
if (!origin || !/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || !sessionDir || !process.env.CHROMIUM) {
  throw new Error('Set loopback SYNQ_TEST_ORIGIN, disposable SYNQ_TEST_SESSION_DIR and CHROMIUM.');
}

const preferenceEndpoint = '/api/v1/partners/account-profile/discovery';

async function open(browser, role, viewport) {
  const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true });
  const signIns = [];
  const searches = [];
  const session = await fs.readFile(path.join(sessionDir, role), 'utf8');
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/v1/login') {
      signIns.push(Object.fromEntries(url.searchParams));
      // The loopback server issues these synthetic sessions. Auth0 calls are tested
      // separately against a mocked provider through the real backend routes.
      await context.addCookies([{ name: 'session', value: session, url: origin, secure: true }]);
      return route.fulfill({ status: 302, headers: { location: '/?auth=complete#discover' } });
    }
    if (/\/partners\/(discover|live|research)$/.test(url.pathname)) searches.push(route.request().postDataJSON());
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/?account=1');
  const button = name => page.getByRole('button', { name, exact: true });
  return { context, page, button, signIns, searches, errors };
}

async function assertFits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
}

async function assertAboveFold(page, action) {
  await action.waitFor();
  const box = await action.boundingBox();
  assert.ok(box && box.y > 0 && box.height >= 44 && box.y + box.height < page.viewportSize().height - 72);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
  const start = (role, viewport) => open(browser, role, viewport);
  try {
    const artist = await start('onboarding-artist', { width: 1440, height: 1000 });
    const { page, button } = artist;
    await page.getByRole('heading', { name: 'Cine ești?' }).waitFor();
    assert.equal(await button('Vezi rezumatul').count(), 0);
    for (const role of ['Brand', 'Artist', 'Creator', 'Festival']) await button(role).waitFor();
    await button('Creator').click();
    const partners = page.getByRole('group', { name: 'Rolul partenerului' });
    await partners.waitFor();
    assert.deepEqual(await partners.getByRole('button').allTextContents(), ['Branduri', 'Artiști', 'Creatori', 'Festivaluri']);
    await button('Branduri').focus();
    await page.keyboard.press('Enter');
    assert.equal(await button('Branduri').getAttribute('aria-pressed'), 'true');
    await button('Caut campanii plătite').click();
    assert.equal(await button('Vezi rezumatul').isEnabled(), true);
    await button('Artiști').click();
    await button('Muzică originală pentru un proiect').waitFor();
    assert.equal(await button('Caut campanii plătite').count(), 0);
    assert.equal(await button('Vezi rezumatul').isEnabled(), false);
    await button('Înapoi').click();
    await button('Artist').click();
    await button('Festivaluri').click();
    await button('Vreau să cânt la festivaluri').click();
    await page.locator('.synq-refinements summary').click();
    await button('Muzică și festivaluri').click();
    await page.getByLabel('Oraș preferat (opțional)').fill('Sibiu');
    await button('EN').click();
    assert.equal(await button('Play at festivals').getAttribute('aria-pressed'), 'true');
    assert.equal(await button('Music and festivals').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByLabel('Preferred city (optional)').inputValue(), 'Sibiu');
    await button('Review your brief').click();
    await page.getByText('Discover → Documented catalog').waitFor();
    await assertFits(page);
    assert.deepEqual(artist.searches, []);
    assert.deepEqual(artist.signIns, []);
    await button('Edit').click();
    assert.equal(await page.getByLabel('Preferred city (optional)').inputValue(), 'Sibiu');
    await button('Review your brief').click();
    await page.screenshot({path: 'SYNQ-onboarding-preview-desktop.png'});
    await button('Create account').click();
    await button('Find festivals').waitFor();
    assert.equal(await page.getByLabel('Preferred city', { exact: true }).inputValue(), 'Sibiu');
    assert.equal(await page.getByRole('button', {name: /ARTmania/}).count(), 0);
    assert.deepEqual(artist.signIns, [{mode: 'signup', lang: 'en'}]);
    const startFestivals = button('Find festivals in the catalog');
    await assertAboveFold(page, startFestivals);
    await startFestivals.press('Enter');
    const results = page.getByRole('region', {name: 'Results', exact: true});
    await results.getByRole('button', { name: /ARTmania/ }).waitFor();
    assert.match(await results.getByRole('button').first().innerText(), /ARTmania/);
    assert.ok(await results.evaluate(element => element === document.activeElement));
    await button('View results').waitFor();
    await results.getByRole('button', { name: /ARTmania/ }).click();
    await page.locator('.sd-report [data-discover-action-slot]').waitFor({state: 'attached'});
    assert.equal(await button('Prepare a message').count(), 0);
    assert.equal(await page.getByLabel('Draft for the organiser').count(), 0);
    await page.getByLabel('Preferred city', { exact: true }).fill('Cluj');
    assert.equal(await button('View results').count(), 0);
    assert.equal(await startFestivals.count(), 0);
    await button('Save industry and city').click();
    await page.getByText('Filters saved.').waitFor();
    await page.reload();
    await button('Find festivals').waitFor();
    assert.equal(await page.getByLabel('Preferred city', { exact: true }).inputValue(), 'Cluj');
    assert.deepEqual(artist.searches, []);
    await artist.page.getByRole('button', { name: 'Matches', exact: true }).click();
    await artist.page.getByText('Edit search filters', { exact: true }).click();
    await artist.page.getByRole('combobox', { name: 'Goal', exact: true }).selectOption('artist_new_markets');
    await artist.button('Search the festival catalog').click();
    const carried = artist.page.locator('[data-festival-brief]');
    await carried.getByRole('heading', { name: 'Reach new audiences at festivals' }).waitFor();
    assert.match(await carried.innerText(), /aggregate audience data/);
    assert.equal(await artist.button('Save industry and city').count(), 0);
    await artist.button('RO').click();
    await carried.getByRole('heading', { name: 'Public nou la festivaluri' }).waitFor();
    assert.equal((await (await artist.context.request.get(origin + preferenceEndpoint)).json()).preferences.intent, 'play_festivals');
    assert.deepEqual(artist.searches, []);

    await artist.context.close();

    const festival = await start('onboarding-festival', {width: 390, height: 844});
    const guest = festival.page;
    await festival.button('Festival').click();
    await festival.button('Branduri').click();
    await festival.button('Caut sponsori').click();
    await guest.locator('.synq-refinements summary').click();
    await guest.getByLabel('Oraș preferat (opțional)').fill('București');
    await festival.button('Vezi rezumatul').click();
    await guest.getByText('Descoperă → Potriviri').waitFor();
    await assertFits(guest);
    await guest.screenshot({path: 'SYNQ-onboarding-preview-mobile.png'});
    await festival.button('Am deja cont').click();
    await festival.button('Caută potriviri').waitFor();
    assert.deepEqual(festival.signIns, [{mode: 'login', lang: 'ro'}]);
    assert.deepEqual(festival.searches, []);
    assert.equal(await guest.getByRole('combobox', {name: 'Cauți ca'}).count(), 0);
    assert.ok(!(await guest.locator('.sd-more-filters').evaluate(el => el.open)));
    assert.match(await guest.locator('.sd-filter-context').innerText(), /Din preferințele salvate.*Festival.*Caut sponsori/);
    await guest.getByText('Modifică filtrele', {exact: true}).click();
    assert.equal(await guest.getByLabel('Rolul partenerului').inputValue(), 'brand');
    assert.equal(await guest.getByRole('combobox', {name: /Domeniu/}).inputValue(), '');
    assert.equal(await guest.getByRole('combobox', {name: /Obiectiv/}).inputValue(), 'find_sponsors');
    const startBrands = festival.button('Caută branduri în catalog');
    await assertAboveFold(guest, startBrands);
    await startBrands.click();
    await guest.getByRole('region', {name: 'Rezultate', exact: true}).locator('.sd-row, .sd-slide-photo').first().waitFor();
    const mobileResults = guest.getByRole('region', {name: 'Rezultate', exact: true});
    assert.ok(await mobileResults.evaluate(element => element === document.activeElement && element.getBoundingClientRect().top < 200));
    await festival.button('Vezi rezultatele').click();
    assert.equal(festival.searches.length, 1);
    assert.equal(festival.searches[0].city, 'București');
    assert.equal(festival.searches[0].category, 'Oricare');
    assert.equal(festival.searches[0].goal, 'Finanțare');
    await festival.button('Căutare online').click();
    assert.equal(await startBrands.count(), 0);
    assert.equal(await festival.button('Vezi rezultatele').count(), 0);
    assert.equal(festival.searches.length, 1);
    await festival.button('Catalog local').click();
    await startBrands.waitFor();
    await guest.getByLabel('Rolul partenerului').selectOption('artist');
    assert.equal(await startBrands.count(), 0);
    assert.equal(await guest.getByRole('combobox', {name: /Obiectiv/}).inputValue(), '');
    assert.equal(await festival.button('Caută potriviri').isEnabled(), false);
    const festivalGoal = guest.getByRole('combobox', {name: /Obiectiv/});
    await festivalGoal.selectOption('build_lineup');
    assert.match(await festivalGoal.innerText(), /Headliner pentru public și bilete/);
    await guest.screenshot({path: 'SYNQ-festival-artist-match-filters.png'});
    await festival.button('Caută potriviri').click();
    await guest.getByRole('region', {name: 'Rezultate', exact: true}).locator('.sd-row, .sd-slide-photo').first().waitFor();
    assert.equal(festival.searches[1].goal, 'Expunere');
    assert.equal(festival.searches[1].targetKind, 'artist');
    assert.equal(await guest.getByText('Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.').count(), 0);
    await guest.getByLabel('Rolul partenerului').selectOption('festival');
    await guest.getByRole('combobox', {name: /Obiectiv/}).selectOption('festival_coproduce');
    await festival.button('Caută în catalogul de festivaluri').click();
    await guest.getByRole('region', {name: 'Rezultate', exact: true}).getByRole('button', {name: /ARTmania/}).waitFor();
    assert.equal(festival.searches.length, 2);
    await guest.getByRole('link', {name: 'Profil', exact: true}).click();
    await guest.getByRole('region', {name: 'Preferințe Discover'}).getByText('Caut sponsori').waitFor();

    await festival.context.close();

    const returning = await start('onboarding-festival', {width: 1366, height: 800});
    await returning.button('Brand').click();
    await returning.button('Creatori').click();
    await returning.button('Caut creatori pentru o campanie').click();
    await returning.button('Vezi rezumatul').click();
    await returning.button('Am deja cont').click();
    await returning.page.getByRole('region', {name: 'Obiectivul tău'}).getByText('Caut sponsori').waitFor();

    await returning.context.close();

    const skipped = await start('wrong-account', {width: 1366, height: 800});
    await skipped.button('Sari peste').click();
    await skipped.page.getByRole('heading', {name: 'Acces în cont'}).waitFor();
    await skipped.button('Am deja cont').click();
    await skipped.button('Caută după nume').waitFor();
    assert.equal(await skipped.page.locator('.synq-brief-slot').count(), 0);
    const response = await skipped.context.request.get(origin + preferenceEndpoint);
    assert.equal((await response.json()).preferences, null);
    await skipped.button('Potriviri').click();
    assert.equal(await skipped.button('Caută potriviri').isEnabled(), true);
    await skipped.page.getByLabel('Cauți ca').selectOption('brand');
    await skipped.page.getByLabel('Rolul partenerului').selectOption('artist');
    assert.equal(await skipped.button('Caută potriviri').isEnabled(), false);
    assert.match(await skipped.page.getByRole('combobox', { name: 'Obiectiv', exact: true }).innerText(), /Artist ambasador de brand/);
    assert.doesNotMatch(await skipped.page.getByRole('combobox', { name: 'Obiectiv', exact: true }).innerText(), /Headliner/);
    for (const scenario of [artist, festival, returning, skipped]) assert.deepEqual(scenario.errors, []);
    console.log('PASS onboarding: role buttons, RO/EN, skip, signup and sign-in, saved preferences, one-click catalog and focused results, prepared Discover filters, festival sources and reserved action space');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

# Stripe pentru SYNQ

Facturarea se găsește în **Abonament / Subscription** după autentificare. SYNQ folosește Stripe Checkout pentru plata abonamentului și Stripe Customer Portal pentru facturi, card și anulare.

| Plan | Preț de pilot | Ce oferă |
| --- | --- | --- |
| SYNQ Free | 0 € | Discover, profil, mesaje, campanii și un set implicit de filtre |
| SYNQ Pro lunar | 9 € / lună | Free plus până la 10 căutări salvate cu nume propriu, disponibile pe dispozitivele contului |
| SYNQ Pro anual | 90 € / an, achitat integral | Aceleași funcții, la prețul a 10 luni la tariful de pilot |

Un abonament se potrivește utilizării recurente a căutărilor. Poți testa o plată unică mai târziu dacă lansezi un livrabil separat, de exemplu un raport de campanie. Cele două prețuri Pro sunt decizii de pilot și se configurează în Stripe. SYNQ afișează prețurile primite de la Stripe. Modulul facturează accesul la SYNQ. Înțelegerile și sumele dintre partenerii din Connect se gestionează separat.

## Activează plata în sandbox

1. **Pregătește stagingul.** În Vercel, folosește `nibiru-connect/` ca director rădăcină și un URL HTTPS stabil pentru preview. Folosește Auth0 de test cu `AUTH_DISABLED=false` și callbackul exact `https://<staging>/api/v1/callback`. Folosește o bază Turso separată și setează `TURSO_DATABASE_URL` și `TURSO_AUTH_TOKEN` în mediul de server. Pentru o singură instanță locală poți folosi `NIBIRU_OFFERS_DB` cu un fișier SQLite persistent. [Ghidul web SYNQ](SYNQ-WEB.md)
2. **Creează un produs și două prețuri în sandboxul Stripe.** În Product catalog, creează `SYNQ Pro` și adaugă două prețuri recurente, **EUR lunar** și **EUR anual**, cu tarif fix per unitate. Poți începe cu 9 € lunar și 90 € anual. Copiază cele două ID-uri `price_…`, câte unul pentru fiecare perioadă. [Produse și prețuri Stripe](https://docs.stripe.com/products-prices/manage-prices)
3. **Configurează portalul Stripe în același sandbox.** În setările Customer Portal, activează istoricul facturilor, actualizarea metodei de plată și anularea la finalul perioadei. Dacă vrei să permiți schimbarea între lunar și anual din portal, adaugă ambele prețuri și alege cum se aplică diferențele de tarif. Poți folosi configurația implicită sau ID-ul unei configurații `bpc_…`. [Configurarea Customer Portal](https://docs.stripe.com/customer-management/integrate-customer-portal)
4. **Creează destinația de webhook.** În Stripe Workbench, creează un endpoint pentru evenimente din contul tău, cu payload **snapshot**, la `https://<staging>/api/v1/partners/billing/webhook`. Endpointul trebuie să fie accesibil serverelor Stripe. Verifică și protecția deploymentului Vercel, care poate respinge cererea înainte să ajungă în aplicație. Copiază secretul `whsec_…` al acestui endpoint. [Configurarea webhookurilor](https://docs.stripe.com/webhooks)

   Selectează următoarele evenimente.

   - `checkout.session.completed`
   - `checkout.session.expired`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `customer.subscription.paused`
   - `customer.subscription.resumed`
   - `invoice.paid`
   - `invoice.payment_failed`

5. **Setează variabilele de server pentru staging.** Folosește un API secret key din același sandbox și secretul webhookului creat acolo. Pe Vercel, limitează-le la mediul Preview folosit. Pentru rulare locală, setările citite de aplicație sunt în `backend/.env` sau în mediul procesului. Păstrează cheile în secret store-ul serverului. [Cheile Stripe](https://docs.stripe.com/keys)

   ```dotenv
   SYNQ_STRIPE_MODE=test
   SYNQ_STRIPE_SECRET_KEY=sk_test_...
   SYNQ_STRIPE_WEBHOOK_SECRET=whsec_...
   SYNQ_STRIPE_PRICE_MONTHLY=price_...
   SYNQ_STRIPE_PRICE_ANNUAL=price_...
   SYNQ_BILLING_ORIGIN=https://<staging>
   SYNQ_STRIPE_PORTAL_CONFIGURATION=
   SYNQ_STRIPE_AUTOMATIC_TAX=0
   ```

6. **Redeploy și verifică fluxul.** Deschide exact domeniul din `SYNQ_BILLING_ORIGIN`, intră cu un cont Auth0 de test și selectează **Abonament**. Confirmă că vezi eticheta **Stripe în mod de test** și ambele prețuri. Alege lunar, verifică suma afișată în Checkout și plătește cu cardul de test `4242 4242 4242 4242`, o dată viitoare și un CVC de trei cifre. În Workbench confirmă livrarea cu succes a webhookului. În SYNQ confirmă activarea Pro, salvează și aplică două căutări, apoi verifică accesul din alt browser. Repetă cu anual și cu un al doilea cont. Verifică și revenirea din Checkout fără plată, factura și anularea din portal. [Carduri de test Stripe](https://docs.stripe.com/testing) · [Testarea abonamentelor](https://docs.stripe.com/billing/testing)

### Webhook local cu Stripe CLI

Pornește local aplicația autentificată, cu baza de test și variabilele din sandbox. Pentru forward folosește portul aplicației. Rulează `stripe login`, apoi:

```sh
stripe listen --forward-to http://127.0.0.1:8000/api/v1/partners/billing/webhook
```

Pune secretul `whsec_…` afișat de CLI în `SYNQ_STRIPE_WEBHOOK_SECRET` pentru instanța locală și repornește backendul. Păstrează domeniul și protocolul folosite de browser în `SYNQ_BILLING_ORIGIN`, iar pentru Auth0 folosește callbackul înregistrat pentru instanța de test. Dacă backendul local folosește HTTPS cu un certificat local, configurează forwardul pentru acea adresă. Inițiază testul din SYNQ pentru ca evenimentul să aparțină clientului Stripe asociat contului tău. [Stripe CLI și forwardul webhookurilor](https://docs.stripe.com/webhooks#local-listener)

## Trecerea la plăți reale

1. Activează contul Stripe pentru plăți reale și completează configurarea comerciantului. Confirmă tarifele, politica de anulare și rambursare, datele de suport și modul de afișare a taxelor. Dacă folosești Stripe Tax, configurează produsul și înregistrările aplicabile, verifică prețurile cu sau fără taxe incluse și setează `SYNQ_STRIPE_AUTOMATIC_TAX=1` după testare. [Activarea contului](https://docs.stripe.com/get-started/account/activate) · [Stripe Tax în Checkout](https://docs.stripe.com/tax/checkout/page)
2. Configurează produsul, ambele prețuri, Customer Portal și webhookul în modul live. Folosește domeniul public HTTPS și baza persistentă de producție. Setează `SYNQ_STRIPE_MODE=live`, cheia `sk_live_…`, secretul live al webhookului și ID-urile de preț live în mediul de producție. Păstrează stagingul în sandbox. [Cheile de test și live](https://docs.stripe.com/keys)
3. Verifică prezentarea prețurilor și portalul pe domeniul public înainte să comunici lansarea. Monitorizează livrările de webhook, plățile eșuate, rambursările și disputele în Stripe. Pentru suspendarea accesului după o rambursare sau dispută, gestionează și starea abonamentului în Stripe. SYNQ acordă Pro pe baza abonamentului activ, menține accesul până la data de încheiere programată și revine la Free după expirare. Reînnoirile rămân programate în Stripe dacă oprești modulul de facturare din aplicație. [Evenimentele abonamentelor](https://docs.stripe.com/billing/subscriptions/webhooks)

## Verificare tehnică și operare

- În mod implicit, `SYNQ_STRIPE_MODE=off`. Rutele de plată devin disponibile doar în modul configurat, cu autentificare și prețuri valide. Stripe colectează datele cardului pe pagina găzduită.
- Endpointul verifică semnătura pe corpul original al cererii și procesează evenimentele fără dublarea efectului. Consultă Stripe pentru starea curentă înainte să schimbe accesul. **Actualizează starea / Refresh status** oferă o reconciliere manuală din aplicație.
- Păstrează același produs Stripe când schimbi prețul pentru abonamentele viitoare. Creează un Price nou și schimbă ID-ul de server pentru perioada respectivă. Abonamentele existente își păstrează prețul din Stripe până la o modificare explicită. [Gestionarea prețurilor](https://docs.stripe.com/products-prices/manage-prices)
- Pentru testele locale rulează, din `nibiru-connect/`, `python -m unittest backend.test_billing`. Testele folosesc răspunsuri Stripe simulate, semnături de webhook și un fișier SQLite temporar.

import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, CreditCard, ExternalLink, RotateCw } from 'lucide-react'
import { pick, type Language, type Pair } from '../discover/model'
import { billingRequest, BillingError, type Billing, type Interval, type Price } from './api'
import './billing.css'

const intervals = ['month', 'year'] as const
const managed = new Set(['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'])
const statuses: Record<string, Pair> = {
  active: ['Activ', 'Active'], trialing: ['În probă', 'Trial'], past_due: ['Plată restantă', 'Payment overdue'],
  unpaid: ['Neplătit', 'Unpaid'], incomplete: ['Plată în așteptare', 'Payment pending'],
  incomplete_expired: ['Plată expirată', 'Payment expired'], canceled: ['Încheiat', 'Ended'], paused: ['Suspendat', 'Paused'],
}

function returnState() {
  const value = new URLSearchParams(location.search).get('billing')
  return value === 'success' || value === 'cancelled' || value === 'portal' ? value : null
}

export function BillingPage({ language }: { language: Language }) {
  const [returnFrom, setReturnFrom] = useState(returnState)
  const [state, setState] = useState<Billing>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<Interval | 'portal' | 'sync' | 'reset'>()
  const t = (ro: string, en: string) => pick(language, [ro, en])

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    let attempt = 0
    const shouldSync = returnFrom === 'success' || returnFrom === 'portal'
    if (returnFrom) {
      const url = new URL(location.href)
      url.searchParams.delete('billing')
      history.replaceState(history.state, '', url)
    }

    async function check() {
      try {
        const result = await billingRequest<Billing>(shouldSync ? '/sync' : '', shouldSync ? {} : undefined, controller.signal)
        if (controller.signal.aborted) return
        setState(result)
        if (returnFrom === 'success' && result.plan !== 'pro' && result.enabled && ++attempt < 5) {
          timer = window.setTimeout(() => void check(), 3000)
        }
      } catch {
        if (controller.signal.aborted) return
        setError(shouldSync ? 'stripe_unavailable' : 'billing_unavailable')
        if (shouldSync) {
          try { setState(await billingRequest<Billing>('', undefined, controller.signal)) }
          catch { /* The existing error has enough context. */ }
        }
      }
    }

    void check()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [returnFrom])

  const blocked = Boolean(state?.status && managed.has(state.status) && !(state.status === 'incomplete' && state.checkoutInterval))
  const waiting = returnFrom === 'success' && state?.plan !== 'pro'
  const ending = state?.cancelAt
  const date = ending || state?.periodEnd
  const formatter = new Intl.NumberFormat(language === 'ro' ? 'ro-RO' : 'en-IE', { style: 'currency', currency: 'EUR', currencyDisplay: 'narrowSymbol' })
  const amount = (price: Price) => formatter.format(price.amount / 100)
  const monthly = state?.prices.month
  const yearly = state?.prices.year
  const savings = monthly && yearly && monthly.taxBehavior === yearly.taxBehavior
    ? Math.max(0, monthly.amount * 12 - yearly.amount) : 0
  const formatDate = (epoch: number) => new Date(epoch * 1000).toLocaleDateString(language === 'ro' ? 'ro-RO' : 'en-IE', { dateStyle: 'medium' })

  async function action(value: NonNullable<typeof busy>) {
    if (busy) return
    setBusy(value); setError('')
    let redirecting = false
    try {
      if (value === 'sync') {
        setState(await billingRequest<Billing>(state?.enabled ? '/sync' : '', state?.enabled ? { lang: language } : undefined))
      } else if (value === 'reset') {
        await billingRequest('/checkout/reset', { lang: language })
        setState(await billingRequest<Billing>())
        setReturnFrom(null)
      } else {
        const portal = value === 'portal'
        const result = await billingRequest<{ url: string }>(portal ? '/portal' : '/checkout',
          portal ? { lang: language } : { lang: language, interval: value })
        location.assign(result.url)
        redirecting = true
      }
    } catch (failure) {
      const code = failure instanceof BillingError ? failure.code : 'stripe_unavailable'
      setError(code)
      if (failure instanceof BillingError && failure.status === 409) {
        try { setState(await billingRequest<Billing>()) } catch { /* The existing error has enough context. */ }
      }
    } finally { if (!redirecting) setBusy(undefined) }
  }

  const errors: Record<string, Pair> = {
    billing_unavailable: ['Nu am putut încărca abonamentele.', 'Subscriptions could not be loaded.'],
    subscription_already_exists: ['Ai deja un abonament. Îl poți gestiona în Stripe.', 'You already have a subscription. Manage it in Stripe.'],
    another_checkout_is_open: ['Ai o plată deschisă pentru altă perioadă. Reia plata sau schimbă perioada.', 'You have an open checkout for another interval. Resume it or change the billing interval.'],
    checkout_awaiting_confirmation: ['Stripe verifică plata. Actualizează starea abonamentului.', 'Stripe is confirming the payment. Refresh your subscription status.'],
    billing_origin_mismatch: ['Deschide pagina de abonamente pe domeniul configurat pentru plăți.', 'Open the subscription page on the configured billing domain.'],
    checkout_rate_limited: ['Ai încercat de prea multe ori în ultima oră. Reia plata deschisă sau încearcă din nou mai târziu.',
      'You have opened too many checkouts in the last hour. Resume the open checkout or try again later.'],
    stripe_unavailable: ['Nu am putut confirma operațiunea cu Stripe. Încearcă din nou.', 'We could not confirm the action with Stripe. Try again.'],
  }

  return <section className="sd synq-billing" aria-label={t('Planuri și facturare', 'Plans and billing')}>
    {state?.mode === 'test' && <p className="synq-billing-test"><CreditCard size={16} aria-hidden />{t('Stripe în mod de test', 'Stripe test mode')}</p>}
    {returnFrom === 'cancelled' && <p role="status">{t('Ai revenit din Stripe. Poți continua plata sau schimba perioada.', 'You returned from Stripe. You can resume checkout or change the billing interval.')}</p>}
    {returnFrom === 'success' && <p role="status">{state?.plan === 'pro' ? t('Abonamentul Pro este activ.', 'Your Pro subscription is active.')
      : t('Așteptăm confirmarea abonamentului de la Stripe.', 'We’re waiting for Stripe to confirm your subscription.')}</p>}

    <div className="sd-panel synq-billing-current">
      <div>
        <h2>{t('Planul tău', 'Your plan')} · {state?.plan === 'pro' ? 'SYNQ Pro' : state ? 'SYNQ Free' : '…'}</h2>
        {state?.status && statuses[state.status] && <p>{pick(language, statuses[state.status])}</p>}
        {date && blocked && <p>{ending ? t('Se încheie pe', 'Ends on') : t('Perioada curentă se încheie pe', 'Current period ends on')} <strong>{formatDate(date)}</strong></p>}
      </div>
      <div className="synq-billing-actions">
        {state?.canManage && <button className="sd-action" type="button" disabled={Boolean(busy)} onClick={() => void action('portal')}>
          {t('Gestionează în Stripe', 'Manage in Stripe')} <ExternalLink size={16} aria-hidden />
        </button>}
        <button className="sd-action" type="button" disabled={Boolean(busy) || (!state && !error)} onClick={() => void action('sync')}>
          <RotateCw size={16} aria-hidden />{busy === 'sync' ? t('Se actualizează…', 'Refreshing…') : t('Actualizează starea', 'Refresh status')}
        </button>
      </div>
    </div>

    <div className="synq-plan-grid">
      <article className="sd-panel synq-plan">
        <h2>SYNQ Free</h2>
        <p className="synq-plan-price">{formatter.format(0)}</p>
        <ul>
          <li><Check size={16} aria-hidden />{t('Descoperă membri și potriviri din catalog', 'Discover members and catalog matches')}</li>
          <li><Check size={16} aria-hidden />{t('Profil, mesaje și campanii în Connect', 'Profile, messages and campaigns in Connect')}</li>
          <li><Check size={16} aria-hidden />{t('Un set de filtre implicite', 'One set of default filters')}</li>
        </ul>
      </article>
      <article className="sd-panel synq-plan synq-plan-pro">
        <h2>SYNQ Pro</h2>
        <ul>
          <li><Check size={16} aria-hidden />{t('Tot ce include Free', 'Everything in Free')}</li>
          <li><Check size={16} aria-hidden />{language === 'ro' ? `Până la ${state?.presetLimit ?? 10} căutări salvate cu nume propriu` : `Up to ${state?.presetLimit ?? 10} named saved searches`}</li>
          <li><Check size={16} aria-hidden />{t('Aplici filtrele salvate cu un clic, de pe orice dispozitiv', 'Apply saved filters in one click on any device')}</li>
        </ul>
        <div className="synq-billing-options">
          {intervals.map(interval => {
            const price = state?.prices[interval]
            const open = state?.checkoutInterval === interval
            const label = interval === 'month' ? t('Lunar', 'Monthly') : t('Anual', 'Yearly')
            return <div key={interval} className="synq-billing-option">
              <strong>{label}</strong>
              {price && <>
                <span className="synq-plan-price">{amount(price)} <small>{interval === 'month' ? t('/ lună', '/ month') : t('/ an', '/ year')}</small></span>
                {interval === 'year' && savings > 0 && <small>{language === 'ro'
                  ? `Economisești ${formatter.format(savings / 100)} față de plata lunară`
                  : `Save ${formatter.format(savings / 100)} compared with monthly billing`}</small>}
                {price.taxBehavior !== 'unspecified' && <small>{price.taxBehavior === 'inclusive' ? t('Taxe incluse', 'Tax included') : t('Plus taxe, dacă se aplică', 'Plus tax where applicable')}</small>}
              </>}
              {price && !blocked && !waiting && <button type="button" className={'sd-action' + (interval === 'month' || open ? ' sd-primary' : '')}
                disabled={Boolean(busy) || Boolean(state?.checkoutInterval && !open)} onClick={() => void action(interval)}>
                {busy === interval ? t('Se deschide Stripe…', 'Opening Stripe…')
                  : open ? t('Reia plata în Stripe', 'Resume Stripe checkout')
                    : interval === 'month' ? t('Alege plata lunară', 'Choose monthly billing') : t('Alege plata anuală', 'Choose yearly billing')}
                <ArrowUpRight size={16} aria-hidden />
              </button>}
            </div>
          })}
        </div>
        {state?.enabled && !blocked && !waiting && <p className="sd-note">{t('Se reînnoiește automat. Poți anula din portalul Stripe.', 'Renews automatically. Cancel in the Stripe portal.')}</p>}
        {state?.checkoutInterval && !blocked && !waiting && <button className="sd-action" type="button" disabled={Boolean(busy)} onClick={() => void action('reset')}>
          {t('Închide plata și schimbă perioada', 'Close checkout and change billing interval')}
        </button>}
        {state && !state.enabled && <p className="sd-note">{t('Plata nu este disponibilă în acest mediu.', 'Checkout is unavailable in this environment.')}</p>}
        {!state && !error && <p role="status">{t('Se încarcă prețurile…', 'Loading prices…')}</p>}
      </article>
    </div>
    {error && <p role="alert">{pick(language, errors[error] ?? errors.stripe_unavailable)}</p>}
  </section>
}

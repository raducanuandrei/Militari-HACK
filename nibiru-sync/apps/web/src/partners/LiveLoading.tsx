import { useLocale } from '../i18n/locale'
import { optionLabel } from '../i18n/options'
import { liveMarkets } from './discoveryModel'
import type { LiveMarket, TargetKind } from './discoveryModel'

export function PartnerArt({ category, index }: { category: string; index: number }) {
  const visual = /sport|hidratar|fitness/i.test(category) ? 'flow'
    : /financ|retail|banc/i.test(category) ? 'grid'
    : ['rings', 'flow', 'grid'][index % 3]
  return (
    <svg viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice" className={`nb-art nb-art--${visual}`} aria-hidden="true">
      {visual === 'rings' && <g fill="none" stroke="currentColor">
        <circle cx="478" cy="85" r="118" strokeWidth="31" opacity=".31" />
        <circle cx="528" cy="106" r="128" strokeWidth="1.5" opacity=".72" />
        <circle cx="520" cy="96" r="98" strokeWidth="7" opacity=".42" />
        <circle cx="550" cy="100" r="60" strokeWidth="1" opacity=".8" />
        <path d="M75 41h93m-93 9h52M417 169h110m-82 10h111" strokeWidth="1" opacity=".37" />
      </g>}
      {visual === 'flow' && <g fill="none" stroke="currentColor">
        <path d="M247 233C394 198 397 65 527 42s141 28 141 28" strokeWidth="36" opacity=".2" />
        <path d="M234 228C410 176 414 47 548 32s139 38 139 38" strokeWidth="2" opacity=".83" />
        <path d="M285 239C421 197 435 84 552 64s130 22 130 22" strokeWidth="6" opacity=".6" />
        <path d="M346 240c130-55 130-139 231-152s109 16 109 16M341 260c155-58 150-135 246-150s99 20 99 20" strokeWidth="1" opacity=".63" />
      </g>}
      {visual === 'grid' && <g fill="none" stroke="currentColor" transform="rotate(-18 488 89)">
        <rect x="376" y="-25" width="233" height="230" rx="44" strokeWidth="20" opacity=".18" />
        <rect x="396" y="12" width="186" height="169" rx="28" strokeWidth="2" opacity=".88" />
        <rect x="430" y="42" width="117" height="110" rx="22" strokeWidth="8" opacity=".5" />
        <path d="M354 180h280M350 191h284M407 8v153M555 8v153" opacity=".3" />
      </g>}
    </svg>
  )
}

const slots = [0, 1, 2, 3, 4]
const targets: Record<TargetKind, [string, string]> = {
  artist: ['artiști', 'artists'], brand: ['branduri', 'brands'], creator: ['creatori', 'creators'],
}

// One announcement, not five fake results. Reuse the real rail's geometry but
// keep all placeholder slots out of the accessibility tree and tab order.
export function LiveLoading({ kind, market }: { kind: TargetKind; market: LiveMarket }) {
  const { t, locale } = useLocale()
  return <section className="nb-result nb-pending">
    <p className="nb-small nb-live-note">LIVE · {optionLabel(locale, liveMarkets[market])} · Wikidata + Gemini</p>
    <div role="status" aria-atomic="true">
      <h1 tabIndex={-1} data-nb-focus>{t('Căutăm', 'Finding')} {t(...targets[kind])}…</h1>
      <p className="nb-small">{t('Verificăm profilurile publice. Vei vedea până la 5 propuneri, fiecare cu un raport.', 'Checking public profiles. You’ll see up to 5 suggestions, each with a report.')}</p>
    </div>
    <div className="nb-pending-rail" aria-busy="true" aria-hidden="true">
      <div className="nb-shortlist">
        {slots.map(index => <div key={index} className="nb-partner nb-skeleton" data-current={index === 0}>
          <div className="nb-partner-header">
            <PartnerArt category="" index={index} />
            <div className="nb-partner-banner"><span /><span /></div>
          </div>
          <div className="nb-partner-body">
            <span /><span />
            <div className="nb-procontra"><span /><span /></div>
            <div className="nb-skeleton-report"><span /></div>
          </div>
        </div>)}
      </div>
      <div className="nb-dots">{slots.map(index => <span key={index} />)}</div>
    </div>
  </section>
}

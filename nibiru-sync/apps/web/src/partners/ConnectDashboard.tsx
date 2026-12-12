import { useLocale } from '../i18n/locale'
import { Clock3, Layers, MessagesSquare, MessageCircleHeart } from 'lucide-react'
import type { OfferSummary } from './connectTools'
import './connectDashboard.css'

const stages = [
  { id: '', label: 'Toate', en: 'All', icon: Layers },
  { id: 'pending', label: 'În așteptare', en: 'Pending', icon: Clock3 },
  { id: 'counter', label: 'Contraoferte', en: 'Counteroffers', icon: MessagesSquare },
  { id: 'interested', label: 'Interes confirmat', en: 'Interested', icon: MessageCircleHeart },
] as const

// A single projection of the current search. Do not fetch private terms to
// infer budget, ROI or a signed agreement from an expression of interest.
export function ConnectDashboard({ items, selected, onFilter }: {
  items: OfferSummary[]
  selected: string
  onFilter: (status: string) => void
}) {
  const { t } = useLocale()
  return <div className="nb-connect-summary" role="group" aria-label={t('Filtre rapide pentru negocierile recente', 'Quick filters for recent negotiations')}>
    {stages.map(({ id, label, en, icon: Icon }) => {
      const count = id ? items.filter(item => item.status === id).length : items.length
      return <button type="button" key={id} aria-pressed={selected === id}
        onClick={() => onFilter(selected === id ? '' : id)}>
        <span><strong>{count}</strong><Icon size={18} aria-hidden /></span>
        {t(label, en)}
      </button>
    })}
  </div>
}

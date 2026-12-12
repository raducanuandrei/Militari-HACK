import { Clock3, Layers, MessagesSquare, MessageCircleHeart } from 'lucide-react'
import type { OfferSummary } from './connectTools'
import './connectDashboard.css'

const stages = [
  { id: '', label: 'Toate', icon: Layers },
  { id: 'pending', label: 'În așteptare', icon: Clock3 },
  { id: 'counter', label: 'Contraoferte', icon: MessagesSquare },
  { id: 'interested', label: 'Interes confirmat', icon: MessageCircleHeart },
] as const

// A single projection of the current search. Do not fetch private terms to
// infer budget, ROI or a signed agreement from an expression of interest.
export function ConnectDashboard({ items, selected, onFilter }: {
  items: OfferSummary[]
  selected: string
  onFilter: (status: string) => void
}) {
  return <div className="nb-connect-summary" role="group" aria-label="Filtre rapide pentru negocierile recente">
    {stages.map(({ id, label, icon: Icon }) => {
      const count = id ? items.filter(item => item.status === id).length : items.length
      return <button type="button" key={id} aria-pressed={selected === id}
        onClick={() => onFilter(selected === id ? '' : id)}>
        <span><strong>{count}</strong><Icon size={18} aria-hidden /></span>
        {label}
      </button>
    })}
  </div>
}

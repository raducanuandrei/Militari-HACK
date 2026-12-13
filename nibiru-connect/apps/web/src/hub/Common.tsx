import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Account } from './model'
import { formatEur } from '../engine/pricing'

export function Modal({ title, close, children, closeLabel = 'Închide' }: { title: string; close: () => void; children: ReactNode; closeLabel?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="popup"
      aria-label={title}
      ref={ref}
      onCancel={(event) => { if (event.target === event.currentTarget) close() }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="flow">
        <div className="between">
          <h2>{title}</h2>
          <button className="square" aria-label={closeLabel} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Badge({ name }: { name: string }) {
  return (
    <span aria-hidden className="sigil">
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Totals({ account: a }: { account: Account }) {
  const active = a.campaigns.filter((c) => c.stage === 'Activă')
  const amount = active.reduce((n, c) => n + c.proposal.price.totalEur, 0)
  return (
    <div className="totals">
      {[
        ['Campanii active', active.length],
        ['Buget disponibil', formatEur(a.limit - amount)],
        ['Valoare activă', formatEur(amount)],
        ['Ciorne', a.campaigns.filter((c) => c.stage === 'Ciornă').length],
      ].map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  )
}

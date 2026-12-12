import { useContext } from 'react'
import { MessagesSquare } from 'lucide-react'
import { Contacts } from './useConnect'
import type { Campaign } from '../hub/model'
export function Contact({ c }: { c: Campaign }) {
  const { open, threads } = useContext(Contacts)
  const t = threads.find((x) => x.c.id === c.id)
  return (
    <>
      <button type="button" className="btn btn--secondary no-print" onClick={() => open(c)}>
        <MessagesSquare size={16} />
        Contact Partner
      </button>
      {t && <small>Connect · {t.phase}</small>}
    </>
  )
}

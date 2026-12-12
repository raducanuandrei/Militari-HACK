import { useEffect, useRef, useState } from 'react'
import { Bell, CalendarClock, RefreshCw } from 'lucide-react'
import './watch.css'

type WatchInput = {
  title: string; category: string; city: string; goal: string
  targetKind?: 'brand' | 'artist' | 'creator'
  genre?: string; genres?: string[]; artistType?: string; eventDate?: string | null; budgetEur?: string | number | null
}
type Item = {
  id: string; title: string; category: string; targetKind: string; newPartners: string[]
  partnerName: string; followupDate: string | null; followupDue: boolean; ended: boolean
}
const base = '/api/v1/partners/watch'
const changed = 'nibiru:watch-change'
const followupDay = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())

function payload(brief: WatchInput, follow?: { partnerName: string; followupDate: string }) {
  const num = String(brief.budgetEur ?? '').trim().replace(',', '.')
  return {
    title: brief.title, category: brief.category, city: brief.city, goal: brief.goal,
    targetKind: brief.targetKind ?? 'brand', genre: brief.genres?.[0] ?? brief.genre ?? '', genres: brief.genres ?? [],
    artistType: brief.targetKind === 'artist' ? brief.artistType ?? '' : '', eventDate: brief.eventDate || null,
    budgetEur: num !== '' && Number.isFinite(Number(num)) ? Number(num) : null,
    ...follow,
  }
}

async function startWatch(data: ReturnType<typeof payload>) {
  const response = await fetch(base, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal: AbortSignal.timeout(8000),
  })
  if (response.status === 401) throw new Error('Intră în cont ca să salvezi urmărirea.')
  if (response.status === 409) throw new Error('Ai ajuns la limita de 12 urmăriri.')
  if (!response.ok) throw new Error('Nu am putut salva. Verifică data și încearcă din nou.')
  window.dispatchEvent(new Event(changed))
}

export function WatchBrief({ brief }: { brief: WatchInput }) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const save = async () => {
    setPending(true)
    try {
      await startWatch(payload(brief))
      setMessage('Brief urmărit. Opțiunile noi din catalog apar la redeschiderea aplicației.')
      setSaved(true)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Urmărirea nu s-a salvat.')
    } finally { setPending(false) }
  }
  return <section className="nb-watch nb-watch-inline">
    <button type="button" className="nb-watch-btn" disabled={pending || saved} onClick={() => void save()}><Bell size={16} aria-hidden="true" />{saved ? 'Brief urmărit' : 'Urmărește brief-ul'}</button>
    <p role="status">{message || 'Semnal în aplicație pentru opțiuni noi din catalog. Fără căutări plătite sau e-mailuri automate.'}</p>
  </section>
}

export function WatchFollowup({ brief, partnerName }: { brief: WatchInput; partnerName: string }) {
  const [date, setDate] = useState('')
  const [minimum] = useState(followupDay)
  const maximum = new Date(Date.parse(minimum) + 366 * 86400000).toISOString().slice(0, 10)
  const valid = date !== '' && date >= minimum && date <= maximum
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  async function save() {
    if (!valid || pending) return
    setPending(true)
    try {
      await startWatch(payload(brief, { partnerName, followupDate: date }))
      setMessage('Memento salvat. Îl vei vedea în Alerte.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nu am putut salva mementoul.')
    } finally { setPending(false) }
  }
  return <section className="nb-watch nb-watch-inline">
    <label className="nb-watch-date">
      <span><CalendarClock size={17} aria-hidden="true" /> Când revii cu un mesaj?</span>
      <span className="nb-watch-picker">
        <input type="date" aria-label="Data de follow-up" min={minimum} max={maximum} value={date}
          disabled={pending} onChange={(e) => { setDate(e.target.value); setMessage('') }} />
        {!date && <span aria-hidden="true">Alege o dată</span>}
      </span>
    </label>
    <button type="button" className="nb-watch-btn" disabled={!valid || pending} onClick={() => void save()}>Amintește-mi în aplicație</button>
    <p role="status">{message || (date && !valid ? 'Alege o dată între azi și ' + maximum.split('-').reverse().join('.') + '.' : 'Mementoul apare în Alerte. Nu trimitem mesaje partenerului.')}</p>
  </section>
}

export function WatchInbox() {
  const [items, setItems] = useState<Item[]>([])
  const [issues, setIssues] = useState('')
  const [poll, setPoll] = useState(0)
  const refresh = useRef<AbortController | null>(null)
  useEffect(() => {
    function get() {
      refresh.current?.abort()
      const request = new AbortController()
      refresh.current = request
      const limit = window.setTimeout(() => request.abort(), 8000)
      void fetch(base, { signal: request.signal, cache: 'no-store' }).then(async (response) => {
        if (response.status === 401) return
        if (!response.ok) throw new Error()
        const data = await response.json() as { items?: Item[] }
        if (request.signal.aborted) return
        setItems(Array.isArray(data.items) ? data.items : [])
        setIssues('')
      }).catch(() => { if (!request.signal.aborted) setIssues('Alertele nu sunt disponibile.') })
        .finally(() => window.clearTimeout(limit))
    }
    function onReturn() { if (document.visibilityState === 'visible') get() }
    get()
    window.addEventListener(changed, get)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      refresh.current?.abort()
      window.removeEventListener(changed, get)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [poll])
  const active = items.filter((item) => item.followupDue || item.newPartners.length > 0).length
  async function act(id: string, operation: 'seen' | 'remove') {
    try {
      const response = await fetch(operation === 'seen' ? base + '/' + id + '/seen' : base + '/' + id,
        { method: operation === 'seen' ? 'POST' : 'DELETE', signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error()
      setPoll((n) => n + 1)
    } catch { setIssues('Modificarea nu s-a salvat.') }
  }

  return <details className="nb-watch nb-watch-inbox">
    <summary><Bell size={17} aria-hidden="true" /> Alerte <span className="nb-watch-count">{active}</span></summary>
    <div className="nb-watch-feed">
      <button type="button" className="nb-watch-btn" onClick={() => setPoll((n) => n + 1)}><RefreshCw size={15} aria-hidden="true" /> Actualizează</button>
      {issues && <p role="status">{issues}</p>}
      {!items.length && <p>Nu urmărești încă niciun brief. Alertele apar aici când revii în aplicație.</p>}
      {items.map((item) => <article key={item.id}>
        <strong>{item.title}{item.partnerName ? ' · ' + item.partnerName : ''}</strong>
        <p>{item.followupDue ? 'Follow-up scadent' : item.followupDate ? 'Follow-up pe ' + item.followupDate : item.ended ? 'Eveniment trecut' : 'Brief urmărit'}</p>
        {!!item.newPartners.length && <p>Opțiuni noi din catalog: {item.newPartners.join(', ')}.</p>}
        <div className="nb-watch-row">
          {!!item.newPartners.length && <button type="button" className="nb-watch-btn" onClick={() => void act(item.id, 'seen')}>Marchează văzut</button>}
          <button type="button" className="nb-watch-btn" onClick={() => void act(item.id, 'remove')}>{item.followupDate ? 'Elimină reminderul' : 'Oprește urmărirea'}</button>
        </div>
      </article>)}
    </div>
  </details>
}

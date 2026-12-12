import { useContext, useState } from 'react'
import {
  AudioLines,
  Bell,
  MessagesSquare,
  ChartNoAxesColumn,
  LayoutDashboard,
  Search,
  Sparkles,
  Megaphone,
  UserRound,
} from 'lucide-react'
import { pages, type Account, type Panel, norm, ranking } from './model'
import { Contacts } from '../connect/useConnect'
import { Modal, Badge } from './Common'
import { demoDataset } from '../data/demo/dataset'
const icons = {
  home: LayoutDashboard,
  connect: MessagesSquare,
  work: Sparkles,
  campaigns: Megaphone,
  rank: ChartNoAxesColumn,
  profile: UserRound,
}
export function Header({
  unread,
  used,
  account: a,
  page,
  navigate,
  read,
}: {
  unread: number
  used: number
  account: Account
  page: Panel | 'work'
  navigate: (p: Panel | 'work', term?: string) => void
  read: () => void
}) {
  const { open } = useContext(Contacts)
  const [popup, setPopup] = useState('')
  const [query, setQuery] = useState('')
  const results = [
    ...a.campaigns.map((c) => ({
      name: c.brief.brandName,
      sub: c.proposal.moment.talent + ' · ' + c.proposal.moment.eventName,
      page: 'campaigns' as const,
    })),
    ...demoDataset.talents.map((t) => ({
      name: t.name,
      sub: t.kind === 'artist' ? 'Artist' : 'Creator',
      page: 'rank' as const,
    })),
    ...ranking('emv', '', 0, '').map((r) => ({ name: r.name, sub: r.event, page: 'rank' as const })),
  ].filter((r) => norm(r.name + ' ' + r.sub).includes(norm(query)))
  return (
    <header className="topbar apphead">
      <div className="headrow">
        <span className="logo">
          <AudioLines />
          Nibiru Sync
        </span>
        <span className="demo-pill">{demoDataset.label}</span>
        <button
          className="searchbox"
          aria-label="Caută"
          onClick={() => {
            setQuery('')
            setPopup('search')
          }}
        >
          <Search size={18} />
          <span>Campanii, artiști, sponsori…</span>
        </button>
        <button className="credit chip" onClick={() => setPopup('credits')}>
          {Math.max(0, 520 - used)} credite AI
        </button>
        <button className="square bell" aria-label="Notificări" onClick={() => setPopup('bell')}>
          <Bell size={19} />
          {!a.read && <i />}
        </button>
        <button className="who line" aria-label="Contul meu" onClick={() => navigate('profile')}>
          <Badge name={a.identity.name} />
          <span>
            {a.identity.name}
            <small>Administrator</small>
          </span>
        </button>
      </div>
      <nav className="hubnav" aria-label="Navigare principală">
        <div>
          {(Object.keys(pages) as (Panel | 'work')[]).map((k) => {
            const Icon = icons[k]
            return (
              <button key={k} aria-current={page === k ? 'page' : undefined} onClick={() => navigate(k)}>
                <Icon size={18} />
                {pages[k]}
                {k === 'connect' && unread > 0 && <span className="unread">{unread}</span>}
              </button>
            )
          })}
        </div>
      </nav>
      {popup === 'search' && (
        <Modal title="Căutare" close={() => setPopup('')}>
          <input
            className="input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Termen de căutare"
            placeholder="Nume, artist sau festival"
          />
          {query.trim() &&
            a.campaigns
              .filter((c) =>
                norm(
                  c.proposal.moment.talent + ' ' + c.proposal.moment.eventName + ' ' + c.brief.brandName,
                ).includes(norm(query)),
              )
              .map((c) => (
                <button
                  key={c.id}
                  className="btn btn--secondary"
                  onClick={() => {
                    setPopup('')
                    open(c)
                  }}
                >
                  Contact Partner · {c.proposal.moment.talent} · {c.proposal.moment.title}
                </button>
              ))}
          {!results.length && <p>Nu am găsit campanii, talente sau sponsori.</p>}
          {results.map((r, i) => (
            <button
              key={i}
              className="between flat"
              onClick={() => {
                setPopup('')
                navigate(r.page, r.name)
              }}
            >
              <span>
                {r.name}
                <small>{r.sub}</small>
              </span>
              <small>{pages[r.page]}</small>
            </button>
          ))}
        </Modal>
      )}
      {popup === 'credits' && (
        <Modal title="Credite AI" close={() => setPopup('')}>
          <p>Sold demonstrativ · {Math.max(0, 520 - used)} din 520 credite</p>
          <progress value={Math.max(0, 520 - used)} max="520" />
          <p>
            O extragere sau o redactare finalizată de model consumă un credit simulat în sesiunea curentă.
            Exemplele salvate și calculele locale sunt gratuite.
          </p>
          <small>Contor orientativ. Nu se fac plăți și nu se aplică limite furnizorului AI.</small>
        </Modal>
      )}
      {popup === 'bell' && (
        <Modal title="Notificări" close={() => setPopup('')}>
          {a.history.slice(0, 6).map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          <button className="btn btn--plain" disabled={a.read} onClick={read}>
            {a.read ? 'Toate sunt citite' : 'Marchează ca citite'}
          </button>
        </Modal>
      )}
    </header>
  )
}

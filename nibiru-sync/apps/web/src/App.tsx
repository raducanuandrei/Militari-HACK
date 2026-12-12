import { ArrowLeft, Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Portal, type Profile } from './Portal'
import { profiles, type Role } from './data/demo/profiles'
import { Header } from './hub/Header'
import { Rank } from './hub/Rank'
import { Campaigns } from './hub/Campaigns'
import { Settings } from './hub/Account'
import { initial, pages, type Panel, type Account, type Campaign } from './hub/model'
import { evaluate } from './engine/rules'
import { rosterFor } from './data/demo/profiles'
import './hub/hub.css'
import type { Brief, BriefExtraction } from './engine/types'
import { BriefScreen } from './screens/BriefScreen'
import { CompareScreen } from './screens/CompareScreen'
import { ProposalScreen } from './screens/ProposalScreen'

type Step = 1 | 2 | 3
const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: 'Brief' },
  { n: 2, label: 'Momente' },
  { n: 3, label: 'Propunere' },
]

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [lastRole, setLastRole] = useState<Role>()
  const [drafts, setDrafts] = useState<Partial<Record<Role, string>>>({})
  if (!profile)
    return (
      <Portal
        initialRole={lastRole}
        enter={(p) => {
          setProfile(p)
          setLastRole(p.role)
          window.scrollTo({ top: 0 })
        }}
      />
    )
  return (
    <Workspace
      profile={profile}
      initialText={drafts[profile.role] ?? profiles[profile.role].text}
      onLeave={(text) => {
        setDrafts((previous) => ({ ...previous, [profile.role]: text }))
        setProfile(null)
      }}
    />
  )
}

function Workspace({
  profile,
  initialText,
  onLeave,
}: {
  profile: Profile
  initialText: string
  onLeave: (text: string) => void
}) {
  const [panels, setPanels] = useState<Panel[]>([])
  const page = panels.at(-1) ?? 'work'
  const [text, setText] = useState(initialText)
  const [source, setSource] = useState<string | null>(null)
  const [review, setReview] = useState(false)
  const [step, setStep] = useState<Step>(1)
  const [extraction, setExtraction] = useState<BriefExtraction | null>(null)
  const [brief, setBrief] = useState<Brief | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const reached = useMemo<Step>(
    () =>
      review &&
      brief &&
      brief.brandName.trim() &&
      brief.budgetEur > 0 &&
      brief.dateFrom &&
      brief.dateTo >= brief.dateFrom
        ? selectedId
          ? 3
          : 2
        : 1,
    [brief, selectedId, review],
  )

  const storageKey = 'nibiru:demo:2:' + profile.role
  const [account, setAccount] = useState<Account>(() => {
    if (!profile.auth)
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) return JSON.parse(raw)
      } catch {
        /* spațiu privat */
      }
    return initial(profile.role)
  })
  const [warning, setWarning] = useState('')
  const [term, setTerm] = useState('')
  const [revision, setRevision] = useState(0)
  const [creditUse, setCreditUse] = useState(0)
  const [editorVersion, setEditorVersion] = useState(0)
  const [campaignId, setCampaignId] = useState<string>()
  const update = (patch: Partial<Account>, msg: string) => {
    const next = {
      ...account,
      ...patch,
      ...(msg
        ? {
            history: [new Date().toLocaleTimeString('ro-RO') + ' · ' + msg, ...account.history].slice(0, 20),
            read: false,
          }
        : {}),
    }
    setAccount(next)
    if (!profile.auth)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
        setWarning('')
      } catch {
        setWarning('Stocarea locală nu este disponibilă. Exportă datele înainte de a ieși.')
      }
  }
  const navigate = (next: Panel | 'work', search = '') => {
    setTerm(search)
    setRevision((n) => n + 1)
    if (next === 'work') setPanels([])
    else setPanels((prev) => (prev.includes(next) ? prev.slice(0, prev.indexOf(next) + 1) : [...prev, next]))
    window.scrollTo({ top: 0 })
  }
  const reopen = (c?: Campaign, edit = false) => {
    if (edit && c) {
      const data = rosterFor(profile.role)
      const moment = data.moments.find((m) => m.id === c.momentId)
      if (!moment || evaluate(c.brief, moment, data.locks, data.talents).status !== 'ELIGIBLE') edit = false
    }
    setEditorVersion((n) => n + 1)
    setText(c?.text ?? profiles[profile.role].text)
    setSource(c?.text ?? null)
    setExtraction(null)
    setBrief(c?.brief ?? null)
    setSelectedId(c?.momentId ?? null)
    setReview(!!c)
    setCampaignId(edit ? c?.id : undefined)
    go(c ? (edit ? 3 : 2) : 1)
  }
  const go = (s: Step) => {
    setPanels([])
    setStep(s)
    window.scrollTo({ top: 0 })
  }
  const back = () => {
    if (page !== 'work') {
      setTerm('')
      setPanels((prev) => prev.slice(0, -1))
    } else if (step === 3) go(2)
    else if (step === 2) go(1)
    else if (review) setReview(false)
    else onLeave(text)
    window.scrollTo({ top: 0 })
  }
  const destination =
    page !== 'work'
      ? panels.length > 1
        ? pages[panels[panels.length - 2]]
        : 'campanie'
      : step === 3
        ? 'momente'
        : step === 2
          ? 'condiții'
          : review
            ? 'textul inițial'
            : 'alegerea profilului'

  return (
    <>
      <div className="hero-glow" aria-hidden />
      <Header
        used={creditUse}
        account={account}
        page={page}
        navigate={navigate}
        read={() => update({ read: true }, '')}
      />
      <main className={'workspace ' + (page === 'work' ? 'working' : 'wide')}>
        <div className="workbar no-print">
          <button
            type="button"
            className="btn btn--plain back no-print"
            onClick={back}
            title={'Înapoi la ' + destination}
          >
            <ArrowLeft aria-hidden size={18} /> Înapoi
          </button>
          {page === 'work' && (
            <nav aria-label="Pași">
              <ol className="steps">
                {STEPS.map(({ n, label }) => (
                  <li key={n}>
                    <button
                      type="button"
                      aria-current={page === 'work' && step === n ? 'step' : undefined}
                      disabled={n > reached}
                      onClick={() => go(n)}
                    >
                      <span className="steps__num" aria-hidden>
                        {n < step ? <Check size={14} strokeWidth={3} /> : n}
                      </span>
                      {n === 1 ? profiles[profile.role].step : label}
                      <span className="sr-only">{`, pasul ${n} din 3`}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}
        </div>
        {profile.auth && page !== 'work' && (
          <p className="hint">
            Cont conectat · Modificările sunt disponibile în această sesiune. Exportă ofertele înainte de a ieși.
          </p>
        )}
        {warning && <p role="alert">{warning}</p>}
        {page === 'profile' && (
          <Settings
            account={account}
            profile={profile}
            update={update}
            exit={() => (profile.auth ? location.assign('/api/v1/logout') : location.reload())}
          />
        )}
        {page === 'rank' && <Rank key={revision} initial={term} />}
        {(page === 'campaigns' || page === 'home') && (
          <Campaigns
            key={revision}
            account={account}
            update={update}
            home={page === 'home'}
            reopen={reopen}
            navigate={navigate}
            initial={term}
          />
        )}
        <div hidden={page !== 'work'}>
          {step === 1 && (
            <BriefScreen
              role={profile.role}
              text={text}
              setText={setText}
              extraction={extraction}
              resume={!review && !!brief && text === source ? () => setReview(true) : undefined}
              onExtracted={(x) => {
                if (x.source === 'ai') setCreditUse((n) => n + 1)
                setCampaignId(undefined)
                setSelectedId(null)
                setSource(text)
                setReview(true)
                setExtraction(x)
                setBrief(x.brief)
              }}
              brief={review ? brief : null}
              onBriefChange={(b) => {
                setBrief(b)
                setCampaignId(undefined)
                setSelectedId(null)
              }}
              onContinue={() => go(2)}
            />
          )}
          {step === 2 && brief && (
            <CompareScreen
              role={profile.role}
              brief={brief}
              onBriefChange={(b) => {
                setCampaignId(undefined)
                setBrief(b)
              }}
              selectedId={selectedId}
              onSelect={(id) => {
                if (id !== selectedId) setCampaignId(undefined)
                setSelectedId(id)
              }}
              onContinue={() => go(3)}
            />
          )}
          {brief && selectedId && (
            <div hidden={step !== 3}>
              <ProposalScreen
                key={JSON.stringify([editorVersion, selectedId, brief])}
                savedProposal={account.campaigns.find((c) => c.id === campaignId)?.proposal}
                onAI={() => setCreditUse((n) => n + 1)}
                role={profile.role}
                brief={brief}
                momentId={selectedId}
                storeProposal={(proposal) => {
                  const data = rosterFor(profile.role)
                  const moment = data.moments.find((m) => m.id === selectedId)
                  if (!moment || evaluate(brief, moment, data.locks, data.talents).status !== 'ELIGIBLE') return
                  const id = campaignId ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
                  const entry: Campaign = {
                    id,
                    stage: account.campaigns.find((c) => c.id === id)?.stage ?? 'Ciornă',
                    brief,
                    text: source ?? text,
                    momentId: selectedId,
                    proposal: {
                      ...proposal,
                      teaser: { ...proposal.teaser, status: moment.teaser ? 'spec' : 'none', mp4Url: undefined },
                    },
                  }
                  update(
                    { campaigns: [entry, ...account.campaigns.filter((c) => c.id !== id)] },
                    'Propunere salvată · ' + brief.brandName,
                  )
                  setCampaignId(id)
                  navigate('campaigns')
                }}
                active={step === 3 && page === 'work'}
              />
            </div>
          )}
        </div>
      </main>
    </>
  )
}

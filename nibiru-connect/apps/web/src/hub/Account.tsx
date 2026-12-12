import { useState } from 'react'
import { Pencil, Users, Wallet, Unplug, ShieldCheck, Download, LogOut, UserRound, Trash2 } from 'lucide-react'
import { Badge, Modal, Totals } from './Common'
import { type Account, type Identity, download, norm } from './model'
import type { Profile } from '../Portal'
import { formatEur } from '../engine/pricing'

const labels: Record<keyof Identity, string> = {
  name: 'Nume afișat',
  industry: 'Domeniu',
  audience: 'Public țintă',
  tags: 'Stil și cuvinte-cheie',
  social: 'Conturi sociale',
  colors: 'Culori de identitate',
}
const sections = ['Identitate', 'Echipă și acces', 'Integrări', 'Buget și documente', 'Securitate și activitate']
const icons = [UserRound, Users, Unplug, Wallet, ShieldCheck]
export function Settings({
  account: a,
  profile,
  update,
  exit,
}: {
  account: Account
  profile: Profile
  update: (p: Partial<Account>, msg: string) => void
  exit: () => void
}) {
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState(a.identity)
  const [member, setMember] = useState('')
  const [access, setAccess] = useState('Cititor')
  const [budget, setBudget] = useState(String(a.limit))
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(0)
  const fields = Object.keys(labels) as (keyof Identity)[]
  function exportDocument(kind: string) {
    const rows = a.campaigns
      .filter((c) => c.stage === 'Activă')
      .map((c) =>
        [
          c.proposal.brand.name,
          c.proposal.moment.talent,
          c.proposal.moment.eventName,
          c.proposal.moment.date,
          formatEur(c.proposal.price.totalEur),
          ...(kind === 'Contract'
            ? [c.proposal.price.rightsLabel, c.proposal.sections.map((s) => s.body).join('\n')]
            : []),
        ].join(' · '),
      )
    download(
      kind + '.txt',
      [
        '[DATE DEMO FICTIVE] Nibiru Sync',
        kind + ' demonstrativ · fără valoare fiscală sau contractuală',
        a.identity.name,
        ...rows,
      ].join('\n\n'),
    )
  }
  return (
    <section className="hub account">
      <aside className="card side">
        <p className="kicker">CONT ȘI PROFIL</p>
        {sections.map((s, i) => {
          const Icon = icons[i]
          return (
            <button
              key={s}
              aria-pressed={selected === i}
              onClick={() => {
                setSelected(i)
                document.getElementById('part' + i)?.scrollIntoView({ block: 'start' })
              }}
            >
              <Icon size={16} />
              {s}
            </button>
          )
        })}
        <button onClick={exit}>
          <LogOut size={16} />
          Ieși din sesiune
        </button>
      </aside>
      <div className="flow">
        <div className="card banner flow">
          <div className="line">
            <Badge name={a.identity.name} />
            <div>
              <h1>{a.identity.name}</h1>
              <small>
                {profile.role} · {profile.auth ? 'Cont Auth0' : 'Sesiune demo locală'} · Sezon 2027
              </small>
            </div>
          </div>
          <Totals account={a} />
        </div>
        <div className="twins">
          <div className="card flow" id="part0">
            <h2>
              <UserRound />
              Identitate și stil
            </h2>
            {fields.slice(1).map((k) => (
              <div key={k}>
                <small>{labels[k]}</small>
                {k === 'tags' ? (
                  <div className="line wrap">
                    {a.identity[k].split(',').map((v, i) => (
                      <span className="chip" key={i}>
                        {v.trim()}
                      </span>
                    ))}
                  </div>
                ) : (
                  a.identity[k]
                )}
              </div>
            ))}
            <button
              className="btn btn--secondary"
              onClick={() => {
                setDraft(a.identity)
                setEdit(true)
              }}
            >
              <Pencil size={16} />
              Editează profilul
            </button>
          </div>
          <div className="card flow" id="part1">
            <h2>
              <Users />
              Echipă și acces
            </h2>
            <div className="between">
              <b>{profile.name}</b>
              <span>Administrator</span>
            </div>
            {a.members.map((m, i) => (
              <div className="line member" key={m.name}>
                <span className="grow">{m.name}</span>
                <select
                  aria-label={'Rol ' + m.name}
                  className="input"
                  value={m.access}
                  onChange={(e) =>
                    update(
                      { members: a.members.map((x, j) => (i === j ? { ...x, access: e.target.value } : x)) },
                      'Rol actualizat pentru ' + m.name,
                    )
                  }
                >
                  <option>Cititor</option>
                  <option>Editor</option>
                </select>
                <button
                  className="square"
                  aria-label={'Elimină ' + m.name}
                  onClick={() =>
                    update({ members: a.members.filter((_, j) => i !== j) }, 'Membru eliminat · ' + m.name)
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <form
              className="flow"
              onSubmit={(e) => {
                e.preventDefault()
                const name = member.trim()
                if (!name || [profile.name, ...a.members.map((m) => m.name)].some((n) => norm(n) === norm(name)))
                  return setError('Alege un nume de membru nou.')
                update({ members: [...a.members, { name, access }] }, 'Membru demo adăugat · ' + name)
                setMember('')
                setError('')
              }}
            >
              <div className="line">
                <input
                  className="input grow"
                  aria-label="Nume membru"
                  maxLength={50}
                  required
                  placeholder="Nume membru"
                  value={member}
                  onChange={(e) => setMember(e.target.value)}
                />
                <select
                  className="input"
                  aria-label="Rol nou"
                  value={access}
                  onChange={(e) => setAccess(e.target.value)}
                >
                  <option>Cititor</option>
                  <option>Editor</option>
                </select>
              </div>
              {error && <small role="alert">{error}</small>}
              <button className="btn btn--plain">Adaugă membru</button>
            </form>
            <small>Roluri simulate local. Nu se trimit invitații și nu se acordă acces real.</small>
          </div>
          <div className="card flow" id="part2">
            <h2>
              <Unplug />
              Integrări
            </h2>
            <small>Surse simulate pentru previzualizare. Nu se conectează conturi externe.</small>
            {['Video scurt', 'Rețele sociale', 'Acces RFID', 'Magazin afiliat'].map((s) => {
              const on = a.links.includes(s)
              return (
                <div className="between" key={s}>
                  <span>{s}</span>
                  <button
                    className="btn btn--plain"
                    aria-label={s}
                    aria-pressed={on}
                    onClick={() =>
                      update(
                        { links: on ? a.links.filter((v) => v !== s) : [...a.links, s] },
                        s + (on ? ' dezactivat' : ' activat'),
                      )
                    }
                  >
                    {on ? 'Activat' : 'Dezactivat'}
                  </button>
                </div>
              )
            })}
            <small>{a.links.length} surse active în simulare</small>
            <button
              className="btn btn--plain"
              disabled={!a.links.length}
              onClick={() =>
                download(
                  'integrari-demo.json',
                  JSON.stringify(
                    {
                      demo: true,
                      profile: a.identity.name,
                      sources: a.links,
                      campaigns: a.campaigns
                        .filter((c) => c.stage === 'Activă')
                        .map((c) => ({
                          name: c.brief.brandName,
                          event: c.proposal.moment.eventName,
                          format: c.proposal.moment.format,
                        })),
                    },
                    null,
                    2,
                  ),
                  'application/json',
                )
              }
            >
              <Download size={16} />
              Exportă configurația JSON
            </button>
          </div>
          <div className="card flow" id="part3">
            <h2>
              <Wallet />
              Buget și documente
            </h2>
            <p>Plan demonstrativ · Sezon 2027</p>
            <form
              className="flow"
              onSubmit={(e) => {
                e.preventDefault()
                update({ limit: Number(budget) }, 'Bugetul sezonului a fost actualizat')
              }}
            >
              <label>
                Buget sezon (€)
                <input
                  className="input"
                  required
                  type="number"
                  min="1"
                  max="999999999"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
              <button className="btn btn--plain" disabled={Number(budget) === a.limit}>
                Actualizează bugetul
              </button>
            </form>
            <small>Mostre pentru campaniile active. Nu se emit facturi și nu se fac plăți.</small>
            <div className="line wrap">
              {['Factură', 'Contract'].map((kind) => (
                <button
                  key={kind}
                  className="btn btn--plain grow"
                  disabled={!a.campaigns.some((c) => c.stage === 'Activă')}
                  onClick={() => exportDocument(kind)}
                >
                  <Download size={15} />
                  {kind} demo
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="card flow" id="part4">
          <div className="between wrap">
            <h2>
              <ShieldCheck />
              Securitate și activitate
            </h2>
            <button className="btn btn--plain" onClick={exit}>
              Închide sesiunea
            </button>
          </div>
          <small>
            {profile.auth ? 'Autentificarea este gestionată de Auth0.' : 'Acces demonstrativ fără parolă.'} Istoricul de
            mai jos cuprinde ultimele 20 de acțiuni locale. Exportă modificările nesalvate înainte de a ieși.
          </small>
          {a.history.map((s, i) => (
            <div className="log" key={i}>
              {s}
            </div>
          ))}
        </div>
      </div>
      {edit && (
        <Modal title="Editează profilul" close={() => setEdit(false)}>
          <form
            className="flow"
            onSubmit={(e) => {
              e.preventDefault()
              update({ identity: draft }, 'Identitate actualizată')
              setEdit(false)
            }}
          >
            {fields.map((k) => (
              <label key={k}>
                {labels[k]}
                <input
                  className="input"
                  required
                  pattern=".*\S.*"
                  maxLength={k === 'name' ? 48 : 120}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                />
              </label>
            ))}
            <small>Numele afișat se aplică profilului. Datele campaniilor și contractele rămân independente.</small>
            <button className="btn btn--primary">Salvează profilul</button>
          </form>
        </Modal>
      )}
    </section>
  )
}

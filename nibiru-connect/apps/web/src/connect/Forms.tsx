import { portable } from '../runtime'
import { useState } from 'react'
import { Modal } from '../hub/Common'
import { download } from '../hub/model'
import { assess, revisedSections, latest, type Thread, type Meeting } from './model'
import { RIGHTS_LABEL, RIGHTS_ORDER, formatEur } from '../engine/pricing'
import { proposalToMarkdown } from '../engine/proposal'
import { api, type Hub } from './useConnect'
import { purposes, tones, template } from './helpers'

type Props = { t: Thread; h: Hub; close: () => void }
export function Assistant({
  t,
  h,
  close,
  follow,
  insert,
}: Props & { follow: boolean; insert: (s: string) => void }) {
  const [purpose, pick] = useState(follow ? 4 : 0),
    [tone, set] = useState(0),
    [loading, wait] = useState(false)
  async function draft() {
    wait(true)
    if (!portable) {
      const request = { purpose: purposes[purpose], tone: tones[tone] }
      try {
        const data = await api<{ text: string }>(
          h.auth ? '/' + t.id + '/draft' : '/preview',
          h.auth
            ? request
            : {
                ...request,
                context: JSON.stringify({ partner: t.partner, brief: t.c.brief, proposal: t.c.proposal }).slice(
                  0,
                  6000,
                ),
              },
        )
        insert(data.text)
        close()
        return
      } catch {
        /* deterministic fallback */
      }
    }
    insert(template(t, purpose, tone))
    close()
  }
  return (
    <Modal title="Asistent AI" close={close}>
      <div className="cf">
        <label>
          Tip mesaj
          <select value={purpose} onChange={(e) => pick(+e.target.value)}>
            {purposes.map((p, i) => (
              <option value={i} key={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ton
          <select value={tone} onChange={(e) => set(+e.target.value)}>
            {tones.map((p, i) => (
              <option value={i} key={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <small>
          {!portable
            ? 'Dacă AI nu este disponibil, folosim un șablon.'
            : 'Demo · Șablon local.'}{' '}
          Verifică textul înainte de trimitere.
        </small>
        <button className="btn btn--primary" disabled={loading} onClick={draft}>
          {loading ? 'Se redactează…' : 'Inserează în ciornă'}
        </button>
      </div>
    </Modal>
  )
}
export function Offer({ t, h, close, counter }: Props & { counter: boolean }) {
  const [rights, set] = useState(t.c.brief.rights),
    [exclusive, toggle] = useState(t.c.brief.wantsExclusivity),
    [text, edit] = useState('')
  const { status, p } = assess(t.role, { ...t.c.brief, rights, wantsExclusivity: exclusive }, t.c.momentId)
  const [version] = useState(latest(t)?.version ?? 0)
  const changed = rights !== t.c.brief.rights || exclusive !== t.c.brief.wantsExclusivity
  const sections = !t.c.proposal.sections.length
    ? p.sections
    : changed
      ? revisedSections(t.c.proposal, p)
      : t.c.proposal.sections
  return (
    <Modal title={(counter ? 'Contraofertă' : 'Propunere') + ' · v' + (version + 1)} close={close}>
      <div className="cf">
        <b>{p.moment.title}</b>
        <label>
          Drepturi
          <select value={rights} onChange={(e) => set(e.target.value as typeof rights)}>
            {RIGHTS_ORDER.map((r) => (
              <option key={r} value={r}>
                {RIGHTS_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={exclusive} onChange={(e) => toggle(e.target.checked)} /> Exclusivitate ·{' '}
          {p.brand.category}
        </label>
        <p>
          {formatEur(p.price.totalEur)} · {status}
        </p>
        <details>
          <summary>Conținutul ofertei</summary>
          {sections.map((s, i) => (
            <p key={i}>
              {s.title} · {s.body}
            </p>
          ))}
        </details>
        <textarea
          placeholder="Explică modificările"
          maxLength={4000}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        {h.error && <p role="alert">{h.error}</p>}
        <button
          className="btn btn--primary"
          disabled={status !== 'ELIGIBLE' || h.busy || (!!version && !changed && !text.trim())}
          onClick={async () => {
            if (
              await h.send({
                kind: counter ? 'counter' : 'offer',
                rights,
                exclusive,
                text,
                target: version,
                sections: sections,
              })
            )
              close()
          }}
        >
          Trimite versiunea {version + 1}
        </button>
      </div>
    </Modal>
  )
}
export function Schedule({ h, t, close, previous }: Props & { previous?: Meeting }) {
  const [error, set] = useState('')
  return (
    <Modal title="Schedule Meeting" close={close}>
      <form
        className="cf"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget),
            get = (k: string) => String(data.get(k) ?? '').trim()
          const d = new Date(get('start'))
          if (!get('title') || !(+d > Date.now()) || (get('url') && !/^https?:\/\/[^\s]+$/i.test(get('url'))))
            return set('Verifică titlul, data viitoare și linkul HTTP(S).')
          if (
            await h.send({
              kind: 'meeting',
              meeting: {
                title: get('title'),
                start: d.toISOString(),
                minutes: +get('minutes'),
                url: get('url'),
                notes: get('notes'),
              },
            })
          )
            close()
        }}
      >
        <label>
          Titlu
          <input
            required
            name="title"
            maxLength={160}
            defaultValue={previous?.title ?? t.c.proposal.moment.title}
          />
        </label>
        <label>
          Data și ora locală
          <input name="start" type="datetime-local" required />
        </label>
        <label>
          Durată în minute
          <input name="minutes" type="number" min={5} max={480} required defaultValue={previous?.minutes ?? 30} />
        </label>
        <label>
          Link opțional
          <input name="url" type="url" defaultValue={previous?.url} />
        </label>
        <label>
          Note
          <textarea name="notes" maxLength={2000} defaultValue={previous?.notes} />
        </label>
        <small>{error || h.error}</small>
        <button disabled={h.busy} className="btn btn--primary">
          Propune întâlnirea
        </button>
      </form>
    </Modal>
  )
}
export function EmailForm({
  h,
  t,
  draft,
  edit,
  assist,
}: {
  h: Hub
  t: Thread
  draft: string
  edit: (v: string) => void
  assist: () => void
}) {
  const [recipient, to] = useState(''),
    [subject, set] = useState(t.c.proposal.moment.title + ' · ' + t.c.brief.brandName),
    [attach, toggle] = useState(true),
    [status, info] = useState(''),
    [busy, wait] = useState(false)
  const ref = t.c.brief.brandName + ' · ' + t.c.proposal.moment.eventName + ' · ' + t.c.momentId
  return (
    <form
      className="cf mailform"
      onSubmit={async (e) => {
        e.preventDefault()
        if (
          !draft.trim() ||
          !confirm(
            'Confirmi trimiterea către ' +
              recipient +
              ' sau deschiderea aplicației de e-mail dacă SMTP nu este configurat?',
          )
        )
          return
        wait(true)
        info('')
        const text = draft.trim() + '\n\nCampanie: ' + ref
        try {
          const result = h.auth
            ? await api<{ status: string }>('/' + t.id + '/email', {
                recipient,
                subject,
                text,
                attach,
                verified: true,
                confirmed: true,
                version: t.log.length,
              })
            : { status: 'mailto' }
          if (result.status === 'mailto') {
            if (attach) download('propunere.md', proposalToMarkdown(t.c.proposal))
            info(
              'Ciornă locală · trimiterea nu este confirmată.' +
                (attach ? ' Atașează manual fișierul descărcat.' : ''),
            )
            location.href =
              'mailto:' +
              recipient +
              '?subject=' +
              encodeURIComponent(subject) +
              '&body=' +
              encodeURIComponent(text)
          } else {
            info('Preluat de SMTP · livrare neconfirmată.')
            await h.refresh()
            edit('')
          }
        } catch {
          info('Trimitere neconfirmată. Verifică furnizorul înainte de a reîncerca.')
        } finally {
          wait(false)
        }
      }}
    >
      <b>E-mail extern</b>
      <small>{ref}</small>
      <label>
        Adresă profesională
        <input
          type="email"
          required
          pattern="[a-zA-Z0-9._+%\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,63}"
          maxLength={254}
          value={recipient}
          onChange={(e) => to(e.target.value)}
        />
      </label>
      <label key={recipient}>
        <input type="checkbox" required /> Am verificat adresa destinatarului.
      </label>
      <label>
        Subiect
        <input required maxLength={160} value={subject} onChange={(e) => set(e.target.value)} />
      </label>
      <label>
        Mesaj
        <textarea required rows={5} maxLength={3400} value={draft} onChange={(e) => edit(e.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={attach} onChange={(e) => toggle(e.target.checked)} /> Atașează propunerea
        comercială
      </label>
      <small>
        Fără SMTP, atașează manual propunerea în aplicația de e-mail.{' '}
        {h.auth ? '' : 'Offline, această acțiune deschide aplicația reală.'}
      </small>
      <div className="line wrap">
        <button type="button" className="btn btn--secondary" onClick={assist}>
          Asistent AI
        </button>
        <button disabled={busy} className="btn btn--primary">
          Confirmă trimiterea
        </button>
      </div>
      <p role="status">{status}</p>
    </form>
  )
}

import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../personalization/useLanguage'
import { claimInvitation, inviteRoute, readInvitation } from './privateInvitation'

export function ReceivedInvitation({ route }: { route: NonNullable<ReturnType<typeof inviteRoute>> }) {
  const [language] = useLanguage()
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const [terms, setTerms] = useState<{ subject: string; message: string }>()
  const [status, setStatus] = useState<'ready' | 'busy' | 'error'>('ready')
  const busy = useRef(false)
  const { id, token } = route

  useEffect(() => {
    if (!id) return
    let disposed = false
    void readInvitation(id).then(result => {
      if (!disposed) setTerms(result.terms)
    }, () => { if (!disposed) setStatus('error') })
    return () => { disposed = true }
  }, [id])

  async function open() {
    if (!token || busy.current) return
    busy.current = true
    setStatus('busy')
    try {
      const result = await claimInvitation(token)
      history.replaceState(null, '', location.pathname + '#invitation/' + result.id)
      setTerms(result.terms)
      setStatus('ready')
    } catch { setStatus('error') }
    finally { busy.current = false }
  }

  return <main className="entry">
    <section className="access stack">
      <h1>{t('Propunere în SYNQ', 'Proposal in SYNQ')}</h1>
      {terms ? <>
        <h2>{terms.subject || t('Termeni propuși', 'Proposed terms')}</h2>
        <p style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>{terms.message}</p>
        <p>{t('Deschiderea nu acceptă oferta.', 'Opening the proposal does not accept the offer.')}</p>
      </> : status === 'error'
        ? <p role="alert">{t('Invitația nu este disponibilă pentru acest cont. Verifică dacă folosești adresa care a primit-o.', 'This invitation is not available for this account. Check that you are using the email that received it.')}</p>
        : token ? <>
          <p>{t('Doar contul cu adresa confirmată a destinatarului poate vedea propunerea.', 'Only the recipient’s verified account can see the proposal.')}</p>
          <button type="button" className="btn btn--primary" disabled={status === 'busy'} onClick={() => void open()}>{t('Deschide propunerea', 'Open proposal')}</button>
        </> : <p role="status">{t('Se încarcă…', 'Loading…')}</p>}
      <button type="button" className="btn" onClick={() => location.replace('/#discover')}>{t('Înapoi la SYNQ', 'Back to SYNQ')}</button>
    </section>
  </main>
}

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, UserRoundPlus } from 'lucide-react'
import { pick as t, request, type Language } from './model'
import './listing.css'

export function ListingInvitation({ lang, home, customize }: {
  lang: Language; home: boolean; customize: () => void
}) {
  const claimed = useRef(false)
  const [show, setShow] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!home || claimed.current) return
    // One claim even when StrictMode replays effects. The server arbitrates across devices.
    claimed.current = true
    void request<{ show: boolean }>('account-profile/listing-invitation', {})
      .then(result => setShow(result.show === true))
      .catch(() => { claimed.current = false }) // Don't block the workspace if storage is offline.
  }, [home])

  useEffect(() => {
    if (!home || !show || !dialog.current) return
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [home, show])

  if (!home || !show) return null
  return <dialog ref={dialog} className="synq-listing-invite" aria-labelledby="listing-welcome"
    aria-describedby="listing-invite-description" onCancel={() => setShow(false)}>
    <div className="synq-listing-invite-icon"><UserRoundPlus size={23} aria-hidden /></div>
    <h2 id="listing-welcome">{t(lang, ['Listează-te în SYNQ', 'Get listed on SYNQ'])}</h2>
    <p id="listing-invite-description">{t(lang, [
      'Pregătește o prezentare ca să te poată descoperi partenerii. Doar membrii SYNQ o vor vedea și numai după ce alegi să o publici.',
      'Help partners discover you with a short introduction. Only SYNQ members can see it, and only after you choose to publish.',
    ])}</p>
    <div className="synq-listing-invite-actions">
      <button className="btn btn--secondary" type="button" onClick={() => { setShow(false); customize() }}>
        {t(lang, ['Personalizează listarea', 'Customize listing'])}<ArrowRight size={17} aria-hidden />
      </button>
      <button className="btn btn--plain" type="button" onClick={() => setShow(false)}>{t(lang, ['Mai târziu', 'Maybe later'])}</button>
    </div>
  </dialog>
}

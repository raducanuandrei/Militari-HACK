import { useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import type { PracticeIdentity } from './practicePartners'
import type { Partner } from './matchData'
import { pick, request, type Language } from './model'
import { practiceHasHistory } from './practiceDeal'

export function PracticeAction({ demo, lang, start }: {
  demo: PracticeIdentity; lang: Language; start: (demo: PracticeIdentity) => void
}) {
  return <button type="button" className="sd-action sd-primary" onClick={() => start(demo)}>
    <MessageCircle size={16} aria-hidden />{practiceHasHistory(demo)
      ? pick(lang, ['Continuă negocierea · Demo', 'Continue negotiation · Demo'])
      : pick(lang, ['Negociază · Demo', 'Negotiate · Demo'])}
  </button>
}

export function DemoConnect({ partner, lang, onConversation, onPractice }: {
  onPractice?: (demo: PracticeIdentity) => void
  partner: Partner; lang: Language; onConversation: (threadId: string) => void
}) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle')
  const attempt = useRef<{key: string; text: string} | null>(null)
  const sending = useRef(false)
  const demo = partner.demo
  if (!demo) return null
  if (demo.local) return onPractice ? <div className="sd-stack">
    <p className="sd-note">{pick(lang, ['Profil fictiv. Discuți în Connect cu răspunsuri simulate, fără e-mail sau plăți.',
      'Fictional profile. Try Connect with simulated replies, no email or payments.'])}</p>
    <PracticeAction demo={demo} lang={lang} start={onPractice} />
  </div> : null
  const { viewer, member } = demo
  const message = pick(lang, ['[DEMO] Bună! Aș vrea să discutăm oferta.', '[DEMO] Hi! I’d like to discuss the offer.'])
  async function connect() {
    if (sending.current) return
    sending.current = true
    setStatus('pending')
    try {
      attempt.current ??= { key: crypto.randomUUID(), text: message }
      const result = await request<{ threadId: string }>('connect/messages', {
        viewer, partnerId: member.partnerId, revision: member.revision,
        requestId: attempt.current.key, message: attempt.current.text,
      })
      if (!/^[\w-]{20,64}$/.test(result.threadId)) throw new Error('Invalid thread')
      onConversation(result.threadId)
    } catch { setStatus('error') }
    finally { sending.current = false }
  }
  return <div className="sd-stack">
    <p className="sd-note">{pick(lang, [
      'Profil fictiv. Deschizi o discuție de test și primești o contraofertă automată când propui un preț. Fără e-mail sau plăți.',
      'Fictional profile. Start a test chat and get an automatic counteroffer when you propose a price. No email or payments.',
    ])}</p>
    <button className="sd-action sd-primary" type="button" disabled={status === 'pending'} onClick={connect}>
      <MessageCircle size={16} aria-hidden />{pick(lang, ['Deschide în Connect · Demo', 'Open in Connect · Demo'])}
    </button>
    {status === 'error' && <p role="alert">{pick(lang, ['Conversația nu a fost confirmată. Caută din nou.', 'Conversation not confirmed. Try your search again.'])}</p>}
  </div>
}

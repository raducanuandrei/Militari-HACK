import { Globe, MessageCircle } from 'lucide-react'
import { pick, type Language } from './model'
import './partnerRoute.css'

type Route = 'member' | 'sandbox' | 'external'

export function routeHint(route: Route, lang: Language) {
  if (route === 'sandbox') return pick(lang, ['Profil fictiv. Discuție de test în Connect.', 'Fictional listing. Test conversation in Connect.'])
  if (route === 'member') return pick(lang, ['Listare activă. Poți negocia în Connect.', 'Active listing. Negotiate in Connect.'])
  return pick(lang, ['Sursă externă. Nicio listare Connect asociată acestui rezultat.', 'External source. No Connect listing linked to this result.'])
}

export function PartnerRoute({ route, lang, photo = false }: { route: Route; lang: Language; photo?: boolean }) {
  const on = route === 'member' || route === 'sandbox'
  const Icon = on ? MessageCircle : Globe
  return <span className={'sd-route-labels' + (photo ? ' sd-route-photo' : '')} title={routeHint(route, lang)}>
    <span className="sd-route" data-route={on ? 'on' : 'off'}>
      <Icon aria-hidden size={12} />{on ? 'On SYNQ' : 'Off SYNQ'}
    </span>
    {route === 'sandbox' && <span className={photo ? 'sd-slide-demo' : 'sd-route-sample'}>Demo</span>}
  </span>
}

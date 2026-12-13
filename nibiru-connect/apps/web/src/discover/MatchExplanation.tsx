import { ChevronDown } from 'lucide-react'
import type { Explanation } from './explainMatch'
import { pick, type Language } from './model'
import './matchExplanation.css'

type Props = {
  lang: Language
  name: string
  explanation: Explanation
  mode: 'result' | 'report' | 'comparison' | 'demo'
}

export function MatchExplanation({ lang, name, explanation, mode }: Props) {
  const facts = <dl>
    {explanation.reasons.map(({ label, detail }, index) => <div key={label + index}>
      <dt>{label}</dt>
      <dd>{detail}</dd>
    </div>)}
  </dl>
  return <div className={'synq-why synq-why--' + mode} lang={lang}>
    {mode !== 'result' && <h3>{pick(lang, ['De ce se potrivește cu brief-ul tău?', 'Why does this match your brief?'])}</h3>}
    <p>{explanation.summary}</p>
    {mode === 'report' ? facts : <details>
      <summary>
        <span className="synq-why-more">{pick(lang, ['Vezi mai mult', 'Show more'])}</span>
        <span className="synq-why-less">{pick(lang, ['Vezi mai puțin', 'Show less'])}</span>
        <span className="sr-only">: {name}</span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      {facts}
    </details>}
  </div>
}

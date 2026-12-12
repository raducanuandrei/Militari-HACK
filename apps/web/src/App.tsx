import { Check, Handshake } from 'lucide-react'
import { useMemo, useState } from 'react'
import { demoDataset } from './data/demo/dataset'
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
  const [step, setStep] = useState<Step>(1)
  const [extraction, setExtraction] = useState<BriefExtraction | null>(null)
  const [brief, setBrief] = useState<Brief | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const reached = useMemo<Step>(() => (selectedId ? 3 : brief ? 2 : 1), [brief, selectedId])

  const go = (s: Step) => {
    setStep(s)
    window.scrollTo({ top: 0 })
  }

  return (
    <>
      <div className="hero-glow" aria-hidden />
      <header className="topbar">
        <div className="topbar__inner">
          <span className="logo">
            <Handshake aria-hidden size={22} strokeWidth={2.25} />
            Deal Room
          </span>
          <nav aria-label="Pași">
            <ol className="steps">
              {STEPS.map(({ n, label }) => (
                <li key={n}>
                  <button
                    type="button"
                    aria-current={step === n ? 'step' : undefined}
                    disabled={n > reached}
                    onClick={() => go(n)}
                  >
                    <span className="steps__num" aria-hidden>
                      {n < step ? <Check size={14} strokeWidth={3} /> : n}
                    </span>
                    {label}
                    <span className="sr-only">{`, pasul ${n} din 3`}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <span className="demo-pill">{demoDataset.label}</span>
        </div>
      </header>

      <main>
        {step === 1 && (
          <BriefScreen
            extraction={extraction}
            onExtracted={(x) => {
              setExtraction(x)
              setBrief(x.brief)
            }}
            brief={brief}
            onBriefChange={setBrief}
            onContinue={() => go(2)}
          />
        )}
        {step === 2 && brief && (
          <CompareScreen
            brief={brief}
            onBriefChange={setBrief}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onContinue={() => go(3)}
          />
        )}
        {step === 3 && brief && selectedId && (
          <ProposalScreen brief={brief} momentId={selectedId} onBack={() => go(2)} />
        )}
      </main>
    </>
  )
}

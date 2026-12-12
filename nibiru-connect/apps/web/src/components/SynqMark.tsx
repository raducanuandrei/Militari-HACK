import './synqMark.css'

export function SynqMark({ decorative = false }: { decorative?: boolean }) {
  return <img
    className="synq-brand-lockup"
    src={import.meta.env.BASE_URL + 'synq-logo.svg'}
    width={114}
    height={38}
    alt={decorative ? '' : 'SYNQ'}
  />
}

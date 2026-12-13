import { Component, type ReactNode } from 'react'

// A stale lazy chunk or a render error must not strand someone on an empty
// page. Reload only on request, never retry a transaction or expose an error.
export class RecoveryBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (!this.state.failed) return this.props.children
    const english = document.documentElement.lang === 'en'
    return (
      <main className="synq-recovery" role="alert">
        <strong>SYNQ</strong>
        <h1>{english ? 'This page couldn’t load.' : 'Pagina nu s-a putut încărca.'}</h1>
        <p>{english
          ? 'Reload the page and check the last change before repeating it.'
          : 'Reîncarcă pagina și verifică ultima modificare înainte să o repeți.'}</p>
        <button type="button" onClick={() => location.reload()}>
          {english ? 'Reload page' : 'Reîncarcă pagina'}
        </button>
      </main>
    )
  }
}

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ArtistResearchReport } from './artistResearch'
import { ContextualResearch, DiscoverActionSlot, LiveArtistIdea, ResearchComparison } from './ContextualResearch'

const research: ArtistResearchReport = {
  coverage: 'catalog',
  facts: [{ text: 'Documented show', evidence: { url: 'https://example.com/show', title: 'Source', detail: 'Details' } }],
  interpretation: 'A fit for the proposed slot.',
  tradeOff: 'The current touring lineup is not published.',
  checks: ['Confirm the stage setup.'],
}

describe('contextual artist report', () => {
  it('distinguishes evidence, interpretation, limits and booking checks', () => {
    const html = renderToStaticMarkup(<ContextualResearch research={research} lang="en" />)
    expect(html).toContain('Why they could fit')
    expect(html).toContain('Where they might not fit')
    expect(html).toContain('What the sources show')
    expect(html).toContain('href="https://example.com/show"')
    expect(html).toContain('Confirm the stage setup.')
  })
  it('keeps facts visible in compact RO comparison cards', () => {
    const html = renderToStaticMarkup(<ContextualResearch research={research} lang="ro" compact />)
    expect(html).toContain('De ce s-ar potrivi')
    expect(html).toContain('Ce arată sursele')
    expect(html).toContain('href="https://example.com/show"')
    expect(html).not.toContain('Confirm the stage setup.')
  })
  it('labels identity-only results as unconfirmed', () => {
    const html = renderToStaticMarkup(<ContextualResearch research={{ ...research, coverage: 'identity-only' }} lang="en" />)
    expect(html).toContain('Not enough evidence about fit')
    expect(html).not.toContain('Documented precedents')
  })
  it('keeps distinct online suggestions outside evidence and labels them as unconfirmed', () => {
    const identity: ArtistResearchReport = { ...research, facts: [], coverage: 'identity-only' }
    const render = (idea: string) => renderToStaticMarkup(<>
      <ContextualResearch research={identity} lang="en" />
      <LiveArtistIdea lang="en" idea={idea} check="Confirm the production terms." />
    </>)
    const first = render('Try an acoustic set.')
    const second = render('Try an original stage concept.')
    expect(first).toContain('AI-generated suggestion, not evidence')
    expect(first).toContain('Try an acoustic set.')
    expect(second).toContain('Try an original stage concept.')
    expect(first).not.toContain('Try an original stage concept.')
    expect(first.indexOf('Try an acoustic set.')).toBeGreaterThan(first.indexOf('Idea to explore'))
  })
  it('shows comparative reasoning and leaves no interactive contact placeholder', () => {
    const html = renderToStaticMarkup(<><ResearchComparison lang="en" comparison={{ summary: 'Different formats.', criteria: ['Different stage needs.'], decisionCheck: 'Request the rider.' }} /><DiscoverActionSlot /></>)
    expect(html).toContain('What makes the difference')
    expect(html).toContain('Different stage needs.')
    expect(html).toContain('Request the rider.')
    expect(html).toContain('data-discover-action-slot="" aria-hidden="true"')
    expect(html).not.toMatch(/<button|<a[\s>]|tabindex/i)
  })
})

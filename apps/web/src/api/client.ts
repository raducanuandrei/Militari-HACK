import { demoBriefExtraction, demoBriefText } from '../data/demo/brief'
import type { BriefExtraction } from '../engine/types'

const API = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

/** AI-ul extrage brief-ul. Dacă backend-ul nu răspunde, folosim cache-ul DOAR pentru brief-ul demo. */
export async function extractBrief(text: string): Promise<BriefExtraction | { error: string }> {
  try {
    const res = await fetch(`${API}/brief/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(String(res.status))
    return (await res.json()) as BriefExtraction
  } catch {
    if (text.trim() === demoBriefText.trim()) {
      await new Promise((r) => setTimeout(r, 450))
      return demoBriefExtraction
    }
    return { error: 'AI-ul nu e disponibil acum. Completează câmpurile de mai jos manual.' }
  }
}

export interface TeaserRequest {
  trackId: string
  segmentStartMs: number
  segmentEndMs: number
  brandName: string
  hookText: string
  adLabel: 'Publicitate'
  aspect: '9:16'
}

export async function requestTeaser(req: TeaserRequest): Promise<{ status: 'ready'; mp4Url: string } | { status: 'spec'; reason: string }> {
  try {
    const res = await fetch(`${API}/teaser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(120_000),
    })
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as { mp4Url?: string }
    if (!data.mp4Url) throw new Error('fără mp4Url')
    return { status: 'ready', mp4Url: data.mp4Url }
  } catch {
    return { status: 'spec', reason: 'Modulul video nu e conectat încă. Am pregătit specificația teaserului.' }
  }
}

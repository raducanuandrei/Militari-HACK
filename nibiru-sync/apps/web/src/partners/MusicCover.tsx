import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useLocale } from '../i18n/locale'
import { projectAsset } from './previewMode'
import './musicCover.css'

import { checkedCover, initialCover, videoId } from './clipMetadata'
import type { Clip, Cover } from './clipMetadata'

// Separate decorative asset, never a photo of the artist or a video thumbnail.
export function FestivalArt() {
  const { t } = useLocale()
  return <span className="nb-festival-art">
    <img alt="" src={projectAsset('festival.webp')} decoding="async" />
    <span>{t('Imagine ilustrativă', 'Illustrative image')}</span>
  </span>
}

// The URL is sourced exclusively from musicPreview, not the discovery payload.
// Wait until the link enters the viewport. Never load a player, share the brief,
// fetch for hidden tabs or store media/metadata outside this component.
export function MusicCover({ clip }: { clip: Clip }) {
  const { t } = useLocale()
  const link = useRef<HTMLAnchorElement>(null)
  const [cover, setCover] = useState<Cover>()
  const [loaded, setLoaded] = useState<string>()
  const { url } = clip
  useEffect(() => {
    if (!link.current || !videoId(url) || typeof IntersectionObserver === 'undefined') return
    const controller = new AbortController()
    let timeout: ReturnType<typeof setTimeout>
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      timeout = setTimeout(() => controller.abort(), 9000)
      let verified = false
      fetch(projectAsset('clip-previews.json'), {
        cache: 'no-store', redirect: 'error', signal: controller.signal,
      }).then(response => response.ok ? response.json() : null)
        .then(value => {
          if (!verified && !controller.signal.aborted) setCover(initialCover(url, value, Date.now()))
        }).catch(() => { /* An offline build may not have a preview manifest. */ })
      fetch('https://www.youtube.com/oembed?' + new URLSearchParams({ url, format: 'json' }), {
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        redirect: 'error', signal: controller.signal,
      }).then(response => {
        if (response.ok) return response.json()
        // Explicit unavailability wins over previously approved metadata.
        if ([400, 401, 403, 404, 410].includes(response.status)) return null
        throw new Error('YouTube temporarily unavailable')
      }).then(value => {
        verified = true
        if (!controller.signal.aborted) setCover(checkedCover(url, value))
      }).catch(() => { /* The direct link remains available when oEmbed is blocked. */ })
    })
    observer.observe(link.current)
    return () => { observer.disconnect(); controller.abort(); clearTimeout(timeout) }
  }, [url])
  if (!videoId(url)) return null
  const shown = cover?.url === url ? cover : undefined
  const ready = shown && loaded === shown.thumbnail
  const label = clip.interview
    ? t('Interviu pe YouTube', 'YouTube interview')
    : t('Videoclip pe YouTube', 'YouTube video')
  const title = shown?.title ?? clip.title
  return <div className="nb-clip-frame">
    {!ready && <FestivalArt />}
    <a ref={link} className="nb-clip" href={url} target="_blank" rel="noopener noreferrer"
      aria-label={label + ': ' + title + t(' (se deschide într-o filă nouă)', ' (opens in a new tab)')}>
      {shown && <img className="nb-clip-cover" hidden={!ready} onLoad={() => setLoaded(shown.thumbnail)} width="480" height="360" decoding="async" referrerPolicy="no-referrer"
        alt="" src={shown.thumbnail} onError={() => setCover(undefined)} />}
      <span className="nb-clip-label">
        <img width="31" height="22" src={projectAsset('youtube-icon.svg')} alt="" />
        <span>{label} <strong>{title}</strong></span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </span>
    </a>
  </div>
}

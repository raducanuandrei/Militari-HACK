import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../i18n/locale'
import { candidatePhoto, candidateQuery } from './candidatePhoto'
import type { Partner, Portrait } from './discoveryModel'
import { FestivalArt } from './MusicCover'

let pausedUntil = 0

export function ArtistPhoto({ partner }: { partner: Partner }) {
  const { t } = useLocale()
  const slot = useRef<HTMLDivElement>(null)
  const [photo, setPhoto] = useState<Portrait>()
  const [loaded, setLoaded] = useState(false)
  const query = candidateQuery(partner)
  const name = partner.name
  useEffect(() => {
    if (!query || !slot.current || typeof IntersectionObserver === 'undefined') return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.intersectionRatio >= 0.5)) return
      observer.disconnect()
      if (Date.now() < pausedUntil) return
      timer = setTimeout(() => controller.abort(), 6500)
      fetch(query, {
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal,
        headers: { 'Api-User-Agent': 'NibiruSync/1.0 (+https://github.com/raducanuandrei/Militari-HACK)' },
      }).then(async response => {
        if (response.status === 429 || response.status === 503) pausedUntil = Date.now() + 300000
        if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'application/json'
          || Number(response.headers.get('content-length')) > 262144) return
        const data = await response.text()
        if (data.length < 262144 && !controller.signal.aborted) setPhoto(candidatePhoto(JSON.parse(data), name))
      }).catch(() => { /* Keep the local illustration. */ }).finally(() => clearTimeout(timer))
    }, { threshold: 0.5 })
    observer.observe(slot.current)
    return () => { controller.abort(); clearTimeout(timer); observer.disconnect() }
  }, [name, query])
  const media = photo?.commons
  return <div ref={slot} className="nb-artist-visual">
    {!loaded && <FestivalArt />}
    {photo && media && <>
      <img className="nb-photo" decoding="async" referrerPolicy="no-referrer" alt="" src={photo.url}
        hidden={!loaded} onLoad={() => setLoaded(true)} onError={() => { setLoaded(false); setPhoto(undefined) }} />
      {loaded && <div className="nb-source-note">
        <strong>{t('Imagine neverificată', 'Unverified image')}</strong>
        <span>
          <a href={photo.creditUrl} target="_blank" rel="noopener noreferrer" title={media.title}>{media.artist}</a>
          <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer">{media.license}</a>
        </span>
        <small>Wikimedia Commons · {t('decupaj', 'cropped')}</small>
      </div>}
    </>}
  </div>
}

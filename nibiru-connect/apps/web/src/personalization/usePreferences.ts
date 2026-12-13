import { requestSignal } from '../requestSignal'
import { useEffect, useRef, useState } from 'react'
import { request } from '../discover/model'
import { readPending, storePending, type PreferenceData, type Preferences } from './model'

const endpoint = 'account-profile/discovery'

function completeHandoff() {
  storePending(null)
  const url = new URL(location.href)
  if (url.searchParams.get('auth') === 'complete') {
    url.searchParams.delete('auth')
    history.replaceState(history.state, '', url)
  }
}

export function usePreferences(enabled = true) {
  const [pending] = useState(() => enabled && new URLSearchParams(location.search).get('auth') === 'complete' ? readPending() : null)
  const viewer = useRef<string>(undefined)
  const [data, setData] = useState<PreferenceData>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const signal = requestSignal(10000, controller.signal)
    async function load() {
      let result = await request<PreferenceData>(endpoint, undefined, signal)
      if (controller.signal.aborted) return
      if (pending && !result.preferences && (!viewer.current || viewer.current === result.viewer)) {
        viewer.current = result.viewer
        try {
          result = await request<PreferenceData>(endpoint, {
            viewer: result.viewer, revision: null, preferences: pending,
          }, signal)
        } catch (error) {
          if (!(error instanceof Error) || error.message !== '409') throw error
          result = await request<PreferenceData>(endpoint, undefined, signal)
        }
      }
      if (!controller.signal.aborted) {
        completeHandoff()
        setData(result)
      }
    }
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt, pending, enabled])

  async function save(preferences: Preferences | null) {
    if (!enabled || !data) throw new Error('Preferences unavailable')
    try {
      const result = await request<PreferenceData>(endpoint, {
        viewer: data.viewer, revision: data.revision, preferences,
      })
      if (result.viewer !== data.viewer) throw new Error('Account changed')
      setData(result)
    } catch (error) {
      if (error instanceof Error && error.message === '409') {
        const current = await request<PreferenceData>(endpoint)
        if (current.viewer === data.viewer) setData(current)
      }
      throw error
    }
  }

  return { data, failed, save, retry: () => { setFailed(false); setAttempt(value => value + 1) } }
}

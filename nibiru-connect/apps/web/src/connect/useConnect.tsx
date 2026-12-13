import { requestSignal } from '../requestSignal'
import { newId } from '../runtime'
import { assess } from './model'
import { createContext, useCallback, useEffect, useRef, useState } from 'react'
import type { Profile } from '../Portal'
import type { Campaign } from '../hub/model'
import { create, seed, simulate, type Action, type Thread } from './model'
import { Modal } from '../hub/Common'

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api/v1/connect' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: requestSignal(22000),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw Error(
      typeof detail.detail === 'string' ? detail.detail : 'Operație indisponibilă. Verifică datele și conexiunea.',
    )
  }
  return res.json()
}
export const Contacts = createContext<{ threads: Thread[]; open: (c: Campaign) => void }>({
  threads: [],
  open: () => {},
})
export const unread = (t: Thread) =>
  t.log.slice(t.mine ? t.read : t.otherRead).filter((e) => e.owner !== t.mine).length
export function useConnect(profile: Profile, show: () => void, save: (c: Campaign) => void) {
  const { auth, role } = profile,
    key = 'nibiru:connect:1:' + role
  const [threads, set] = useState<Thread[]>(() => {
    if (auth) return []
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? seed(role)
    } catch {
      return seed(role)
    }
  })
  const [id, select] = useState(''),
    [pending, open] = useState<Campaign>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [loading, load] = useState(auth)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    if (!auth) return
    const g = ++generation.current
    try {
      const data = await api<Thread[]>('')
      if (g === generation.current) {
        set(data)
        fail((old) => (old.startsWith('Conversațiile') ? '' : old))
      }
    } catch {
      fail('Conversațiile nu pot fi sincronizate.')
    } finally {
      load(false)
    }
  }, [auth])
  useEffect(() => {
    if (auth) {
      const first = setTimeout(refresh, 0)
      const timer = setInterval(refresh, 10000)
      return () => {
        clearTimeout(first)
        clearInterval(timer)
      }
    }
  }, [auth, refresh])
  const put = (t: Thread) => {
    generation.current++
    const next = [t, ...threads.filter((x) => x.id !== t.id)]
    if (!auth) {
      try { localStorage.setItem(key, JSON.stringify(next)) }
      catch { fail('Stocarea este blocată. Mesajele rămân disponibile până la reîncărcare.') }
    }
    set(next)
  }
  const run = async (fn: () => Promise<void>) => {
    if (busy) return false
    wait(true)
    fail('')
    try {
      await fn()
      return true
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Operație eșuată')
      return false
    } finally {
      wait(false)
    }
  }
  const start = (external = false, festival = false) =>
    run(async () => {
      if (!pending) return
      const c = pending
      if (!received && assess(role, c.brief, c.momentId).status !== 'ELIGIBLE')
        throw Error('Verifică eligibilitatea în Potriviri.')
      const found = threads.find(
        (t) =>
          t.c.id === c.id &&
          (!t.mine ||
            (t.external === external &&
              (role !== 'Brand' ||
                t.partner === (festival ? c.proposal.moment.eventName : c.proposal.moment.talent)))),
      )
      const t =
        found ??
        (auth
          ? await api<Thread>('', {
              role,
              campaign: c.id,
              momentId: c.momentId,
              text: c.text,
              brief: c.brief,
              sections: c.proposal.sections,
              external,
              festival,
            })
          : create(role, c, newId(), external, festival))
      const selected =
        found && found.mine && !found.external && !found.log.some((e) => e.offer) ? { ...found, c } : t
      put(selected)
      save(c)
      select(t.id)
      open(undefined)
      show()
    })
  const active = threads.find((x) => x.id === id)
  const send = (a: Action | { kind: 'read'; target: number }) =>
    run(async () => {
      if (!active) return
      const t = auth
        ? await api<Thread>('/' + id + '/actions', a)
        : a.kind === 'read'
          ? { ...active, read: a.target }
          : simulate(active, a)
      put(t)
    })
  const received = threads.find((t) => !t.mine && t.c.id === pending?.id)
  const chooser = pending && (
    <Modal
      title="Contact Partner"
      close={() => {
        open(undefined)
        fail('')
      }}
    >
      <p>
        {pending.proposal.moment.title} · {pending.proposal.moment.eventName}
      </p>
      {received ? (
        <button className="btn btn--primary" onClick={() => start()}>
          Mesaj intern · {received.ownerName}
        </button>
      ) : (
        <>
          <button disabled={busy} className="btn btn--primary" onClick={() => start()}>
            Mesaj intern · {role === 'Brand' ? pending.proposal.moment.talent : pending.brief.brandName}
          </button>
          {role === 'Brand' && (
            <button disabled={busy} className="btn btn--secondary" onClick={() => start(false, true)}>
              Organizator · {pending.proposal.moment.eventName}
            </button>
          )}
          <button disabled={busy} className="btn btn--secondary" onClick={() => start(true)}>
            E-mail extern
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
  return {
    threads,
    open,
    active,
    select,
    send,
    chooser,
    auth,
    busy,
    loading,
    error,
    fail,
    refresh,
    unread: threads.reduce((s, t) => s + unread(t), 0),
  }
}
export type Hub = ReturnType<typeof useConnect>

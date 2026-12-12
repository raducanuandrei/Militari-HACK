import type { Preferences } from '../personalization/model'

export type Interval = 'month' | 'year'
export type Price = { amount: number; currency: 'EUR'; taxBehavior: 'inclusive' | 'exclusive' | 'unspecified' }
export type Billing = {
  enabled: boolean
  mode: 'off' | 'test' | 'live'
  plan: 'free' | 'pro'
  status: string | null
  interval: Interval | null
  periodEnd: number | null
  cancelAt: number | null
  canManage: boolean
  checkoutInterval: Interval | null
  prices: Partial<Record<Interval, Price>>
  presetLimit: number
}
export type Preset = { id: string; name: string; preferences: Preferences }
export type PresetList = { enabled: boolean; pro: boolean; items: Preset[]; limit: number }

export class BillingError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export async function billingRequest<T>(path = '', body?: object, signal?: AbortSignal): Promise<T> {
  const deadline = AbortSignal.timeout(24000)
  const response = await fetch('/api/v1/partners/billing' + path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new BillingError(response.status, typeof data?.detail === 'string' ? data.detail : 'billing_unavailable')
  return data as T
}

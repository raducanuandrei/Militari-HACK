import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestSignal } from './requestSignal'

describe('requestSignal for older browsers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('uses the owner signal even when the cancellation happened before the request', () => {
    const owner = new AbortController()
    owner.abort()
    expect(requestSignal(1000, owner.signal).aborted).toBe(true)
  })

  it('stops work on unmount when only AbortSignal.any is unavailable', () => {
    vi.useFakeTimers()
    vi.stubGlobal('AbortSignal', { timeout: AbortSignal.timeout })
    const owner = new AbortController()
    const signal = requestSignal(1000, owner.signal)
    owner.abort()
    expect(signal.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('still times out without cancelling the owner when both shortcuts are unavailable', () => {
    vi.useFakeTimers()
    vi.stubGlobal('AbortSignal', {})
    const owner = new AbortController()
    const signal = requestSignal(1000, owner.signal)
    const headless = requestSignal(1000)
    vi.advanceTimersByTime(999)
    expect(signal.aborted).toBe(false)
    vi.advanceTimersByTime(1)
    expect(signal.reason.name).toBe('TimeoutError')
    expect(owner.signal.aborted).toBe(false)
    expect(headless.aborted).toBe(true)
  })
})

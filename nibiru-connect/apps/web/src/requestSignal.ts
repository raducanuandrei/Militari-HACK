// Some webviews have AbortController but lack AbortSignal.any/timeout.
// Never throw during a login effect just because a convenience API is absent.
export function requestSignal(ms: number, owner?: AbortSignal): AbortSignal {
  if (owner?.aborted) return owner
  if (typeof AbortSignal.timeout === 'function' && (!owner || typeof AbortSignal.any === 'function')) {
    const deadline = AbortSignal.timeout(ms)
    return owner ? AbortSignal.any([owner, deadline]) : deadline
  }

  const request = new AbortController()
  const cancel = () => {
    clearTimeout(timer)
    request.abort(owner?.reason)
  }
  const timer = setTimeout(() => {
    owner?.removeEventListener('abort', cancel)
    request.abort(new DOMException('Request timed out', 'TimeoutError'))
  }, ms)
  owner?.addEventListener('abort', cancel, { once: true })
  return request.signal
}

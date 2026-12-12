// Set only on standalone exports. HTTP previews have no session server.
export const portable = typeof document !== 'undefined' &&
  (document.documentElement.dataset.nibiruPortable === 'true' || location.protocol === 'file:')

export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')

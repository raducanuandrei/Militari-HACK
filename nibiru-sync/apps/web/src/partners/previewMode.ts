export const STATIC_PREVIEW = import.meta.env.VITE_NIBIRU_STATIC_PREVIEW === '1'

export function projectAsset(path: string) {
  return import.meta.env.BASE_URL + path.replace(/^[/]+/, '')
}

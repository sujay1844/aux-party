export function videoIdFrom(input: string): string | null {
  const raw = input.trim()
  if (/^[\w-]{11}$/.test(raw)) return raw
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  if (!URL.canParse(candidate)) return null
  const url = new URL(candidate)
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const path = url.pathname.split('/')
  const id =
    host === 'youtu.be' ? path[1]
    : host !== 'youtube.com' && host !== 'youtube-nocookie.com' ? null
    : ['shorts', 'embed', 'live'].includes(path[1]) ? path[2]
    : url.searchParams.get('v')
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

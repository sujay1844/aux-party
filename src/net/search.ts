import type { SearchResult } from './protocol.ts'

const decode = (html: string) => new DOMParser().parseFromString(html, 'text/html').documentElement.textContent ?? ''

export async function search(apiKey: string, query: string): Promise<SearchResult[]> {
  if (!apiKey || !query.trim()) return []
  const params = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', videoCategoryId: '10', maxResults: '8', q: query, key: apiKey })
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`)
  if (!response.ok) return []
  const { items } = (await response.json()) as { items: { id: { videoId: string }; snippet: { title: string; channelTitle: string } }[] }
  return items.map((i) => ({ videoId: i.id.videoId, title: decode(i.snippet.title), channel: decode(i.snippet.channelTitle) }))
}

export async function titleOf(videoId: string): Promise<string | null> {
  const url = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${url}`)
  return response.ok ? ((await response.json()) as { title: string }).title : null
}

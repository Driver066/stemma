/** The web panel of the side bars: what it keeps, read without the page. */

/** A page kept at hand in the web panel. */
export interface WebSite {
  title: string
  url: string
}

/** Reads the kept pages, leaving out anything that is not one. */
export function parseSites(raw: string | null): WebSite[] {
  if (!raw) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const sites: WebSite[] = []
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue
    const { title, url } = item as Record<string, unknown>
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || seen.has(url)) continue
    seen.add(url)
    sites.push({ title: typeof title === 'string' && title.trim() ? title.trim() : hostOf(url), url })
  }
  return sites
}

/** The host of an address, without www., for a short name. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '') || url
  } catch {
    return url
  }
}

/**
 * Pages suggested on the start page, music first. Sites that play only
 * protected (DRM) music, such as Spotify and Apple Music, are left out:
 * Electron has no Widevine, so they would not play.
 */
export const SUGGESTED_SITES: readonly WebSite[] = [
  { title: 'YouTube Music', url: 'https://music.youtube.com/' },
  { title: 'SoundCloud', url: 'https://soundcloud.com/' },
  { title: '网易云音乐', url: 'https://music.163.com/' },
  { title: 'QQ 音乐', url: 'https://y.qq.com/' },
  { title: 'Bilibili', url: 'https://www.bilibili.com/' },
  { title: 'YouTube', url: 'https://www.youtube.com/' }
]

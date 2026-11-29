import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const DEFAULT_TITLE = 'SabPadho — Bilingual Exam Prep for SSC, Railways & Banking'
const DEFAULT_DESCRIPTION =
  'SabPadho is a bilingual exam preparation platform for SSC CGL, CHSL, GD, Railways, and Banking: chapter primers, topic sprints with worked reasoning, timed mock tests, and spaced revision in English & हिंदी.'

function resolveSiteOrigin(): string {
  const configured = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin
  }
  return 'https://sabpadho.in'
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attr, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

export type SeoOptions = {
  title?: string
  description?: string
  canonicalPath?: string
  ogType?: 'website' | 'article'
  noIndex?: boolean
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>
}

export function useSeo({
  title,
  description,
  canonicalPath,
  ogType = 'website',
  noIndex,
  jsonLd,
}: SeoOptions = {}) {
  const { pathname } = useLocation()
  const serializedLd = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    const origin = resolveSiteOrigin()
    const cleanPath = canonicalPath ?? pathname
    const canonicalUrl = `${origin}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`
    const fullTitle = title ? `${title} · SabPadho` : DEFAULT_TITLE
    const metaDesc = description?.trim() || DEFAULT_DESCRIPTION
    const shouldNoIndex = noIndex ?? pathname.startsWith('/app')

    document.title = fullTitle

    upsertMeta('name', 'description', metaDesc)
    upsertMeta(
      'name',
      'robots',
      shouldNoIndex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    )

    upsertCanonical(canonicalUrl)

    upsertMeta('property', 'og:title', fullTitle)
    upsertMeta('property', 'og:description', metaDesc)
    upsertMeta('property', 'og:url', canonicalUrl)
    upsertMeta('property', 'og:type', ogType)
    upsertMeta('property', 'og:image', `${origin}/brand/sabpadho-og.jpg`)

    upsertMeta('name', 'twitter:title', fullTitle)
    upsertMeta('name', 'twitter:description', metaDesc)
    upsertMeta('name', 'twitter:image', `${origin}/brand/sabpadho-og.jpg`)
  }, [canonicalPath, description, noIndex, ogType, pathname, title])

  useEffect(() => {
    if (typeof document === 'undefined') return
    const existing = document.head.querySelector('script[data-sabpadho-route-ld="true"]')
    if (existing) existing.remove()
    if (!serializedLd) return

    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-sabpadho-route-ld', 'true')
    script.textContent = serializedLd
    document.head.appendChild(script)

    return () => {
      script.remove()
    }
  }, [serializedLd])
}

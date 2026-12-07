import { getCollection } from 'astro:content'
import type { CollectionEntry } from 'astro:content'

import { readingTime, stripMarkdown, withBase } from './index'
import { defaultLocale, isLocale, localePath, type Locale } from '@/i18n'

export type Post = CollectionEntry<'blog'>

/** Public URL of a post. Folder-based posts (`mailserver/index.md`) keep the
 *  folder name in the URL (`/blog/mailserver`). */
export function postLocale(postId: string): Locale {
  const firstSegment = postId.split('/')[0]
  return isLocale(firstSegment) ? firstSegment : defaultLocale
}

export function postSlug(postId: string): string {
  const segments = postId.replace(/\/index$/, '').split('/')
  if (isLocale(segments[0])) segments.shift()
  return segments.join('/')
}

export function postUrl(postId: string): string {
  return withBase(localePath(postLocale(postId), `/blog/${postSlug(postId)}`))
}

/** Raw markdown of every post, keyed by its path (used for reading-time & search index). */
const rawPosts = import.meta.glob<string>('/src/content/blog/**/*.{md,mdx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** Raw markdown source of a post (empty string if missing). */
export function getPostRawMarkdown(postId: string): string {
  return (
    rawPosts[`/src/content/blog/${postId}.md`] ??
    rawPosts[`/src/content/blog/${postId}.mdx`] ??
    ''
  )
}

/** Estimate reading time from the post's raw markdown (CJK-aware).
 *  Note: Astro ≥5.18 no longer provides `remarkPluginFrontmatter.minutesRead`,
 *  so we compute it ourselves. */
export function getPostReadingTime(post: Post): number {
  return post.data.readingMinutes ?? readingTime(stripMarkdown(getPostRawMarkdown(post.id)))
}

/** Published posts. Shared English pages also show Korean-only posts. */
export async function getBlogCollection(locale?: Locale): Promise<Post[]> {
  const posts = await getCollection('blog', ({ data }) => !data.draft)
  if (!locale) return posts

  const localized = posts.filter((post) => postLocale(post.id) === locale)
  if (locale !== defaultLocale) return localized

  const translatedSlugs = new Set(localized.map((post) => postSlug(post.id)))
  const untranslated = posts.filter(
    (post) => postLocale(post.id) !== locale && !translatedSlugs.has(postSlug(post.id)),
  )
  return [...localized, ...untranslated]
}

/** Newest first. */
export function sortMDByDate(posts: Post[]): Post[] {
  return [...posts].sort(
    (a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime(),
  )
}

/** `[tag, count]` pairs, most-used first. */
export function getUniqueTagsWithCount(posts: Post[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const post of posts) {
    for (const tag of post.data.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])
}

/** Group posts by year (descending). */
export function groupByYear(posts: Post[]): Map<number, Post[]> {
  const groups = new Map<number, Post[]>()
  for (const post of sortMDByDate(posts)) {
    const year = post.data.publishDate.getFullYear()
    groups.set(year, [...(groups.get(year) ?? []), post])
  }
  return groups
}

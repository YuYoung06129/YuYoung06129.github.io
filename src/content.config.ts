import { glob } from 'astro/loaders'
import { defineCollection } from 'astro:content'
import { z } from 'astro/zod'

function dedupeTags(tags: string[]) {
  const seen = new Set<string>()
  return tags
    .map((t) => t.trim().toLowerCase())
    .filter((t) => (t && !seen.has(t) ? (seen.add(t), true) : false))
}

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      /** Post title */
      title: z.string().max(80),
      /** Short summary shown in lists and meta description */
      description: z.string().max(200),
      publishDate: z.coerce.date(),
      readingMinutes: z.number().int().positive().optional(),
      updatedDate: z.coerce.date().optional(),
      tags: z.array(z.string()).default([]).transform(dedupeTags),
      /** Post language tag, e.g. '中文' / 'English'. Kept in data for
       *  display in the meta row, RSS or filtering. Optional — posts
       *  without it just have no language label. */
      language: z.string().optional(),
      /** Optional cover image — a local asset referenced relative to this file,
       *  e.g. `src: ../../assets/cover.png`. Optimized by the Astro image
       *  service (sharp) with responsive sizes. */
      heroImage: z
        .object({
          src: image(),
          alt: z.string().optional(),
        })
        .optional(),
      /** Optional square image for the /blog list. Put the file in public/
       *  and use a local path such as `/images/blog/cover.jpg`. */
      thumbnail: z.string().startsWith('/').optional(),
      /** Hidden from lists but still accessible by URL */
      draft: z.boolean().default(false),
      /** Per-post comment toggle */
      comment: z.boolean().default(true),
    }),
})

const about = defineCollection({
  loader: glob({ base: './src/content/about', pattern: '*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    description: z.string().max(200),
  }),
})

export const collections = { blog, about }

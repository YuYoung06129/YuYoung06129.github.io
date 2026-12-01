// Build-time Shiki transformers for the blog's minimal code blocks.
import { h } from 'hastscript'
import type { ShikiTransformer } from 'shiki'

function parseMetaString(str = '') {
  return Object.fromEntries(
    str.split(' ').reduce(
      (acc: [string, string | true][], cur) => {
        const matched = cur.match(/(.+)?=("(.+)"|'(.+)')$/)
        if (matched === null) return acc
        const key = matched[1]
        const value = matched[3] || matched[4] || true
        acc.push([key, value])
        return acc
      },
      [] as [string, string | true][]
    )
  )
}

// Nest an inner <pre> in the outer layer: `div.astro-code > pre > code`
export const updateStyle = (): ShikiTransformer => {
  return {
    name: 'shiki-transformer-update-style',
    pre(node) {
      const container = h('pre', node.children)
      node.children = [container]
      node.tagName = 'div'
    }
  }
}

// Add a title to the code block (` ```ts title="test.ts" `)
export const addTitle = (): ShikiTransformer => {
  return {
    name: 'shiki-transformer-add-title',
    pre(node) {
      const rawMeta = this.options.meta?.__raw
      if (!rawMeta) return
      const meta = parseMetaString(rawMeta)
      if (!meta.title) return

      const div = h(
        'div',
        { class: 'title' },
        meta.title.toString()
      )
      node.children.unshift(div)
    }
  }
}

// A text button avoids relying on an external icon sprite.
export const addCopyButton = (timeout?: number): ShikiTransformer => {
  const toggleMs = timeout || 2000
  return {
    name: 'shiki-transformer-copy-button',
    pre(node) {
      const button = h(
        'button',
        {
          class: 'copy',
          type: 'button',
          'aria-label': 'Copy code',
          'data-code': this.source,
          onclick: `
          navigator.clipboard.writeText(this.dataset.code).then(() => {
            this.textContent = 'Copied';
            this.setAttribute('aria-label', 'Code copied');
            setTimeout(() => {
              this.textContent = 'Copy';
              this.setAttribute('aria-label', 'Copy code');
            }, ${toggleMs});
          }).catch(() => {
            this.textContent = 'Copy failed';
            setTimeout(() => { this.textContent = 'Copy'; }, ${toggleMs});
          });
        `
        },
        'Copy'
      )
      node.children.push(button)
    }
  }
}

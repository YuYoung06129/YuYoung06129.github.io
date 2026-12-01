import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { THEME_COLORS } from '../src/utils/theme.ts'

const source = readFileSync(new URL('../src/scripts/theme.js', import.meta.url), 'utf8')

function page({ stored = {}, defaultTheme = 'light', blockedStorage = false } = {}) {
  const classes = new Set()
  const root = {
    dataset: { defaultTheme },
    style: {},
    classList: {
      toggle(name, enabled) {
        enabled ? classes.add(name) : classes.delete(name)
      },
      add(name) {
        classes.add(name)
      },
      remove(name) {
        classes.delete(name)
      }
    },
    getAttribute(name) {
      const [, , mode] = name.split('-')
      return THEME_COLORS[mode]
    }
  }
  const handlers = {}
  const meta = {
    setAttribute(name, value) {
      this[name] = value
    }
  }
  class Element {
    constructor(id) {
      this.id = id
    }
    closest(selector) {
      return selector === `#${this.id}` ? this : null
    }
  }
  vm.runInNewContext(source, {
    document: {
      documentElement: root,
      querySelector: () => meta,
      addEventListener(name, callback) {
        handlers[name] = callback
      }
    },
    localStorage: {
      getItem(key) {
        if (blockedStorage) throw Error('Unavailable')
        return stored[key] ?? null
      },
      setItem(key, value) {
        if (blockedStorage) throw Error('Unavailable')
        stored[key] = value
      }
    },
    Element,
    setTimeout: () => 1,
    clearTimeout: () => {}
  })
  return {
    root,
    meta,
    classes,
    click(id) {
      handlers.click({ target: new Element(id) })
    }
  }
}

function expectPaint(p, dark) {
  assert.equal(p.root.style.backgroundColor, THEME_COLORS[dark ? 'dark' : 'light'])
  assert.equal(p.meta.content, p.root.style.backgroundColor)
  assert.equal(p.classes.has('dark'), dark)
  assert.equal(p.classes.has('fresh'), false)
}

test('first paint respects light/dark mode and ignores old palette preferences', () => {
  for (const theme of ['light', 'dark']) {
    const p = page({ stored: { 'ink-palette': 'fresh', 'ink-theme': theme } })
    expectPaint(p, theme === 'dark')
  }
})

test('theme switch updates light/dark mode and browser chrome together', () => {
  const p = page()
  expectPaint(p, false)
  p.click('theme-toggle') // light -> dark
  expectPaint(p, true)
  p.click('palette-toggle')
  expectPaint(p, true)
  p.click('theme-toggle') // dark -> light
  expectPaint(p, false)
})

test('controls remain usable without localStorage and honor configured starting mode', () => {
  const p = page({ defaultTheme: 'dark', blockedStorage: true })
  expectPaint(p, true)
  p.click('theme-toggle')
  assert.equal(p.root.dataset.theme, 'light')
  expectPaint(p, false)
})

test('saved theme survives reload and invalid stored values use defaults', () => {
  const stored = {}
  const p = page({ stored })
  p.click('theme-toggle')
  expectPaint(page({ stored }), true)
  expectPaint(page({ stored: { 'ink-theme': 'invalid' } }), false)
})

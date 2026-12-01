// Inlined in <head>: apply the saved light/dark mode before first paint.
;(() => {
  const root = document.documentElement
  const read = (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  const save = (key, value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Switching still works when storage is unavailable.
    }
  }
  const modes = ['light', 'dark']
  const storedTheme = read('ink-theme')
  let theme = modes.includes(storedTheme) ? storedTheme : root.dataset.defaultTheme
  if (!modes.includes(theme)) theme = 'light'

  const apply = () => {
    const dark = theme === 'dark'
    root.classList.toggle('dark', dark)
    root.dataset.theme = theme
    const background = root.getAttribute(`data-bg-${dark ? 'dark' : 'light'}`)
    if (background) {
      root.style.backgroundColor = background
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
    }
  }
  let transitionTimer
  const transition = () => {
    root.classList.add('theme-switching')
    clearTimeout(transitionTimer)
    transitionTimer = setTimeout(() => root.classList.remove('theme-switching'), 300)
    apply()
  }
  apply()

  // Delegation binds before the header exists, keeping the first click responsive.
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    if (event.target.closest('#theme-toggle')) {
      theme = theme === 'light' ? 'dark' : 'light'
      save('ink-theme', theme)
      transition()
    }
  })
})()

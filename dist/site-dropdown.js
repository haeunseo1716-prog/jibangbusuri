(() => {
  const header = document.querySelector('.site-header')
  const nav = header.querySelector('nav')
  const primaryLinks = Array.from(nav.querySelectorAll('a'))
  const aboutLink = primaryLinks[0]
  const groups = {
    'about.html': [['브랜드 소개', 'about.html#brand-introduction'], ['브랜드 철학', 'about.html#challenge']],
    'locations.html': [['전체 지점 보기', 'locations.html']],
    'training.html': [['퍼스널 트레이닝', 'training.html'], ['트레이너', 'trainers.html']],
    'membership.html': [['이용권', 'membership.html'], ['이용 안내', 'membership.html']]
  }

  const panel = document.createElement('div')
  const list = document.createElement('ul')
  panel.id = 'site-dropdown'
  panel.className = 'site-dropdown'
  panel.inert = true
  panel.append(list)
  header.append(panel)

  let active
  let returnFocus = false

  function align() {
    const text = document.createRange()
    text.selectNodeContents(aboutLink)
    const left = text.getBoundingClientRect().left - header.getBoundingClientRect().left
    panel.style.setProperty('--dropdown-start', `${Math.max(16, left)}px`)
  }

  function fit() {
    if (active) panel.style.height = `${list.getBoundingClientRect().height}px`
  }

  function show(link) {
    if (active === link) return
    const items = groups[link.getAttribute('href')]
    if (!items) {
      close()
      return
    }

    active?.setAttribute('aria-expanded', 'false')
    active = link
    link.setAttribute('aria-expanded', 'true')
    header.dataset.dropdownOpen = ''
    panel.inert = false
    list.replaceChildren(...items.map(([label, url]) => {
      const item = document.createElement('li')
      const child = document.createElement('a')
      child.href = url
      child.textContent = label
      item.append(child)
      return item
    }))
    fit()
  }

  function close() {
    if (!active) return
    active.setAttribute('aria-expanded', 'false')
    active = undefined
    delete header.dataset.dropdownOpen
    panel.inert = true
    panel.style.height = '0px'
  }

  const observer = new ResizeObserver(() => {
    align()
    fit()
  })
  observer.observe(header)
  observer.observe(nav)
  observer.observe(list)
  document.fonts.ready.then(align)
  document.fonts.load('500 14px "Pretendard Dropdown"', '브랜드 소개 전체 지점 보기 퍼스널 트레이닝 트레이너 이용권 이용 안내 철학').catch(() => {})
  align()

  for (const link of primaryLinks) {
    if (groups[link.getAttribute('href')]) {
      link.setAttribute('aria-controls', panel.id)
      link.setAttribute('aria-expanded', 'false')
    }

    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && !panel.contains(document.activeElement)) show(link)
    })

    link.addEventListener('click', event => {
      if (!link.hasAttribute('aria-expanded') || !['touch', 'pen'].includes(event.pointerType)) return
      event.preventDefault()
      if (active === link) close()
      else show(link)
    })

    link.addEventListener('focus', () => {
      if (!returnFocus && link.matches(':focus-visible')) show(link)
    })

    link.addEventListener('keydown', event => {
      if (!link.hasAttribute('aria-expanded')) return
      if (event.key === 'ArrowDown' || event.key === ' ') {
        event.preventDefault()
        show(link)
        list.querySelector('a')?.focus()
      } else if (event.key === 'Tab' && !event.shiftKey && active === link) {
        event.preventDefault()
        list.querySelector('a')?.focus()
      }
    })
  }

  panel.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !active) return
    const links = list.querySelectorAll('a')
    if (event.shiftKey && event.target === links[0]) {
      event.preventDefault()
      active.focus()
    } else if (!event.shiftKey && event.target === links[links.length - 1]) {
      event.preventDefault()
      primaryLinks[primaryLinks.indexOf(active) + 1].focus()
    }
  })

  header.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !panel.contains(document.activeElement)) close()
  })
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) close()
  })
  header.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !active) return
    event.preventDefault()
    const trigger = active
    close()
    returnFocus = true
    trigger.focus()
    returnFocus = false
  })
  document.addEventListener('pointerdown', event => {
    if (!header.contains(event.target)) close()
  })
})()

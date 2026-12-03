const revealHero = document.querySelector('.main-reveal > .hero')
const revealStory = document.querySelector('#brand-story')
const revealScroll = document.querySelector('.reveal-scroll')
const revealMotion = matchMedia('(prefers-reduced-motion: reduce)')
const revealDuration = 320
let revealFrame
let scrollFrame

const revealHeader = document.querySelector('.site-header')
function fitSceneBelowHeader() {
  revealHero.parentElement.style.setProperty('--hero-header-height', `${revealHeader.offsetHeight}px`)
}

fitSceneBelowHeader()
new ResizeObserver(fitSceneBelowHeader).observe(revealHeader)

function easeInOut(progress) {
  return progress * progress * (3 - 2 * progress)
}

function renderReveal() {
  revealFrame = undefined
  const travel = revealStory.offsetTop
  if (!travel) return
  const top = revealStory.getBoundingClientRect().top
  const progress = Math.max(0, Math.min(1, 1 - top / travel))
  const eased = easeInOut(progress)
  revealHero.style.setProperty('--hero-content-scale', String(1 - eased * .07))
  revealHero.style.setProperty('--hero-content-opacity', String(1 - eased * .65))
  // Avoid tab stops behind the covered screen or above the viewport.
  revealHero.inert = !revealMotion.matches && progress >= .998 && !revealHero.contains(document.activeElement)
  revealScroll.inert = top <= 0 && document.activeElement !== revealScroll
}

function queueReveal() {
  if (revealFrame === undefined) revealFrame = requestAnimationFrame(renderReveal)
}

function cancelRevealScroll() {
  cancelAnimationFrame(scrollFrame)
  scrollFrame = undefined
}

addEventListener('scroll', queueReveal, { passive: true })
addEventListener('resize', queueReveal)
addEventListener('pageshow', queueReveal)
addEventListener('pagehide', cancelRevealScroll)
addEventListener('wheel', cancelRevealScroll, { passive: true })
addEventListener('touchstart', cancelRevealScroll, { passive: true })
addEventListener('keydown', event => {
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape', 'Tab'].includes(event.key)) {
    cancelRevealScroll()
  }
})
revealHero.addEventListener('focusout', queueReveal)
revealScroll.addEventListener('focusout', queueReveal)
revealMotion.addEventListener('change', () => {
  if (revealMotion.matches && scrollFrame !== undefined) {
    cancelRevealScroll()
    revealStory.scrollIntoView({ behavior: 'instant', block: 'start' })
    revealStory.focus({ preventScroll: true })
  }
  queueReveal()
})

revealScroll.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  cancelRevealScroll()

  if (revealMotion.matches) {
    revealStory.scrollIntoView({ behavior: 'instant', block: 'start' })
    revealStory.focus({ preventScroll: true })
    return
  }

  const from = scrollY
  const start = performance.now()
  function scrollStep(time) {
    const progress = Math.max(0, Math.min(1, (time - start) / revealDuration))
    const target = scrollY + revealStory.getBoundingClientRect().top
    scrollTo({ top: from + (target - from) * easeInOut(progress), behavior: 'instant' })
    if (progress < 1) {
      scrollFrame = requestAnimationFrame(scrollStep)
    } else {
      scrollFrame = undefined
      revealStory.focus({ preventScroll: true })
      queueReveal()
    }
  }

  scrollFrame = requestAnimationFrame(scrollStep)
})

queueReveal()

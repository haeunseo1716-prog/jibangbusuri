(() => {
  const qualities = ['maxresdefault', 'sddefault', 'hqdefault']
  for (const link of document.querySelectorAll('.story-videos a')) {
    const image = link.querySelector('img')
    const id = new URL(link.href).pathname.slice(1)
    let quality = 0

    function loadThumbnail() {
      image.src = `https://i.ytimg.com/vi/${id}/${qualities[quality]}.jpg`
    }

    function tryNextThumbnail() {
      quality++
      if (quality < qualities.length) loadThumbnail()
      else image.hidden = true
    }

    image.addEventListener('error', tryNextThumbnail)
    // YouTube may return a small placeholder for an unavailable resolution.
    image.addEventListener('load', () => {
      if (image.naturalWidth < 320) tryNextThumbnail()
    })
    loadThumbnail()
  }
})()

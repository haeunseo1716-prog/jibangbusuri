async function loadAboutFabric() {
  const image = document.querySelector('.about-fabric')
  // Reassemble the original PNG from two static assets.
  const parts = await Promise.all([1, 2].map(async index => {
    const response = await fetch(`assets/about/fabric-${index}.bin`)
    if (!response.ok) throw new Error(`Fabric asset request failed (${response.status})`)
    return response.arrayBuffer()
  }))
  const url = URL.createObjectURL(new Blob(parts, { type: 'image/png' }))
  for (const event of ['load', 'error']) {
    image.addEventListener(event, () => URL.revokeObjectURL(url), { once: true })
  }
  image.src = url
}

loadAboutFabric().catch(error => console.error(error))

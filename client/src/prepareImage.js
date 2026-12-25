// Gets a picked picture ready for the server, which takes JPG/PNG/WEBP up to 5 MB.
// Big phone photos are shrunk, and other formats the browser can open (e.g. HEIC in Safari) become JPG.
const SERVER_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const SMALL_ENOUGH = 2 * 1024 * 1024
const MAX_PIXELS = 5_000_000 // by area, not by side: long receipts must stay wide enough to read

export async function prepareImage(file) {
  const img = await loadImage(file)
  if (SERVER_TYPES.includes(file.type) && file.size <= SMALL_ENOUGH) return file

  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (img.naturalWidth * img.naturalHeight)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * scale)
  canvas.height = Math.round(img.naturalHeight * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // transparent areas would turn black in a JPG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error('Could not prepare this picture. Please try another one.')
  return new File([blob], 'receipt.jpg', { type: 'image/jpeg' })
}

async function loadImage(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error('This file could not be opened as a picture. Please choose a JPG, PNG or WEBP image.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

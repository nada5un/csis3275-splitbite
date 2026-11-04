// Normalize the local paper tone without assuming the whole photo is evenly lit.
// Keep this as an alternate read: processing can improve layout but hurt digits.
export function normalizeReceiptPixels(pixels, width, height) {
  const stride = width + 1
  const integral = new Float64Array(stride * (height + 1))
  const gray = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    let sum = 0
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        p = i * 4
      gray[i] = Math.round(
        pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114,
      )
      sum += gray[i]
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + sum
    }
  }
  const output = new Uint8ClampedArray(pixels.length)
  const radius = Math.max(16, Math.round(Math.min(width, height) / 60))
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius),
        x1 = Math.min(width, x + radius + 1)
      const y0 = Math.max(0, y - radius),
        y1 = Math.min(height, y + radius + 1)
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0]
      const mean = sum / ((x1 - x0) * (y1 - y0))
      const i = y * width + x,
        p = i * 4
      const value = Math.min(
        255,
        Math.round((gray[i] * 245) / Math.max(1, mean)),
      )
      output[p] = output[p + 1] = output[p + 2] = value
      output[p + 3] = 255
    }
  return output
}

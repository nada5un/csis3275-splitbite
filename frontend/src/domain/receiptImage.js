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

// Points run clockwise from top left, in normalized photo coordinates.
export function validReceiptCorners(points) {
  if (
    points.length !== 4 ||
    points.some(
      (p) =>
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        p.x < 0 ||
        p.x > 1 ||
        p.y < 0 ||
        p.y > 1,
    )
  )
    return false
  let area = 0
  for (let i = 0; i < 4; i++) {
    const a = points[i],
      b = points[(i + 1) % 4],
      c = points[(i + 2) % 4]
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0.001)
      return false
    area += a.x * b.y - b.x * a.y
  }
  return area / 2 >= 0.02
}

// Map the unit output rectangle back onto the selected quadrilateral. Sampling
// the original pixels avoids holes and preserves small decimal points.
export function straightenReceipt(pixels, width, height, points) {
  if (!validReceiptCorners(points))
    throw new Error(
      'Select four corners clockwise around the receipt or screen.',
    )
  const p = points.map((point) => ({
    x: point.x * (width - 1),
    y: point.y * (height - 1),
  }))
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  const outWidth = Math.max(
    2,
    Math.round(Math.max(distance(p[0], p[1]), distance(p[3], p[2]))),
  )
  const outHeight = Math.max(
    2,
    Math.round(Math.max(distance(p[0], p[3]), distance(p[1], p[2]))),
  )
  const matrix = []
  for (let i = 0; i < 4; i++) {
    const u = i === 1 || i === 2 ? 1 : 0,
      v = i >= 2 ? 1 : 0
    const { x, y } = p[i]
    matrix.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x])
    matrix.push([0, 0, 0, u, v, 1, -u * y, -v * y, y])
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let row = col + 1; row < 8; row++)
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row
    ;[matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]]
    const divisor = matrix[col][col]
    if (Math.abs(divisor) < 1e-10)
      throw new Error(
        'These corners cannot be straightened. Select them again.',
      )
    for (let j = col; j <= 8; j++) matrix[col][j] /= divisor
    for (let row = 0; row < 8; row++)
      if (row !== col) {
        const factor = matrix[row][col]
        for (let j = col; j <= 8; j++) matrix[row][j] -= factor * matrix[col][j]
      }
  }
  const [a, b, c, d, e, f, g, h] = matrix.map((row) => row[8])
  const output = new Uint8ClampedArray(outWidth * outHeight * 4)
  for (let y = 0; y < outHeight; y++)
    for (let x = 0; x < outWidth; x++) {
      const u = x / (outWidth - 1),
        v = y / (outHeight - 1),
        denominator = g * u + h * v + 1
      const sx = Math.max(
        0,
        Math.min(width - 1, (a * u + b * v + c) / denominator),
      )
      const sy = Math.max(
        0,
        Math.min(height - 1, (d * u + e * v + f) / denominator),
      )
      const x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        x1 = Math.min(width - 1, x0 + 1),
        y1 = Math.min(height - 1, y0 + 1)
      const dx = sx - x0,
        dy = sy - y0,
        dest = (y * outWidth + x) * 4
      for (let channel = 0; channel < 3; channel++)
        output[dest + channel] =
          pixels[(y0 * width + x0) * 4 + channel] * (1 - dx) * (1 - dy) +
          pixels[(y0 * width + x1) * 4 + channel] * dx * (1 - dy) +
          pixels[(y1 * width + x0) * 4 + channel] * (1 - dx) * dy +
          pixels[(y1 * width + x1) * 4 + channel] * dx * dy
      output[dest + 3] = 255
    }
  return { pixels: output, width: outWidth, height: outHeight }
}

export function invertReceiptScreen(pixels) {
  const output = new Uint8ClampedArray(pixels.length)
  for (let i = 0; i < pixels.length; i += 4) {
    const value =
      255 -
      Math.round(
        pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114,
      )
    output[i] = output[i + 1] = output[i + 2] = value
    output[i + 3] = 255
  }
  return output
}

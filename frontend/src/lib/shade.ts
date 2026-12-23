type RGB = [number, number, number]

const luma = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b

// Moves pixels a step lighter or darker, keeping their alpha. With a palette they
// land on its colors, always at least one lighter or darker while there is one.
export function shader(step: number, darken: boolean, palette: string[]): (data: Uint8ClampedArray) => void {
  const colors = palette.map((h): RGB => {
    const n = parseInt(h.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  })
  const lumas = colors.map((c) => luma(...c))

  // The offset gives black something to grow from; darkening undoes lightening.
  const shift = (v: number) => {
    const to = darken ? (v - step * 16) / (1 + step) : v * (1 + step) + step * 16
    return Math.min(Math.max(Math.round(to), 0), 255)
  }

  const nearest = (r: number, g: number, b: number, allowed: (k: number) => boolean) => {
    let best = -1
    let least = Infinity
    for (let k = 0; k < colors.length; k++) {
      if (!allowed(k)) continue
      const c = colors[k]
      const d = 0.3 * (r - c[0]) ** 2 + 0.59 * (g - c[1]) ** 2 + 0.11 * (b - c[2]) ** 2
      if (d < least) {
        least = d
        best = k
      }
    }
    return best
  }

  const shaded = (r: number, g: number, b: number): RGB => {
    const to: RGB = [shift(r), shift(g), shift(b)]
    if (!colors.length) return to
    const from = nearest(r, g, b, () => true)
    const next = nearest(...to, (k) => (darken ? lumas[k] < lumas[from] - 1 : lumas[k] > lumas[from] + 1))
    return colors[next < 0 ? from : next]
  }

  const known = new Map<number, RGB>()
  return (data) => {
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue
      const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
      let c = known.get(key)
      if (!c) known.set(key, (c = shaded(data[i], data[i + 1], data[i + 2])))
      data[i] = c[0]
      data[i + 1] = c[1]
      data[i + 2] = c[2]
    }
  }
}

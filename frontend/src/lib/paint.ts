import { hash } from './grunge.svelte'
import type { Tip } from './state.svelte'
import type { Box } from './transform'

// A dab as rows of texels around the texel under the cursor: [dy, dx, width].
type Rows = [number, number, number][]
const footprints = new Map<string, Rows>()

export function footprint(size: number, tip: Tip): Rows {
  const key = `${size}${tip}`
  let rows = footprints.get(key)
  if (rows) return rows

  rows = []
  const c = (size - 1) / 2
  const o = Math.floor(c)
  for (let j = 0; j < size; j++) {
    let start = -1
    let end = -1
    for (let i = 0; i < size; i++) {
      if (tip === 'round' && (i - c) ** 2 + (j - c) ** 2 >= (size / 2) ** 2) continue
      if (start < 0) start = i
      end = i
    }
    if (start >= 0) rows.push([j - o, start - o, end - start + 1])
  }
  footprints.set(key, rows)
  return rows
}

// A soft dab as texels with weights: full inside the hard core, fading to the edge.
type Weights = [number, number, number][]
const softs = new Map<string, Weights>()

export function weights(size: number, tip: Tip, hardness: number): Weights {
  const key = `${size}${tip}${hardness}`
  let out = softs.get(key)
  if (out) return out

  out = []
  const c = (size - 1) / 2
  const o = Math.floor(c)
  const r = size / 2
  const core = r * hardness
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const d = tip === 'round' ? Math.hypot(i - c, j - c) : Math.max(Math.abs(i - c), Math.abs(j - c))
      const t = d <= core ? 1 : Math.min(Math.max((r - d) / Math.max(r - core, 1e-6), 0), 1)
      const w = t * t * (3 - 2 * t)
      if (w > 0) out.push([i - o, j - o, w])
    }
  }
  softs.set(key, out)
  return out
}

const blank = (w: number, h: number) => {
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  return out
}

// A canvas kept on the CPU, where small changes are drawn and read back fast.
function onCpu(source: HTMLCanvasElement) {
  const out = blank(source.width, source.height)
  out.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0)
  return out
}

function union(a: Box | null, b: Box | null): Box | null {
  if (!a || !b) return a ?? b
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

function clamp(b: Box, w: number, h: number): Box | null {
  const x = Math.max(0, b.x)
  const y = Math.max(0, b.y)
  const right = Math.min(w, b.x + b.w)
  const bottom = Math.min(h, b.y + b.h)
  return right > x && bottom > y ? { x, y, w: right - x, h: bottom - y } : null
}

// Whole pixels a box covers after a transform by quarter turns.
function moved(b: Box, m: DOMMatrix): Box {
  const p = m.transformPoint({ x: b.x, y: b.y })
  const q = m.transformPoint({ x: b.x + b.w, y: b.y + b.h })
  const x = Math.floor(Math.min(p.x, q.x) + 1e-6)
  const y = Math.floor(Math.min(p.y, q.y) + 1e-6)
  return { x, y, w: Math.ceil(Math.max(p.x, q.x) - 1e-6) - x, h: Math.ceil(Math.max(p.y, q.y) - 1e-6) - y }
}

// The same box of one canvas over another's.
function copyBox(ctx: CanvasRenderingContext2D, from: HTMLCanvasElement, b: Box) {
  ctx.drawImage(from, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h)
}

// One stroke onto a copy of a layer's piece. Dabs go into a texel mask first, so
// overlapping dabs don't build up past the opacity; the mask then lands in the
// piece's pixels through the layer's transform, texel exact at scale 1.
export class Stroke {
  canvas: HTMLCanvasElement
  private mask: HTMLCanvasElement
  private paint: CanvasRenderingContext2D
  // The mask cut to where paint may land (selection, island), when limited.
  private kept: HTMLCanvasElement | null = null
  private tipSize: number
  private tip: Tip
  private hardness: number
  private pressure: { size: boolean; opacity: boolean }
  // Under 1 only this share of the texels takes paint, each hard: the same ones
  // all stroke long, others in the next.
  private density: number
  private seed = Math.floor(Math.random() * 1e6)
  // Texels drawn since the last flush, and since the mask was last empty: only
  // what changed is laid on and uploaded.
  private dirty: Box | null = null
  private drawn: Box | null = null

  private erase: boolean
  private replace: boolean
  private opacity: number
  // A soft brush keeps each texel's strongest dab here, so a stroke never builds up.
  private soft: { strength: Float32Array; rgb: [number, number, number] } | null = null
  private size: number
  private clip: HTMLCanvasElement | null
  // Tile mode: offsets of the texture's copies, [0, 0] alone without it.
  private copies: [number, number][]
  private pattern: { texels: HTMLCanvasElement; colored: HTMLCanvasElement } | null = null
  private shade: { change: (data: Uint8ClampedArray) => void; out: CanvasRenderingContext2D } | null = null

  constructor(
    private source: HTMLCanvasElement,
    // From texels to the piece's pixels.
    private toPiece: DOMMatrix,
    size: number,
    o: {
      color: string
      tipSize: number
      tip: Tip
      hardness?: number
      // What the dabs' pressure changes; without it they are all alike.
      pressure?: { size: boolean; opacity: boolean }
      density?: number
      erase: boolean
      opacity: number
      clip: HTMLCanvasElement | null
      wrap: { x: boolean; y: boolean }
      // Clears where paint may land first, so gradients on masks set them rather than add.
      replace?: boolean
      // Texels whose colors the stroke lays down instead of the color, for cloning.
      pattern?: HTMLCanvasElement
      // Changes the piece's own colors where the stroke lands, instead of laying one down.
      shade?: (data: Uint8ClampedArray) => void
    },
  ) {
    this.copies = []
    for (const dx of o.wrap.x ? [-size, 0, size] : [0]) for (const dy of o.wrap.y ? [-size, 0, size] : [0]) this.copies.push([dx, dy])
    this.erase = o.erase
    this.replace = o.replace ?? false
    this.opacity = o.opacity
    this.clip = o.clip && onCpu(o.clip)
    this.source = onCpu(source)
    this.canvas = onCpu(source)
    this.mask = blank(size, size)
    this.paint = this.mask.getContext('2d', { willReadFrequently: true })!
    this.paint.fillStyle = o.color
    this.tipSize = o.tipSize
    this.tip = o.tip
    this.hardness = o.hardness ?? 1
    this.pressure = o.pressure ?? { size: false, opacity: false }
    this.density = o.density ?? 1
    this.size = size
    if (this.hardness < 1 || this.pressure.opacity || this.density < 1) {
      const n = parseInt(o.color.slice(1), 16)
      const rgb: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      this.soft = { strength: new Float32Array(size * size), rgb }
    }
    if (o.clip) this.kept = onCpu(blank(size, size))
    if (o.shade) this.shade = { change: o.shade, out: onCpu(blank(source.width, source.height)).getContext('2d')! }
    if (o.pattern) this.pattern = { texels: onCpu(o.pattern), colored: onCpu(blank(size, size)) }
  }

  private touched(x: number, y: number, w: number, h: number) {
    const b = clamp({ x, y, w, h }, this.size, this.size)
    this.dirty = union(this.dirty, b)
    this.drawn = union(this.drawn, b)
  }

  // A row of texels, for shapes.
  span(x: number, y: number, w: number) {
    for (const [dx, dy] of this.copies) {
      this.paint.fillRect(x + dx, y + dy, w, 1)
      this.touched(x + dx, y + dy, w, 1)
    }
  }

  // A texel mask drawn in, for fills; it takes the stroke's color.
  stamp(mask: HTMLCanvasElement) {
    const p = this.paint
    p.drawImage(mask, 0, 0)
    p.globalCompositeOperation = 'source-in'
    p.fillRect(0, 0, this.mask.width, this.mask.height)
    p.globalCompositeOperation = 'source-over'
    this.touched(0, 0, this.size, this.size)
  }

  // Colored texels drawn in as they are, for gradients.
  image(texels: HTMLCanvasElement) {
    this.paint.drawImage(texels, 0, 0)
    this.touched(0, 0, this.size, this.size)
  }

  // Starts the mask over, for shapes redrawn while dragging.
  reset() {
    this.paint.clearRect(0, 0, this.mask.width, this.mask.height)
    this.dirty = union(this.dirty, this.drawn)
    this.drawn = null
  }

  // Pressure from 0 to 1.
  dot(x: number, y: number, pressure = 1) {
    const size = this.pressure.size ? Math.max(1, Math.round(this.tipSize * pressure)) : this.tipSize
    if (this.soft) return this.softDot(x, y, size, this.pressure.opacity ? pressure : 1)
    for (const [dy, dx, w] of footprint(size, this.tip)) this.span(x + dx, y + dy, w)
  }

  private softDot(x: number, y: number, tipSize: number, full: number) {
    const s = this.soft!
    const size = this.size
    for (const [dx, dy, weight] of weights(tipSize, this.tip, this.hardness)) {
      const strength = weight * full
      for (const [cx, cy] of this.copies) {
        const tx = x + dx + cx
        const ty = y + dy + cy
        if (tx < 0 || ty < 0 || tx >= size || ty >= size) continue
        const i = ty * size + tx
        const w = this.density === 1 ? strength : hash(tx, ty, this.seed) < strength * this.density ? 1 : 0
        if (w > s.strength[i]) s.strength[i] = w
      }
    }
    const reach = Math.ceil(tipSize / 2) + 1
    for (const [cx, cy] of this.copies) this.touched(x + cx - reach, y + cy - reach, 2 * reach + 1, 2 * reach + 1)
  }

  // Lays what changed onto the source into canvas; call after dots and lines.
  // Returns the changed pixels of the canvas.
  flush(): Box | null {
    const all = { x: 0, y: 0, w: this.size, h: this.size }
    const d = this.replace ? all : this.dirty
    this.dirty = null
    if (!d) return null
    if (this.soft && this.drawn) this.drawSoft(d)

    let mask = this.mask
    if (this.kept && this.clip) {
      this.cut(this.kept, mask, 'destination-in', this.clip, d)
      mask = this.kept
    }
    if (this.pattern) {
      this.cut(this.pattern.colored, mask, 'source-in', this.pattern.texels, d)
      mask = this.pattern.colored
    }

    // Each copy of the texture shows the piece shifted, so the mask lands through each.
    const views = this.copies.map(([dx, dy]) => this.toPiece.translate(-dx, -dy))
    let area: Box | null = null
    for (const m of views) area = union(area, clamp(moved(d, m), this.canvas.width, this.canvas.height))
    if (!area) return null

    const ctx = this.canvas.getContext('2d')!
    ctx.save()
    ctx.beginPath()
    ctx.rect(area.x, area.y, area.w, area.h)
    ctx.clip()
    ctx.clearRect(area.x, area.y, area.w, area.h)
    copyBox(ctx, this.source, area)
    if (this.replace) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.setTransform(this.toPiece)
      if (this.clip) ctx.drawImage(this.clip, 0, 0)
      else ctx.fillRect(0, 0, this.size, this.size)
    }
    ctx.globalAlpha = this.opacity
    if (this.shade) {
      this.drawShade(mask, views, area)
      ctx.globalCompositeOperation = 'source-atop'
      copyBox(ctx, this.shade.out.canvas, area)
      ctx.restore()
      return area
    }
    ctx.globalCompositeOperation = this.erase ? 'destination-out' : 'source-over'
    ctx.imageSmoothingEnabled = false
    for (const m of views) {
      ctx.setTransform(m)
      ctx.drawImage(mask, 0, 0)
    }
    ctx.restore()
    return area
  }

  // The piece's changed colors where the mask covers them.
  private drawShade(mask: HTMLCanvasElement, views: DOMMatrix[], b: Box) {
    const { change, out } = this.shade!
    out.save()
    out.beginPath()
    out.rect(b.x, b.y, b.w, b.h)
    out.clip()
    out.clearRect(b.x, b.y, b.w, b.h)
    out.imageSmoothingEnabled = false
    for (const m of views) {
      out.setTransform(m)
      out.drawImage(mask, 0, 0)
    }
    out.restore()

    const covered = out.getImageData(b.x, b.y, b.w, b.h).data
    const img = this.source.getContext('2d')!.getImageData(b.x, b.y, b.w, b.h)
    change(img.data)
    for (let i = 3; i < covered.length; i += 4) img.data[i] = covered[i]
    out.putImageData(img, b.x, b.y)
  }

  // The soft dabs' strengths as pixels of the mask.
  private drawSoft(d: Box) {
    const { strength, rgb } = this.soft!
    const img = this.paint.createImageData(d.w, d.h)
    for (let y = 0; y < d.h; y++) {
      for (let x = 0; x < d.w; x++) {
        const v = strength[(d.y + y) * this.size + d.x + x]
        if (!v) continue
        const o = (y * d.w + x) * 4
        img.data.set(rgb, o)
        img.data[o + 3] = Math.round(v * 255)
      }
    }
    this.paint.putImageData(img, d.x, d.y)
  }

  // A box of the mask combined with another canvas, into out.
  private cut(out: HTMLCanvasElement, mask: HTMLCanvasElement, mode: GlobalCompositeOperation, by: HTMLCanvasElement, d: Box) {
    const ctx = out.getContext('2d')!
    ctx.save()
    ctx.beginPath()
    ctx.rect(d.x, d.y, d.w, d.h)
    ctx.clip()
    ctx.clearRect(d.x, d.y, d.w, d.h)
    copyBox(ctx, mask, d)
    ctx.globalCompositeOperation = mode
    copyBox(ctx, by, d)
    ctx.restore()
  }

  // Bresenham, so diagonal lines stay one texel thin; pressure runs from p0 to p1.
  line(x0: number, y0: number, x1: number, y1: number, p0 = 1, p1 = 1) {
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    const steps = Math.max(dx, -dy, 1)
    let err = dx + dy
    for (let i = 0; ; i++) {
      this.dot(x0, y0, p0 + ((p1 - p0) * i) / steps)
      if (x0 === x1 && y0 === y1) return
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x0 += sx
      }
      if (e2 <= dx) {
        err += dx
        y0 += sy
      }
    }
  }
}

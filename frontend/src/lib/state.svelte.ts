import type { main } from '../../wailsjs/go/models'
import type { Selection } from './selection'
import type { Aim } from './gradientEdit'
import type { Mask } from './grunge.svelte'

export type Layout = main.Layout

export type Photo = {
  id: string
  name: string
  // Folder of the photo on disk, empty for photos dropped in a browser.
  dir: string
  img: HTMLImageElement
  // Top left on the board, in board pixels; photos keep their pixel size.
  x: number
  y: number
}

export type Layer = {
  id: string
  name: string
  // The deskewed piece at photo resolution; null for adjustment and color layers.
  canvas: HTMLCanvasElement | null
  adjust: Adjust | null
  // A color layer: the whole texture in one color, to mask down to dirt and the like.
  color: string | null
  // Center in texels, texels per piece pixel across and down, quarter turns clockwise.
  x: number
  y: number
  scaleX: number
  scaleY: number
  turns: number
  flipX: boolean
  flipY: boolean
  // UV island the layer is clipped to.
  island: number | null
  // Grunge mask: the layer shows only where it does.
  grunge: Mask | null
  // Painted mask at texture size: the layer shows where it is opaque.
  mask: HTMLCanvasElement | null
  // Effects switched off keep their settings; the mask is pixels, so its switch is here.
  maskOff?: boolean
  // The piece repeats over the texture: gaps in texels, every other row moved
  // across and every other column down by a share of the step.
  repeat?: { x: number; y: number; shiftX: number; shiftY: number; off?: boolean } | null
  // Gaussian blur, standard deviation in texels across and down; linked moves both.
  blur: { x: number; y: number; linked: boolean; off?: boolean } | null
  // Around the pixels that show, width in texels.
  outline: { width: number; color: string; off?: boolean } | null
  // A hard copy of what shows (outline too) behind it, offset in texels.
  shadow: { x: number; y: number; color: string; opacity: number; off?: boolean } | null
  // A text layer: its pixels are drawn from this until painted on.
  text: Text | null
  visible: boolean
  opacity: number
  blend: Blend
  // Shows only where the next unclipped layer below has pixels.
  clip: boolean
}

// Color adjustment of everything below: levels, then brightness, then hue and saturation.
export type Adjust = {
  hue: number
  saturation: number
  brightness: number
  black: number
  gamma: number
  white: number
}

export const neutral: Adjust = { hue: 0, saturation: 0, brightness: 0, black: 0, gamma: 1, white: 1 }

export const blends = ['normal', 'multiply', 'screen', 'overlay', 'add', 'soft-light'] as const
export type Blend = (typeof blends)[number]

export type Region = 'refs' | 'canvas' | 'layers'

// Size and spacing in texels; vertical stacks the letters, lines become columns from the right.
export type Text = { value: string; font: string; size: number; spacing: number; color: string; vertical: boolean; hard: boolean }

// Texture channels, each a stack of layers: color, glow, ambient occlusion, roughness.
export const channels = ['color', 'emission', 'ao', 'roughness'] as const
export type Channel = (typeof channels)[number]

export const tiles = ['off', 'x', 'y', 'xy'] as const
export type Tile = (typeof tiles)[number]
export const wraps = (t: Tile) => ({ x: t === 'x' || t === 'xy', y: t === 'y' || t === 'xy' })

export type CanvasTool = 'move' | 'transform' | 'island' | 'select' | 'brush' | 'eraser' | 'clone' | 'shade' | 'fill' | 'shape' | 'text'
export const selectModes = ['rect', 'lasso', 'color'] as const
export type SelectMode = (typeof selectModes)[number]
// Tools that paint with a tip.
export const paintTools = ['brush', 'eraser', 'clone', 'shade'] as const
export type PaintTool = (typeof paintTools)[number]
export const isPaintTool = (t: CanvasTool): t is PaintTool => (paintTools as readonly CanvasTool[]).includes(t)
// Tools that lay color into the active layer, each with its own opacity.
export type ColorTool = PaintTool | 'fill' | 'shape'
export const colorTools: CanvasTool[] = [...paintTools, 'fill', 'shape']
export const shapes = ['rect', 'rect filled', 'ellipse', 'ellipse filled', 'line'] as const
export type Shape = (typeof shapes)[number]
export const fillModes = ['bucket', 'gradient'] as const
export type FillMode = (typeof fillModes)[number]
export const tips = ['round', 'square'] as const
export type Tip = (typeof tips)[number]

export const sizes = [128, 256, 512, 1024]

// A texture of the project; the shown one's state is in app, the others keep theirs.
export type Texture = {
  id: string
  name: string
  // The Blender material it is for, over the bridge.
  material: string | null
  // The image files the material uses, by channel; pasteup writes into them.
  files: Record<string, string>
}

// Raw: a layout is replaced, never changed, and reading thousands of UVs through
// a proxy is slow.
let layout = $state.raw<Layout | null>(null)

export const app = $state({
  get layout() {
    return layout
  },
  set layout(l: Layout | null) {
    layout = l
  },
  textures: [{ id: 'texture', name: 'texture', material: null, files: {} }] as Texture[],
  texture: 'texture',
  // Selecting an object in Blender shows its texture.
  follow: true,
  // A material picked in Blender that has no texture here yet.
  unknown: null as { object: string; material: string } | null,
  // The .blend the layout came from over the bridge.
  blend: null as string | null,
  size: 256,
  photos: [] as Photo[],
  // The shown channel's layers; the others wait in stacks.
  layers: [] as Layer[],
  active: null as string | null,
  channel: 'color' as Channel,
  stacks: {} as Partial<Record<Channel, { layers: Layer[]; active: string | null }>>,
  // Another channel shown faintly over the canvas, as a reference.
  onion: { channel: null as Channel | null, opacity: 0.3 },
  // AO multiplies into the color on export and in Blender.
  bakeAO: true,
  // How strongly the emission glows, in Blender and the 3D view.
  emissionStrength: 1,
  // The crunch over the color: a palette (none, computed, or the chosen one),
  // ordered dither, sharpen, and the PS1's 15-bit color. The chosen palette
  // (null: the swatches) is what the color panel shows, mapped to or not.
  finish: { mode: 'off' as 'off' | 'auto' | 'fixed', colors: 64, palette: null as string | null, dither: 0, sharpen: 0, psx: false },
  palettes: [] as { name: string; colors: string[] }[],
  autoPalette: [] as string[],
  // Goes up with each change of the texture, for views that follow it.
  revision: 0,
  // What the ref area shows: the photos, or the model in 3D.
  refView: 'refs' as 'refs' | '3d',
  // The layer whose name is being edited.
  renaming: null as string | null,
  // Ref space beside the canvas, collapsed or maximized.
  refs: 'open' as 'open' | 'closed' | 'max',
  // Keys go to the region the pointer was last pressed in.
  focus: 'canvas' as Region,
  refTool: 'move' as 'move' | 'cut',
  // Cuts become rectangles; off keeps the shape as the photo shows it.
  deskew: true,
  canvasTool: 'move' as CanvasTool,
  tip: { brush: 'round', eraser: 'square', clone: 'round', shade: 'round' } as Record<PaintTool, Tip>,
  // Brush and eraser size in texels.
  tipSize: { brush: 1, eraser: 4, clone: 6, shade: 3 } as Record<PaintTool, number>,
  // 1 is hard and texel exact; lower fades the tip out toward its edge.
  hardness: { brush: 1, eraser: 1, clone: 1, shade: 1 } as Record<PaintTool, number>,
  // The share of texels a stroke fills; under 1 it scatters.
  density: { brush: 1, eraser: 1, clone: 1, shade: 1 } as Record<PaintTool, number>,
  // How far shade lightens or darkens.
  shadeStep: 0.2,
  paintOpacity: { brush: 1, eraser: 1, clone: 1, shade: 1, fill: 1, shape: 1 } as Record<ColorTool, number>,
  // What a pen's pressure changes, for the paint tools; shown once a pen was used.
  pen: { seen: false, size: true, opacity: false },
  // Clone source: a texel, or a point in a photo; anchor is the texel the first stroke
  // after picking it started at, so later strokes keep the same offset.
  clone: null as { photo: string | null; x: number; y: number; anchor: [number, number] | null } | null,
  // How the next text layer starts.
  textStyle: { font: 'Black Ops One', size: 16, spacing: 0, vertical: false, hard: true },
  // The text layer being typed into.
  textEdit: null as string | null,
  // Texels per photo pixel when cloning from a photo.
  cloneScale: 0.25,
  // The source point under the brush, in photo pixels, for the mark in the refs.
  cloneSpot: null as [number, number] | null,
  // Fill: how far colors may differ, only touching texels, sampling all visible layers.
  fill: { tolerance: 0, contiguous: true, merged: false },
  // The same for selecting by color.
  wand: { tolerance: 24, contiguous: true, merged: false },
  fillMode: 'bucket' as FillMode,
  // Gradient from the primary to the secondary color, or to clear.
  gradient: { radial: false, dither: false, clear: true },
  // The gradient being set up, until Enter applies it.
  gradientAim: null as Aim | null,
  shape: 'rect' as Shape,
  // Outline width in texels.
  shapeWidth: 1,
  // Brush, fill and shapes keep to the UV island the stroke starts in.
  islandClip: false,
  // Tile mode: the canvas shows neighbors, and paint and layers wrap at the edges.
  tile: 'off' as Tile,
  // Primary and secondary color; the right mouse button paints with the secondary.
  colors: ['#a89c88', '#3a342c'] as [string, string],
  swatches: ['#1c1a17', '#3a342c', '#5e554a', '#857a6a', '#a89c88', '#cfc6b4', '#6b4a32', '#8c6a3c', '#4a5a3a', '#3c4c5c', '#7a3a2a', '#b08a4a'],
  selectMode: 'rect' as SelectMode,
  // Transform corners keep the aspect; Shift while dragging does the other.
  keepAspect: true,
  selection: null as Selection | null,
  // Pixels waiting to be placed into a layer; restore is the layer before a lift.
  floating: null as { id: string; into: string; restore: Layer | null } | null,
  // The layer whose mask the color tools paint while it is active, instead of its pixels.
  maskOf: null as string | null,
  // The next canvas click picks a color.
  picking: false,
  status: '',
})

let next = 0
export const newId = () => `${Date.now().toString(36)}${(next++).toString(36)}`

export function activeLayer(): Layer | undefined {
  return app.layers.find((l) => l.id === app.active)
}

export function say(text: string) {
  app.status = text
}

export function removeLayer(id: string) {
  const at = app.layers.findIndex((l) => l.id === id)
  if (at < 0) return
  app.layers.splice(at, 1)
  if (app.active === id) app.active = app.layers[Math.max(0, at - 1)]?.id ?? null
}

// A new layer above the others, made active.
type NewLayer = Omit<Layer, 'id' | 'visible' | 'opacity' | 'blend' | 'clip' | 'adjust' | 'color' | 'grunge' | 'mask' | 'blur' | 'outline' | 'shadow' | 'text'> & Partial<Layer>

export function addLayer(l: NewLayer, at = app.layers.length) {
  const layer: Layer = { visible: true, opacity: 1, blend: 'normal', clip: false, adjust: null, color: null, grunge: null, mask: null, blur: null, outline: null, shadow: null, text: null, ...l, id: newId() }
  app.layers.splice(at, 0, layer)
  app.active = layer.id
}

// The layer an unclipped layer's clip shows through: the next unclipped one below.
export function clipBase(index: number): Layer | undefined {
  for (let i = index - 1; i >= 0; i--) if (!app.layers[i].clip) return app.layers[i]
}

// Adjustment, grunge, blur and effects are the nested parts of a layer.
export const cloneLayer = (l: Layer): Layer => ({ ...l, adjust: l.adjust && { ...l.adjust }, grunge: l.grunge && { ...l.grunge }, blur: l.blur && { ...l.blur }, outline: l.outline && { ...l.outline }, shadow: l.shadow && { ...l.shadow }, repeat: l.repeat && { ...l.repeat }, text: l.text && { ...l.text } })

// Layers whose pixels the color tools can change: pieces, or any layer's mask in mask mode.
export const paintable = (l: Layer) => masking() || !!l.canvas

export const masking = () => app.maskOf !== null && app.maskOf === app.active

export function chosenColors(): string[] {
  const name = app.finish.palette
  if (name === null) return app.swatches
  return app.palettes.find((p) => p.name === name)?.colors ?? []
}

// The palette the finish maps to: computed, chosen, or none.
export function paletteColors(): string[] {
  const f = app.finish
  if (f.mode === 'auto') return app.autoPalette
  if (f.mode === 'fixed') return chosenColors()
  return []
}

export const finishing = () => paletteColors().length > 0 || app.finish.dither > 0 || app.finish.sharpen > 0 || app.finish.psx

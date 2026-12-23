import { newMask } from './grunge.svelte'
import { checkpoint } from './history.svelte'
import { toggleMaskMode } from './layerOps'
import { app, type Layer } from './state.svelte'

// A layer's effects, in the order they are drawn. Adding, removing and switching
// one are undo steps of their own, however soon after another edit.
export const fxKinds = ['repeat', 'blur', 'grunge', 'mask', 'outline', 'shadow'] as const
export type Fx = (typeof fxKinds)[number]

export const isOff = (l: Layer, k: Fx) => (k === 'mask' ? !!l.maskOff : !!l[k]?.off)

export function allowed(l: Layer, k: Fx) {
  if (k === 'repeat') return !!l.canvas
  return k === 'mask' || k === 'grunge' || !l.adjust
}

export function addFx(l: Layer, k: Fx) {
  checkpoint()
  if (k === 'repeat') l.repeat = { x: 0, y: 0, shiftX: 0, shiftY: 0 }
  else if (k === 'blur') l.blur = { x: 2, y: 2, linked: true }
  else if (k === 'grunge') l.grunge = newMask('clouds')
  else if (k === 'outline') l.outline = { width: 1, color: '#000000' }
  else if (k === 'shadow') l.shadow = { x: 1, y: 1, color: '#000000', opacity: 0.6 }
  else toggleMaskMode()
}

export function removeFx(l: Layer, k: Fx) {
  checkpoint()
  l[k] = null
  if (k !== 'mask') return
  l.maskOff = undefined
  if (app.maskOf === l.id) app.maskOf = null
}

// Off keeps the settings; on is left out rather than false, as in older projects.
export function toggleFx(l: Layer, k: Fx) {
  checkpoint()
  const off = isOff(l, k) ? undefined : true
  if (k !== 'mask') {
    const fx = l[k]
    if (fx) fx.off = off
    return
  }
  l.maskOff = off
  if (off && app.maskOf === l.id) app.maskOf = null
}

// The layer without the effects that are switched off.
export function withoutOff(l: Layer): Layer {
  const off = fxKinds.filter((k) => l[k] && isOff(l, k))
  return off.length ? { ...l, ...Object.fromEntries(off.map((k) => [k, null])) } : l
}

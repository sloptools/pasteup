import { app } from './state.svelte'

export type Pen = { pressure: number; eraser: boolean }

// On a Mac the backend tells the pen's state just before each pointer event
// (pen_darwin.m): WKWebView reports pens as a mouse without pressure.
let native: Pen | null = null

Object.assign(window, {
  penInput(pressure: number | null, eraser = 0) {
    native = pressure === null ? null : { pressure, eraser: !!eraser }
  },
})

// The pen behind a pointer event, or null for a mouse.
export function penOf(e: PointerEvent): Pen | null {
  const pen = e.pointerType === 'pen' ? { pressure: e.pressure, eraser: e.button === 5 || (e.buttons & 32) !== 0 } : native
  if (pen) app.pen.seen = true
  return pen
}

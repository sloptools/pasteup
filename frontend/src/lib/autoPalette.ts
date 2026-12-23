import { paletteOf } from './palette'
import PaletteWorker from './palette.worker?worker&inline'

type Job = { data: Uint8ClampedArray; n: number; before: string[]; done: (colors: string[]) => void }

let worker: Worker | null = null
let broken = false
let latest = 0
let waiting: Job | null = null

// Without a worker the palette is computed here, holding up the app for a moment.
function fail() {
  broken = true
  worker = null
  const job = waiting
  waiting = null
  job?.done(paletteOf(job.data, job.n, job.before))
}

function start() {
  try {
    worker = new PaletteWorker()
  } catch {
    return fail()
  }
  worker.onerror = fail
  worker.onmessage = (e: MessageEvent<{ id: number; colors: string[] }>) => {
    if (e.data.id !== latest || !waiting) return
    const { done } = waiting
    waiting = null
    done(e.data.colors)
  }
}

// Drops a palette still being computed: what it was computed from has changed.
export function dropPalette() {
  latest++
  waiting = null
}

// The palette of the canvas, computed beside the app; done gets only the latest.
export function autoPalette(canvas: HTMLCanvasElement, n: number, before: string[], done: Job['done']) {
  dropPalette()
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  waiting = { data, n, before, done }
  if (broken) return fail()
  if (!worker) start()
  worker?.postMessage({ id: latest, data, n, before })
}

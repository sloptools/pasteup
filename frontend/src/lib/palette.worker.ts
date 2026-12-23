import { paletteOf } from './palette'

onmessage = (e: MessageEvent<{ id: number; data: Uint8ClampedArray; n: number; before: string[] }>) => {
  const { id, data, n, before } = e.data
  postMessage({ id, colors: paletteOf(data, n, before) })
}

import { massif } from './erosion.ts'

// Горы размываются долго, поэтому в стороне от основного потока.
self.onmessage = ({ data }: MessageEvent<number[]>) => {
  const massifs = data.map(massif)
  ;(self as unknown as Worker).postMessage(massifs, massifs.flatMap(({ height, map }) => [height.buffer, map.buffer]))
}

import { paintSkins } from './skinSketches.ts'

// Рисование занимает больше секунды, поэтому идёт в стороне: стартовый экран не замирает.
const data = paintSkins()
;(self as unknown as Worker).postMessage(data, [data.buffer])

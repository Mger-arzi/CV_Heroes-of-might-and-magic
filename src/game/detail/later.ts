const jobs: (() => void)[] = []
let waiting = false

function next() {
  jobs.shift()?.()
  waiting = jobs.length > 0
  if (waiting) setTimeout(next, 24)
}

/** Долгая подготовка по одному делу за раз, пока открыт стартовый экран: картинка не замирает. */
export function later(job: () => void) {
  jobs.push(job)
  if (!waiting) setTimeout(next, 300)
  waiting = true
  return () => {
    const at = jobs.indexOf(job)
    if (at >= 0) jobs.splice(at, 1)
  }
}

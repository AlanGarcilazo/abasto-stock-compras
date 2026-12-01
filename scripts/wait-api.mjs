import { setTimeout } from 'node:timers/promises'
const url = (process.env.ABASTO_TEST_URL || 'http://127.0.0.1:5294') + '/api/health'
for (let i = 0; i < 90; i++) {
  try {
    if ((await fetch(url, { signal: AbortSignal.timeout(2500) })).ok) process.exit(0)
  } catch {}
  await setTimeout(1000)
}
throw new Error('La API no respondió en ' + url)

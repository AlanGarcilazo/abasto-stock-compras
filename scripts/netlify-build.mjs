import { writeFile } from 'node:fs/promises'
const configured = process.env.ABASTO_API_ORIGIN
if (!configured)
  throw new Error('Configurá ABASTO_API_ORIGIN con el origen HTTPS de esta API antes de publicar.')
const origin = new URL(configured)
if (
  origin.protocol !== 'https:' ||
  origin.username ||
  origin.password ||
  origin.pathname !== '/' ||
  origin.search ||
  origin.hash
)
  throw new Error('ABASTO_API_ORIGIN debe ser un origen HTTPS sin ruta ni credenciales.')
const redirects = [
  `/api/* ${origin.origin}/api/:splat 200!`,
  `/ ${origin.origin}/index.html 200!`,
  `/index.html ${origin.origin}/index.html 200!`,
  `/* ${origin.origin}/:splat 200`,
]
await writeFile('web/dist/_redirects', redirects.join('\n') + '\n')

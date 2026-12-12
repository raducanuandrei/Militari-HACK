// Server-only entry point. The browser never supplies a price, status or history.
import { apply, campaign, create } from './src/connect/model'
import { readFileSync } from 'node:fs'
const { thread, action, owner, init } = JSON.parse(readFileSync(0, 'utf8'))
if (init) {
  const { role, brief, momentId, id, text, sections, external, festival } = init
  console.log(
    JSON.stringify(create(role, campaign(role, brief, momentId, id, text, sections), id, external, festival)),
  )
} else console.log(JSON.stringify(apply(thread, action, owner)))

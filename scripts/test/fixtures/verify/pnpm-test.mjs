import { appendFileSync } from 'node:fs'

const [, name, script] = process.argv.slice(2)
appendFileSync('commands', `${name} ${script}\n`)

if (name === process.env.FAIL_WORKSPACE) {
  process.exitCode = 1
}

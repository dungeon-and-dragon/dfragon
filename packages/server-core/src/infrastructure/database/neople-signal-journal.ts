import { accessSync, constants, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { NeopleSignalJournal, NeopleStopSignal } from '@dfragon/neople'
import { z } from 'zod'

const fileName = z.tuple([z.uuid(), z.enum(['rateLimited', 'keyRejected'])])

export function createSignalJournal(
  root: string | undefined,
  service: string
): NeopleSignalJournal {
  if (!root || !isAbsolute(root)) {
    throw new Error('Missing Neople budget signal directory')
  }

  const directory = join(root, service)
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  accessSync(directory, constants.R_OK | constants.W_OK | constants.X_OK)

  function path({ id, reason }: NeopleStopSignal) {
    return join(directory, `${id}.${reason}`)
  }

  return {
    read() {
      return readdirSync(directory).map((name) => {
        const [id, reason] = fileName.parse(name.split('.'))

        return { id, reason }
      })
    },
    save(signal) {
      // 파일 이름만으로 복구해 기록 도중 프로세스가 종료돼도 부분 본문이 남지 않는다.
      writeFileSync(path(signal), '', { flag: 'wx', mode: 0o600, flush: true })
    },
    remove(signal) {
      rmSync(path(signal), { force: true })
    }
  }
}

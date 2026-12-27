import type { JobNeopleApi, JobRunSummary, JobTrigger } from '@dfragon/database'
import type { z } from 'zod'

export type JobContext = {
  trigger?: JobTrigger
  reportProgress: (done: number, total?: number) => void
}

export type JobDefinition<Schema extends z.ZodType = z.ZodType> = {
  name: string
  displayName: string
  description: string
  /** Asia/Seoul 기준 cron 식이다. 없으면 수동으로만 돈다. */
  schedule?: string
  /** false면 놓친 정기 실행을 worker 시작 때 보충하지 않고 다음 예정 시각까지 기다린다. 없으면 보충한다. */
  catchup?: boolean
  argsSchema: Schema
  delayMinutes: number
  neopleApi: JobNeopleApi | null
  run(args: z.output<Schema>, context: JobContext): Promise<JobRunSummary | undefined>
}

export function defineJob<Schema extends z.ZodType>(
  definition: JobDefinition<Schema>
): JobDefinition<Schema> {
  return definition
}

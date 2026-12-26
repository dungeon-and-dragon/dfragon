import { delay, HttpResponse, http } from 'msw'

export function archiveStatsResponses<Value extends object>(url: RegExp) {
  const loading = http.get(url, async () => {
    await delay('infinite')
  })
  const failure = http.get(url, () => new HttpResponse(null, { status: 502 }))

  return { of: (value: Value) => http.get(url, () => HttpResponse.json(value)), loading, failure }
}

export function archiveSnapshotDateOf(request: Request): string {
  const date = new URL(request.url).pathname.split('.').at(-4)
  if (date === undefined) {
    return ''
  }

  return date
}

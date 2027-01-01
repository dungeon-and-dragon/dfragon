import { seoulDateTime } from '#ops-app/format'
import {
  sitePostDetail,
  PACKAGE_SECTIONS,
  SITE_ANALYSIS_KEYS,
  SITE_TOOL_PATHS,
  SITE_POST_SLUG,
  type SitePostDetail
} from '@dfragon/lib/site-posts'
import { Button, NumericInput, PostMarkdown } from '@dfragon/ui'
import { type FormEvent, type ChangeEvent, useState } from 'react'
import { OpsRequestFailure } from '#ops-api/ops-client'
import type { ManagedPost } from '#ops-api/ops-schemas'
import type { useSitePosts } from '#ops-app/ops-queries'
import { FIELD_INPUT } from './panel-classes'
import './post-editor.css'

const LABEL = 'flex min-w-0 flex-col gap-1 text-sm'
function failureText(error: unknown) {
  if (error instanceof OpsRequestFailure) {
    if (error.code === 'SITE_POST_DUPLICATE') {
      return '같은 종류의 글이 이미 이 slug를 사용합니다.'
    }

    if (error.status === 409) {
      return '다른 곳에서 글을 변경했습니다. 입력한 내용을 복사한 뒤 목록에서 글을 다시 열어 주세요.'
    }

    if (error.status === 400) {
      return '본문 크기와 링크 주소를 확인해 주세요.'
    }
  }

  return '저장하지 못했습니다.'
}

type EditorProps = {
  post?: ManagedPost
  kind: SitePostDetail['kind']
  save: ReturnType<typeof useSitePosts>['save']
  close: () => void
}

export function PostEditor({ post, kind, save, close }: EditorProps) {
  const [original] = useState(post)
  const [title, setTitle] = useState(original?.title ?? '')
  const [summary, setSummary] = useState(original?.summary ?? '')
  const [body, setBody] = useState(original?.bodyMarkdown ?? '')
  const [analysisKey, setAnalysisKey] = useState<SitePostDetail['analysisKey']>(
    original?.analysisKey ?? null
  )
  const [category, setCategory] = useState(original?.category ?? 'update')
  const [publishedAt, setPublishedAt] = useState(() =>
    seoulDateTime(original?.publishedAt ?? new Date().toISOString())
  )
  const [sortOrder, setSortOrder] = useState<string | number>(original?.sortOrder ?? 0)
  const [invalid, setInvalid] = useState(false)
  const blog = kind === 'blog'
  const heading = blog ? '블로그' : '공지사항'
  function changeAnalysis(event: ChangeEvent<HTMLSelectElement>) {
    setAnalysisKey(sitePostDetail.shape.analysisKey.parse(event.target.value || null))
  }
  function changeCategory(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value
    if (next === 'update' || next === 'tool' || next === 'stats') {
      setCategory(next)
    }
  }
  function changeTitle(event: ChangeEvent<HTMLInputElement>) {
    setTitle(event.target.value)
  }
  function changeSummary(event: ChangeEvent<HTMLTextAreaElement>) {
    setSummary(event.target.value)
  }
  function changeBody(event: ChangeEvent<HTMLTextAreaElement>) {
    setBody(event.target.value)
  }
  function changeTime(event: ChangeEvent<HTMLInputElement>) {
    setPublishedAt(event.target.value)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) {
      return
    }
    const form = new FormData(event.currentTarget)
    const instant = new Date(publishedAt + '+09:00')
    const slug = form.get('slug')
    const sortOrder = Number(form.get('sortOrder'))
    const published = Number.isFinite(instant.getTime()) ? instant.toISOString() : ''
    const noticeCategory = blog ? null : category
    const toolPath = form.get('toolPath') || null
    const baselineDate = form.get('baselineDate') || null
    const parsed = sitePostDetail.safeParse({
      title,
      summary,
      kind,
      bodyMarkdown: body,
      slug,
      sortOrder,
      publishedAt: published,
      category: noticeCategory,
      toolPath,
      baselineDate,
      analysisKey
    })
    if (!parsed.success || (blog && !body.trim())) {
      setInvalid(true)

      return
    }
    setInvalid(false)
    const revision = original ? { id: original.id, version: original.version } : undefined
    save.mutate({ post: parsed.data, revision }, { onSuccess: close })
  }

  return (
    <form className="section min-w-0" onSubmit={submit}>
      <fieldset disabled={save.isPending} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-base font-bold">
            {heading} {original ? '수정' : '작성'}
          </h2>
          {original?.shown ? (
            <span role="status">게시 시각이 지난 글은 저장 즉시 반영됩니다.</span>
          ) : (
            <span className="text-fg-muted">비공개</span>
          )}
          <Button type="button" onClick={close}>
            취소
          </Button>
          <Button type="submit" loading={save.isPending} variant="primary">
            저장
          </Button>
        </div>
        {invalid && (
          <p role="alert" className="state state-error">
            제목, 요약, 본문과 게시 시각을 확인해 주세요.
          </p>
        )}
        {save.isError && (
          <p role="alert" className="state state-error">
            {failureText(save.error)}
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <label className={LABEL}>
            제목
            <input
              className={FIELD_INPUT}
              value={title}
              onChange={changeTitle}
              required
              maxLength={160}
            />
          </label>
          <label className={LABEL}>
            Slug
            <input
              className={FIELD_INPUT}
              name="slug"
              defaultValue={original?.slug}
              pattern={SITE_POST_SLUG.source}
              title="한글, 영문 소문자, 숫자를 하이픈으로 연결해 주세요."
              required
              maxLength={200}
            />
          </label>
        </div>
        <label className={LABEL}>
          요약
          <textarea
            className="post-text"
            rows={2}
            value={summary}
            onChange={changeSummary}
            required
            maxLength={500}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          <label className={LABEL}>
            게시 시각 (한국)
            <input
              className={FIELD_INPUT}
              type="datetime-local"
              step="0.001"
              value={publishedAt}
              onChange={changeTime}
              required
            />
          </label>
          <label className={LABEL}>
            정렬 순서
            <NumericInput
              name="sortOrder"
              required
              min={-2147483648}
              max={2147483647}
              step={1}
              value={sortOrder}
              onValueChange={setSortOrder}
              render={<input className={FIELD_INPUT} />}
            />
          </label>
          {blog ? (
            <label className={LABEL}>
              분석 키
              <select
                className={FIELD_INPUT}
                name="analysisKey"
                value={analysisKey ?? ''}
                onChange={changeAnalysis}
              >
                <option value="">없음</option>
                {SITE_ANALYSIS_KEYS.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className={LABEL}>
                카테고리
                <select className={FIELD_INPUT} value={category} onChange={changeCategory}>
                  <option value="update">업데이트</option>
                  <option value="tool">도구</option>
                  <option value="stats">통계</option>
                </select>
              </label>
              {category === 'stats' ? (
                <label className={LABEL}>
                  집계 기준일
                  <input
                    className={FIELD_INPUT}
                    type="date"
                    name="baselineDate"
                    defaultValue={original?.baselineDate ?? ''}
                    required
                  />
                </label>
              ) : (
                <label className={LABEL}>
                  도구 경로
                  <select
                    className={FIELD_INPUT}
                    name="toolPath"
                    defaultValue={original?.toolPath ?? ''}
                    required={category === 'tool'}
                  >
                    <option value="">없음</option>
                    {SITE_TOOL_PATHS.map((path) => (
                      <option key={path}>{path}</option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className={LABEL}>
            Markdown 본문
            <textarea
              className="post-text font-sans"
              rows={18}
              required={blog}
              value={body}
              onChange={changeBody}
            />
          </label>
          <div className={LABEL}>
            <span>미리보기</span>
            <article className="post-preview" aria-label="미리보기">
              <h1 className="text-xl">{title}</h1>
              <p className="text-fg-muted">{summary}</p>
              <PostMarkdown source={body} />
              {analysisKey && (
                <section className="section p-3" aria-label="패키지 분석">
                  <h2 className="font-semibold">
                    {analysisKey === 'forest-band' ? '숲속의 유랑악단' : '2027 각성의 서'} 패키지
                    분석
                  </h2>
                  <ol className="list-decimal pl-4">
                    {Object.values(PACKAGE_SECTIONS).map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ol>
                </section>
              )}
            </article>
          </div>
        </div>
      </fieldset>
    </form>
  )
}

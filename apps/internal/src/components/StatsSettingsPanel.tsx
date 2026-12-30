import { statsSettingsSchema, type StatsSettings } from '@dfragon/lib/stats-settings'
import { Button, NumericInput } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { OpsRequestFailure } from '#ops-api/ops-client'
import type { StatsSetting } from '#ops-api/ops-schemas'
import { formatDateSecond, seoulDateTime } from '#ops-app/format'
import { useStatsSetting } from '#ops-app/ops-queries'
import { FIELD_INPUT, panelClasses } from './panel-classes'

type Field = keyof StatsSettings
type Draft = Record<Field, string | number> & { updatedAt: Date | null }
type SettingField = {
  key: Field
  label: string
  timing: string
  description: string
  error: string
}

const fields: SettingField[] = [
  {
    key: 'skillTopCount',
    label: '스킬 상위 표본 수 (명)',
    timing: '스킬 재집계',
    description:
      '전직별로 명성이 높은 캐릭터 1~1,000명의 스킬 채택률을 계산합니다. 최소 표본 수와 체인 저장 개수 이상으로 설정하세요.',
    error: '스킬 상위 표본 수는 1~1,000명으로 입력해 주세요.'
  },
  {
    key: 'setTopCount',
    label: '장비, 세트 상위 표본 수 (명)',
    timing: '장비, 세트 재집계',
    description:
      '무기, 유일 장비와 세트 선택 비율을 계산할 때 상위 1~1,000명을 뽑습니다. 스킬 표본 수와 별도로 적용합니다.',
    error: '장비, 세트 상위 표본 수는 1~1,000명으로 입력해 주세요.'
  },
  {
    key: 'minFame',
    label: '공통 명성 하한',
    timing: '스킬, 장비, 세트 재집계',
    description:
      '스킬은 이 명성 이상인 캐릭터만 집계합니다. 장비와 세트는 명성 기준 표본에만 같은 하한을 적용합니다.',
    error: '명성 하한은 0 이상 2,147,483,647 이하의 정수로 입력해 주세요.'
  },
  {
    key: 'skillChainTopCount',
    label: '스킬 체인 저장 개수 (개)',
    timing: '스킬 재집계',
    description:
      '많이 쓰는 스킬 체인 조합부터 1~20개를 저장합니다. 스킬 상위 표본 수를 넘을 수 없습니다.',
    error: '체인 저장 개수는 1~20개이면서 스킬 상위 표본 수 이하여야 합니다.'
  },
  {
    key: 'lastPatchStartedAt',
    label: '마지막 패치 시작 시각 (KST)',
    timing: '스킬 재집계',
    description:
      '이 시각부터 수집한 스킬만 집계합니다. 최근 시각일수록 표본이 줄어들 수 있으며 미래 시각은 지정할 수 없습니다.',
    error: '패치 시작 시각은 현재 시각까지 입력할 수 있습니다. 한국 시각을 확인해 주세요.'
  },
  {
    key: 'minSample',
    label: '통계 최소 표본 수 (명)',
    timing: '즉시 반영',
    description:
      '실시간 통계와 툴팁에서 표본이 이보다 적으면 수치를 숨깁니다. 1명부터 스킬 상위 표본 수까지 설정할 수 있습니다.',
    error: '최소 표본 수는 1명 이상, 스킬 상위 표본 수 이하로 입력해 주세요.'
  },
  {
    key: 'nightmareMergedRankingSize',
    label: '악몽 통합 랭킹 인원 (명)',
    timing: '즉시 반영',
    description:
      '악몽 전체 통합 순위에 표시할 인원입니다. 전직별 상위 100명으로 순위를 매기므로 1~100명만 표시할 수 있습니다.',
    error: '악몽 통합 랭킹 인원은 1~100명으로 입력해 주세요.'
  }
]

function draftOf(setting: StatsSetting): Draft {
  return { ...setting, lastPatchStartedAt: seoulDateTime(setting.lastPatchStartedAt.toISOString()) }
}

function saveError(error: Error) {
  if (error instanceof OpsRequestFailure) {
    if (error.status === 409) {
      return '다른 곳에서 통계 설정을 변경했습니다. 입력한 값을 따로 기록한 뒤 최신 설정을 불러와 주세요.'
    }

    if (error.status === 400) {
      return '입력 범위와 스킬 상위 표본 수, 패치 시작 시각을 확인해 주세요.'
    }
  }

  return '통계 설정을 저장하지 못했습니다.'
}

export function StatsSettingsPanel() {
  const { setting, save } = useStatsSetting()
  // 편집 중에 다시 읽어도 입력값과 함께 처음 읽은 버전을 유지한다.
  const [draft, setDraft] = useState<Draft | null>(null)
  const [invalid, setInvalid] = useState<SettingField>()
  const current = draft ?? (setting.data && draftOf(setting.data))
  const conflict = save.error instanceof OpsRequestFailure && save.error.status === 409

  function change(key: Field, value: string) {
    if (!current) {
      return
    }

    setDraft({ ...current, [key]: value })
    setInvalid(undefined)
    if (save.isSuccess || (save.isError && !conflict)) {
      save.reset()
    }
  }

  async function reload() {
    const result = await setting.refetch()
    if (result.isSuccess) {
      setDraft(null)
      setInvalid(undefined)
      save.reset()
    }
  }

  function changeTime(event: ChangeEvent<HTMLInputElement>) {
    change('lastPatchStartedAt', event.currentTarget.value)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || save.isPending || conflict) {
      return
    }

    const values = fields.map(({ key }) => {
      const value = draft[key]
      if (key === 'lastPatchStartedAt') {
        return [key, new Date(value + '+09:00')]
      }

      return [key, value === '' ? undefined : Number(value)]
    })
    const parsed = statsSettingsSchema.safeParse(Object.fromEntries(values))
    if (!parsed.success) {
      setInvalid(fields.find(({ key }) => key === parsed.error.issues[0]?.path[0]))

      return
    }

    save.mutate({ ...parsed.data, updatedAt: draft.updatedAt }, { onSuccess: () => setDraft(null) })
  }

  return (
    <section aria-label="통계 설정" className={panelClasses.box}>
      <h2 className="section-title">통계 설정</h2>
      {setting.isError && (
        <p role="alert" className="state state-error">
          통계 설정을 읽지 못했습니다.
        </p>
      )}
      {setting.isPending && (
        <p role="status" className="state">
          통계 설정을 불러오는 중입니다.
        </p>
      )}
      {current && (
        <form className="m-0" noValidate onSubmit={submit}>
          <div className="flex flex-col gap-1 px-4 py-3 text-fg-muted">
            <p className="m-0">
              재집계 항목은 다음 정기 집계나 수동 실행 후 결과가 바뀝니다. 그전까지 실시간 화면의
              기준과 집계 결과가 다를 수 있습니다.
            </p>
            <p className="m-0">직업 통계, 패치 비교 등 아카이브 화면에는 적용하지 않습니다.</p>
          </div>
          {fields.map(({ key, label, timing, description }) => {
            const id = 'stats-' + key
            function changeValue(value: string) {
              change(key, value)
            }

            return (
              <div
                key={key}
                className="grid items-center gap-2 border-t border-line px-4 py-3 md:grid-cols-[18rem_1fr] md:gap-6"
              >
                <div className="field min-w-0" data-invalid={invalid?.key === key || undefined}>
                  <label className="field-label" htmlFor={id}>
                    {label}
                  </label>
                  {key === 'lastPatchStartedAt' ? (
                    <input
                      id={id}
                      className={`${FIELD_INPUT} field-box-sm`}
                      type="datetime-local"
                      step="0.001"
                      required
                      disabled={save.isPending}
                      value={current[key]}
                      aria-describedby={id + '-help'}
                      aria-invalid={invalid?.key === key}
                      onChange={changeTime}
                    />
                  ) : (
                    <NumericInput
                      id={id}
                      required
                      disabled={save.isPending}
                      value={current[key]}
                      min={key === 'minFame' ? 0 : 1}
                      step={1}
                      aria-describedby={id + '-help'}
                      aria-invalid={invalid?.key === key}
                      onValueChange={changeValue}
                      render={<input className={`${FIELD_INPUT} field-box-sm`} />}
                    />
                  )}
                </div>
                <div id={id + '-help'} className="flex flex-col gap-1">
                  <span className="text-xs font-semibold">{timing}</span>
                  <p className="m-0 text-fg-muted">{description}</p>
                </div>
              </div>
            )
          })}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-4 py-3">
            <span className="mr-auto text-fg-muted">
              {current.updatedAt
                ? '마지막 저장 ' + formatDateSecond(current.updatedAt) + ' KST'
                : '기본값'}
            </span>
            {invalid && (
              <p role="alert" className="m-0 text-fg-danger">
                {invalid.error}
              </p>
            )}
            {save.isError && (
              <p role="alert" className="m-0 text-fg-danger">
                {saveError(save.error)}
              </p>
            )}
            {save.isSuccess && (
              <p role="status" className="m-0">
                통계 설정을 저장했습니다.
              </p>
            )}
            {conflict && (
              <Button type="button" loading={setting.isFetching} onClick={reload}>
                최신 설정 불러오기
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              loading={save.isPending}
              disabled={!draft || conflict}
            >
              저장
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

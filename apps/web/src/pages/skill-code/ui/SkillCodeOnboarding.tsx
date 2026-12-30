import { Button } from '@dfragon/ui'
import { CODE_COLORS } from './code-sides'
import { CodeMarker } from './CodeMarker'

export function SkillCodeOnboarding({ onDismiss }: { onDismiss: () => void }): React.JSX.Element {
  return (
    <section
      aria-label="스킬 비교 사용법"
      className="mx-auto my-auto flex w-full max-w-[760px] flex-col gap-3 px-4 py-6 sm:px-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-sm font-semibold text-fg">스킬 비교 사용법</h2>
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
          다시 보지 않음
        </Button>
      </div>
      <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
        <li className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
          <strong className="text-sm font-semibold text-fg">1. 캐릭터나 코드 입력</strong>
          <p className="m-0 text-xs text-fg-muted">
            검색창을 누르면 월드보스 Top 10도 바로 고를 수 있어요.
          </p>
        </li>
        <li className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
          <strong className="text-sm font-semibold text-fg">2. 레벨 차이 확인</strong>
          <div className="inline-flex w-fit flex-wrap items-center gap-2 rounded-badge border border-line bg-canvas px-2 py-1 text-xs">
            <span className="num flex items-center gap-1 font-semibold">
              <span className={CODE_COLORS.a}>36</span>
              <span className={CODE_COLORS.b}>41</span>
            </span>
            <span className="text-fg-muted">다른 스킬만 강조</span>
          </div>
        </li>
        <li className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
          <strong className="text-sm font-semibold text-fg">3. 개화, 강화 비교</strong>
          <div className="inline-flex w-fit flex-wrap items-center gap-2 rounded-badge border border-line bg-canvas px-2 py-1 text-xs text-fg">
            <span className="inline-flex items-center gap-1">
              <CodeMarker side="a" />
              <span>발도 1</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CodeMarker side="b" />
              <span>발도 2</span>
            </span>
          </div>
        </li>
      </ol>
    </section>
  )
}

import headerImage from '#shared/assets/nightmare-ranking/header.webp'

export const NIGHTMARE_TITLE = '각인된 악몽 : 더러운 피를 흘리는 자'

// 제목이 그림 위에서도 읽히게 왼쪽부터 화면 바탕색으로 덮는다.
const HEADER_SHADE =
  'absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-canvas)_88%,transparent)_0%,color-mix(in_srgb,var(--color-canvas)_40%,transparent)_45%,transparent_75%)]'

export function NightmareRankingHeader(): React.JSX.Element {
  return (
    <header className="section relative flex h-[160px] items-end overflow-hidden px-4 py-4 max-sm:h-[120px]">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-[center_30%]"
        style={{ backgroundImage: `url("${headerImage}")` }}
      />
      <div aria-hidden="true" className={HEADER_SHADE} />
      <h1 className="screen-title relative">{NIGHTMARE_TITLE}</h1>
    </header>
  )
}

// 스킬 창 최소 폭(테두리 포함 522px)에 왼쪽 열 여백, 열 간격, 오른쪽 열 폭을 더한 값보다 칸이 좁으면 오른쪽 열을 아래로 내린다.
const ROOT = 'grid gap-4 text-sm'
const CHARACTER_COLUMNS = 'grid-cols-[minmax(0,608px)_minmax(420px,1fr)] @max-[62rem]:grid-cols-1'
const SIDE_COLUMNS = {
  default:
    'grid-cols-[minmax(max-content,1fr)_340px] @max-[57rem]:grid-cols-1 @max-[57rem]:overflow-x-auto',
  character: `${CHARACTER_COLUMNS} @max-[62rem]:overflow-x-auto`,
  comparison: `${CHARACTER_COLUMNS} @container/comparison`,
  wide: 'grid-cols-[minmax(max-content,1fr)_420px] @max-[62rem]:grid-cols-1 @max-[62rem]:overflow-x-auto'
} as const

export function SkillWindowColumns({
  top,
  main,
  side,
  sideWidth = 'default'
}: {
  top?: React.ReactNode
  main: React.ReactNode
  side: React.ReactNode
  sideWidth?: keyof typeof SIDE_COLUMNS
}): React.JSX.Element {
  return (
    <div className="@container">
      {top}
      <div className={`${ROOT} ${SIDE_COLUMNS[sideWidth]}`}>
        <div className="p-4">{main}</div>
        <div className="min-w-0">{side}</div>
      </div>
    </div>
  )
}

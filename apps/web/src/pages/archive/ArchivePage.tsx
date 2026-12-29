import { ChevronRightIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import nightmareImage from '#shared/assets/nightmare-ranking/header.webp'
import clearsImage from '#shared/assets/season-raid-backgrounds/season-11.webp'
import jobImage from '#shared/assets/archive/job-preview.png'
import patchImage from '#shared/assets/archive/patch-preview.png'

const ARCHIVE_CARDS = [
  {
    to: '/clears',
    title: '클리어 집계',
    description: '레이드, 레기온, 챌린지의 주차별 클리어 기록',
    date: '2026. 12. 10. 시작 주까지',
    image: clearsImage,
    position: 'object-[center_33%]'
  },
  {
    to: '/clears/closed/nightmare',
    title: '각인된 악몽',
    description: '1차 랭킹과 2차 아스타로스 클리어 기록',
    date: '1차 랭킹 기준일 2026. 12. 03.',
    image: nightmareImage,
    position: 'object-center'
  },
  {
    to: '/stats/jobs',
    title: '직업 통계',
    description: '전직별 장비, 서약, 스킬 채택률',
    date: '마지막 집계 기준',
    image: jobImage,
    position: 'object-center'
  },
  {
    to: '/stats/skills-before-after',
    title: '패치 후 스킬 변화',
    description: '패치 전후 스킬과 장비 채택률 비교',
    date: '2026. 12. 02. → 12. 03.',
    image: patchImage,
    position: 'object-center'
  }
] as const

export function ArchivePage(): React.JSX.Element {
  return (
    <div className="site-panels">
      <h1 className="sr-only">아카이브</h1>
      <div className="grid grid-cols-2 gap-(--site-panel-gap) max-sm:grid-cols-1">
        {ARCHIVE_CARDS.map(({ to, title, description, date, image, position }) => (
          <Link
            key={to}
            to={to}
            className="site-panel focus-ring-inset group block overflow-hidden text-fg no-underline"
          >
            <img
              src={image}
              alt=""
              className={`block h-[152px] w-full object-cover max-sm:h-[72px] ${position}`}
            />
            <div className="flex flex-col gap-2 p-4 transition-colors group-hover:bg-control-hover max-sm:p-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="screen-title">{title}</h2>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-icon-sm shrink-0 text-fg-muted"
                />
              </div>
              <p className="m-0 text-fg-muted">{description}</p>
              <p className="m-0 text-xs text-fg-subtle">{date}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

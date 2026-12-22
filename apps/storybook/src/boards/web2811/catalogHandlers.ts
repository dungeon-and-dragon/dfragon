import type { SkillMarks, SkillWindowCatalog } from '#entities/catalog'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  storyBuffSkillWindowCatalog,
  storySkillWindowCatalog
} from '#pages/character/api/character.fixture'

// 제품 화면의 카탈로그 경로는 배포마다 바뀌므로 보드는 fixture의 좌표에 맞는 그림을 함께 둔다.
function boardImage(file: string): string {
  return new URL(`./boards/${file}`, window.location.href).href
}

const marks: SkillMarks = {
  evolution: [boardImage('ffe62b7353da.png'), boardImage('8cb1d43db5cb.png')],
  enhancement: [boardImage('b6bca15d7bf1.png'), boardImage('4e92cb625f55.png')]
}

function skillCatalog(catalog: SkillWindowCatalog, file: string): SkillWindowCatalog {
  return { ...catalog, marks, job: { ...catalog.job, sprite: boardImage(file) } }
}

const oathSet = oathCatalogFixture.characterDetail.sets[0]
const optionIcons = ['oath-9.png', 'oath-10.png', 'oath-11.png']

export const catalogHandlers = [
  ...skillWindowHandlers([
    skillCatalog(storySkillWindowCatalog, 'skills-priest.png'),
    skillCatalog(storyBuffSkillWindowCatalog, 'web2811/skills-archer.png')
  ]),
  oathCatalogHandlers.catalog({
    ...oathCatalogFixture.characterDetail,
    sets: [
      {
        ...oathSet,
        icon: boardImage('web2811/oath-set.png'),
        options: oathSet.options.map((option, index) => ({
          ...option,
          icon: boardImage(`web2811/${optionIcons[index]}`)
        }))
      }
    ],
    items: [
      { name: '세계를 태우는 용투 서약', rarity: '태초', icon: boardImage('d3308fecafdc.webp') },
      { name: '영겁의 안개 서약', rarity: '에픽', icon: boardImage('web2811/oath-mist.webp') }
    ]
  })
]

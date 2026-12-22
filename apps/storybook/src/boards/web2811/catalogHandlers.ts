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

const evolution: SkillMarks['evolution'] = [
  boardImage('ffe62b7353da.png'),
  boardImage('8cb1d43db5cb.png')
]
const enhancement: SkillMarks['enhancement'] = [
  boardImage('b6bca15d7bf1.png'),
  boardImage('4e92cb625f55.png')
]
const marks: SkillMarks = { evolution, enhancement }

function skillCatalog(catalog: SkillWindowCatalog, file: string): SkillWindowCatalog {
  const sprite = boardImage(file)
  const job = { ...catalog.job, sprite }

  return { ...catalog, marks, job }
}

const oathSet = oathCatalogFixture.characterDetail.sets[0]
const optionIcons = ['oath-9.png', 'oath-10.png', 'oath-11.png']
const skillHandlers = skillWindowHandlers([
  skillCatalog(storySkillWindowCatalog, 'skills-priest.png'),
  skillCatalog(storyBuffSkillWindowCatalog, 'web2811/skills-archer.png')
])

const setIcon = boardImage('web2811/oath-set.png')
const options = oathSet.options.map((option, index) => {
  const icon = boardImage(`web2811/${optionIcons[index]}`)

  return { ...option, icon }
})

const dragonIcon = boardImage('d3308fecafdc.webp')
const mistIcon = boardImage('web2811/oath-mist.webp')

export const catalogHandlers = [
  ...skillHandlers,
  oathCatalogHandlers.catalog({
    ...oathCatalogFixture.characterDetail,
    sets: [{ ...oathSet, icon: setIcon, options }],
    items: [
      { name: '세계를 태우는 용투 서약', rarity: '태초', icon: dragonIcon },
      { name: '영겁의 안개 서약', rarity: '에픽', icon: mistIcon }
    ]
  })
]

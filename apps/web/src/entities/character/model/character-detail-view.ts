import { z } from 'zod'
import { apiCharacterCardSchema, characterIdentitySchema } from './character-summary'

// API는 Neople의 시즌별 중첩 옵션을 고정 schema로 막지 않으므로, 상세 화면은 칸이 없거나 형태가 달라도 빈 값으로 읽는다.
const text = z.string().nullable().catch(null)
const count = z.number().nullable().catch(null)
const statValue = z.union([z.number(), z.string()]).nullable().catch(null)

function list<Item extends z.ZodType>(item: Item) {
  return z.array(item).catch([])
}

function section<Shape extends z.ZodRawShape>(shape: Shape) {
  return z.object(shape).nullable().catch(null)
}

// API가 직접 만드는 묶음은 늘 객체로 오므로, 통째로 없으면 null 대신 안쪽 칸이 모두 빈 값인 묶음으로 둔다.
function group<Shape extends z.ZodRawShape>(shape: Shape) {
  const schema = z.object(shape)

  return schema.catch(() => schema.parse({}))
}

const namedStat = z.object({ name: text, value: statValue })
const keyedStat = z.object({ key: text, value: statValue })
const setPoint = section({ current: count, min: count, max: count })
const itemShape = { itemId: text, itemName: text, itemRarity: text }

const equipmentItem = z.object({
  slotId: text,
  slotName: text,
  ...itemShape,
  itemTypeDetail: text,
  setItemId: text,
  itemAvailableLevel: count,
  reinforce: count,
  amplificationName: text,
  refine: count,
  tune: list(z.object({ level: count, setPoint: count })),
  enchant: section({
    status: list(namedStat),
    reinforceSkill: list(z.object({ skills: list(z.object({ name: text, value: count })) }))
  }),
  potency: section({ value: statValue }),
  exaltedInfo: section({}),
  weaponRelease: section({ value: count })
})

const setItem = z.object({
  setItemId: text,
  setItemName: text,
  setItemRarityName: text,
  active: section({
    setPoint,
    status: list(namedStat)
  })
})

const avatarItem = z.object({
  slotId: text,
  slotName: text,
  ...itemShape,
  optionAbility: text,
  emblems: list(z.object({ slotNo: count, slotColor: text, ...itemShape })),
  clone: section({
    itemId: text,
    itemName: text,
    itemDetail: section({ data: section({ itemRarity: text }) }).optional()
  })
})

const skill = z.object({ skillId: text, name: text, level: count, requiredLevel: count })
const skillUpgrade = z.object({ skillId: text, type: count })
const SKILL_SECTIONS = ['active', 'passive', 'evolution', 'enhancement'] as const
const skillStyle = section({
  active: z.array(skill).nullable().catch(null),
  passive: z.array(skill).nullable().catch(null),
  evolution: z.array(skillUpgrade).nullable().catch(null),
  enhancement: z.array(skillUpgrade).nullable().catch(null),
  chain: section({ resetTime: count, skills: list(text) })
}).transform((style) => {
  if (style === null) {
    return null
  }

  // 상세 화면은 빈 배열을 쓰지만 스킬 비교에서는 누락을 선택 해제로 볼 수 없다.
  const missingSections = SKILL_SECTIONS.filter((key) => style[key] === null)
  const active = style.active ?? []
  const passive = style.passive ?? []
  const evolution = style.evolution ?? []
  const enhancement = style.enhancement ?? []

  return {
    active,
    passive,
    evolution,
    enhancement,
    chain: style.chain,
    ...(missingSections.length > 0 ? { missingSections } : {})
  }
})

const skillBonus = list(
  z.object({
    jobId: text,
    jobName: text,
    skills: list(z.object({ skillId: text, name: text, value: statValue })),
    levelRange: list(z.object({ minLevel: count, maxLevel: count, value: statValue }))
  })
)
const buffItem = {
  itemDetail: section({
    status: text,
    data: section({ itemReinforceSkill: skillBonus })
  }).optional(),
  enchant: section({ reinforceSkill: skillBonus }).optional()
}

const buffSkillInfo = section({
  maxLevel: count.optional(),
  skillId: text,
  name: text,
  option: section({ level: count, maxLevel: count.optional(), desc: text, values: list(text) })
})

const crit = section({ physical: count, magical: count })
const speed = section({ value: z.number(), normal: count, awakening: count })
const combat = section({
  crit,
  cooldown: section({
    value: z.number(),
    reduction: count,
    recovery: count,
    purify: count,
    corrupt: count
  }),
  speeds: z.object({ attack: speed, casting: speed, move: speed })
})
const damageGain = section({ solo: count, party: count })
const efficiency = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('dealer'),
    mainStat: text,
    dungeonElement: count,
    mainStatGain: damageGain,
    attackGain: damageGain,
    elementDamage: count.optional(),
    elementGains: z.array(z.number()).min(1).max(1000).nullable().catch(null).optional()
  }),
  z.object({
    role: z.literal('buffer'),
    mainStat: text,
    buffScoreGain: count,
    buffScoreDelta: z.int().nullable().catch(null).optional()
  })
])

export const characterDetailViewSchema = z.object({
  character: characterIdentitySchema.extend({
    characterName: text,
    serverName: text,
    level: count,
    jobId: text,
    jobGrowId: text,
    jobName: text,
    jobGrowName: text,
    fame: count,
    adventureName: text,
    guildId: text,
    guildName: text
  }),
  freshness: z.object({ lastSuccessfulFetchAt: z.iso.datetime() }),
  card: apiCharacterCardSchema.nullable().catch(null),
  equipment: group({ equipment: list(equipmentItem), setItemInfo: list(setItem) }),
  creature: section({
    ...itemShape,
    artifact: list(z.object({ slotColor: text, ...itemShape }))
  }),
  avatar: list(avatarItem),
  mistAssimilation: section({ level: count, expRate: text, status: list(namedStat) }),
  oath: section({
    info: section({
      ...itemShape,
      setPoint: count,
      oathUpgrade: section({
        status: list(keyedStat),
        options: list(z.object({ stepName: text, optionName: text, status: list(keyedStat) }))
      })
    }),
    crystal: list(
      z.object({ slotNo: count, ...itemShape, tune: section({ level: count, setPoint: count }) })
    ),
    blessing: section({ status: list(keyedStat) }),
    setInfo: section({
      setId: count,
      setName: text,
      setOptionName: text,
      setRarityName: text,
      active: section({ setPoint, status: list(keyedStat) })
    })
  }),
  skillStyle: section({
    hash: text,
    style: skillStyle
  }),
  buff: group({
    equipment: section({
      skillInfo: buffSkillInfo,
      equipment: list(equipmentItem.extend(buffItem))
    }),
    avatar: section({ skillInfo: buffSkillInfo, avatar: list(avatarItem) }),
    creature: section({
      skillInfo: buffSkillInfo,
      creature: list(z.object({ ...itemShape, ...buffItem }))
    })
  }),
  statusAnalysis: section({
    dungeonCrit: crit,
    combat: combat.optional(),
    solo: combat.optional(),
    element: section({
      names: z
        .array(z.enum(['화', '수', '명', '암']))
        .min(1)
        .max(4),
      value: z.number()
    }).optional(),
    efficiency: efficiency.nullable().catch(null)
  }).optional(),
  status: group({
    status: list(namedStat),
    buff: list(z.object({ name: text, level: count, status: list(namedStat) }))
  })
})

export type CharacterDetailView = z.infer<typeof characterDetailViewSchema>

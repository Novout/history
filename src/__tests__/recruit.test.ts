import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { EMPIRE_RECRUIT_SHARE, useRecruit } from '../use/recruit'
import { usePlayer } from '../use/player'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map: the human's city at (2,2) makes 3 production a round
// (terrain 1 + city 1 + town hall 1)
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const order = (units: Partial<Record<string, number>>) => ({
  spearman: 0,
  archer: 0,
  catapult: 0,
  dragon: 0,
  wall: 0,
  barrier: 0,
  ...units,
})

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], {
    owner: 'Player 1',
    resources: makeResources({ production: 1 }),
    city: makeCity({
      resources: makeResources({ production: 1 }),
    }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', militaryCapability: 20 })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  me.resources.food = 100
  me.resources.production = 100
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('time to recruit', () => {
  it('comes from the city production', () => {
    const recruit = useRecruit()

    expect(recruit.getCityProduction(at(2, 2))).toBe(3)

    me.resources.multipliers.production = 2
    expect(recruit.getCityProduction(at(2, 2))).toBe(6)
  })

  it('needs the production cost of the units', () => {
    // spearman 3, archer 4 production
    expect(
      useRecruit().getRequiredProduction(order({ spearman: 2, archer: 1 }))
    ).toBe(10)
  })

  it('takes more rounds for bigger orders', () => {
    const recruit = useRecruit()

    expect(recruit.getRecruitRounds(at(2, 2), order({ spearman: 1 }))).toBe(1)
    expect(
      recruit.getRecruitRounds(at(2, 2), order({ spearman: 2, archer: 1 }))
    ).toBe(4)
    // a catapult alone costs 10 production
    expect(recruit.getRecruitRounds(at(2, 2), order({ catapult: 1 }))).toBe(4)
  })

  it('is shorter in a city with more production', () => {
    at(2, 2).city!.structure.townHall = 4

    // 1 + 1 + 4 = 6 production a round
    expect(
      useRecruit().getRecruitRounds(at(2, 2), order({ spearman: 2, archer: 1 }))
    ).toBe(2)
  })
})

describe('ordering', () => {
  it('pays now and trains the units later', () => {
    expect(APP().recruitUnits(me, at(2, 2), order({ spearman: 2 }))).toBe(true)

    expect(me.resources.food).toBe(100 - 6)
    expect(me.resources.production).toBe(100 - 6)
    expect(at(2, 2).units).toBeUndefined()

    const queued = useRecruit().getCityOrder(at(2, 2).id)
    expect(queued).toMatchObject({ owner: me.name, required: 6, progress: 0 })
  })

  it('allows one order per city at a time', () => {
    const recruit = useRecruit()
    APP().recruitUnits(me, at(2, 2), order({ spearman: 2 }))

    expect(APP().recruitUnits(me, at(2, 2), order({ archer: 1 }))).toBe(false)
    expect(APP().recruitQueue).toHaveLength(1)
    expect(useToast().error).toHaveBeenCalledWith(
      'Esta cidade já está recrutando tropas!'
    )

    // once the units are ready the city can recruit again
    recruit.runRecruitment()
    recruit.runRecruitment()
    expect(APP().recruitUnits(me, at(2, 2), order({ archer: 1 }))).toBe(true)
  })

  it('counts units in training against the military capacity', () => {
    me.militaryCapability = 0
    // the city's academy gives 6 capacity
    APP().recruitUnits(me, at(2, 2), order({ spearman: 5 }))

    // a second city without a military academy: capacity stays 6
    const other = at(4, 4)
    Object.assign(other, {
      owner: me.name,
      city: makeCity({
        structure: { townHall: 1, wall: 0, militaryAcademy: 0 },
      }),
    })

    expect(APP().recruitUnits(me, other, order({ spearman: 2 }))).toBe(false)
    expect(useRecruit().getQueuedUnits(me)).toEqual({ count: 5, weight: 5 })
  })

  it('needs an own city', () => {
    at(2, 1).owner = me.name

    expect(APP().recruitUnits(me, at(2, 1), order({ spearman: 1 }))).toBe(false)
    expect(APP().recruitUnits(ia, at(2, 2), order({ spearman: 1 }))).toBe(false)
  })

  it('refuses an empty order or missing resources', () => {
    expect(APP().recruitUnits(me, at(2, 2), order({}))).toBe(false)

    me.resources.food = 0
    expect(APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))).toBe(false)
    expect(APP().recruitQueue).toEqual([])
  })
})

describe('each round', () => {
  it('moves the order forward by the city production and the empire share', () => {
    const recruit = useRecruit()
    APP().recruitUnits(me, at(2, 2), order({ spearman: 2, archer: 1 }))
    const queued = recruit.getCityOrder(at(2, 2).id)!

    expect(recruit.getRoundsLeft(queued)).toBe(4)

    recruit.runRecruitment()

    // the city's 3 + 10% of the empire's 3 production a round
    expect(queued.progress).toBeCloseTo(3.3)
    expect(recruit.getProgress(queued)).toBeCloseTo(0.33)
    expect(recruit.getRoundsLeft(queued)).toBe(3)
  })

  it('sends the units to a new squad in the city when done', () => {
    const recruit = useRecruit()
    APP().recruitUnits(me, at(2, 2), order({ spearman: 2, archer: 1 }))

    for (let i = 0; i < 3; i++) recruit.runRecruitment()
    expect(at(2, 2).units).toBeUndefined()

    recruit.runRecruitment()

    expect(at(2, 2).units?.owner).toBe(me.name)
    expect(at(2, 2).units?.spearman.count).toBe(2)
    expect(at(2, 2).units?.archer.count).toBe(1)
    expect(APP().recruitQueue).toEqual([])
    expect(useToast().success).toHaveBeenCalledWith(
      'Tropas recrutadas em Capital!'
    )
  })

  it('adds the units to the squad already in the city', () => {
    at(2, 2).units = makeUnits(me.name, { spearman: 4 })
    APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))

    useRecruit().runRecruitment()

    expect(at(2, 2).units?.spearman.count).toBe(5)
  })

  it('waits while another player squad holds the city', () => {
    APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))
    at(2, 2).units = makeUnits(ia.name, { spearman: 1 })

    useRecruit().runRecruitment()

    expect(at(2, 2).units?.owner).toBe(ia.name)
    expect(APP().recruitQueue).toHaveLength(1)

    at(2, 2).units = undefined
    useRecruit().runRecruitment()

    expect(at(2, 2).units?.owner).toBe(me.name)
  })

  it('loses the order when the city changes hands', () => {
    APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))
    at(2, 2).owner = ia.name

    useRecruit().runRecruitment()

    expect(APP().recruitQueue).toEqual([])
    expect(usePlayer().getAllUnitsCount(me)).toBe(0)
  })
})

describe('empire production in recruitment', () => {
  // a second city at (4,4) and a rich province: the empire makes 3 + 3 + 24
  beforeEach(() => {
    Object.assign(at(4, 4), {
      owner: me.name,
      resources: makeResources({ production: 1 }),
      city: makeCity({ resources: makeResources({ production: 1 }) }),
    })
    Object.assign(at(0, 0), {
      owner: me.name,
      type: 'forest',
      structure: 'lumber',
      resources: makeResources({ production: 22 }),
    })
  })

  it('adds a low share of the empire production to the city', () => {
    const recruit = useRecruit()
    const empire = usePlayer().getProduction(me)

    expect(empire).toBe(30)
    // planning a first order: 3 of the city + 10% of 30
    expect(
      recruit.getRecruitProduction(at(2, 2), { planning: true })
    ).toBeCloseTo(3 + empire * EMPIRE_RECRUIT_SHARE)
  })

  it('keeps recruiting a matter of rounds, not instant', () => {
    const recruit = useRecruit()

    // 2 spearmen and an archer need 10 production: 3 + 3 a round
    expect(
      recruit.getRecruitRounds(at(2, 2), order({ spearman: 2, archer: 1 }))
    ).toBe(2)
    expect(EMPIRE_RECRUIT_SHARE).toBeLessThanOrEqual(0.1)
  })

  it('splits the empire share among the orders', () => {
    const recruit = useRecruit()
    APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))
    APP().recruitUnits(me, at(4, 4), order({ spearman: 1 }))

    // 10% of 30 = 3, half for each city
    expect(recruit.getRecruitProduction(at(2, 2))).toBeCloseTo(3 + 1.5)
    expect(recruit.getRecruitProduction(at(4, 4))).toBeCloseTo(3 + 1.5)

    // planning a third order elsewhere would split it in three
    expect(recruit.getEmpireBonus(me, 3)).toBeCloseTo(1)
  })

  it('gives nothing when the empire makes no production', () => {
    const recruit = useRecruit()
    // no income, and an army whose upkeep costs production
    me.resources.multipliers.production = 0
    at(1, 1).units = makeUnits(me.name, { catapult: 10 })

    expect(usePlayer().getProduction(me)).toBeLessThan(0)
    expect(recruit.getEmpireBonus(me, 1)).toBe(0)
  })
})

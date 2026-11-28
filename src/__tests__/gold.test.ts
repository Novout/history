import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useIA } from '../use/ia'
import { useRecruit } from '../use/recruit'
import { HistoryPlayer } from '../types/player'
import TRADE_DEFINE from '../defines/trade.json'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed plains at (3,2); IA 1
// has a city at (5,5). Every city makes 3 production a round.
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
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  const city = () =>
    makeCity({ resources: makeResources({ production: 1, food: 1 }) })
  Object.assign(grid[2 * 6 + 2], {
    owner: 'Player 1',
    resources: makeResources({ production: 1 }),
    city: city(),
  })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Player 1',
    resources: makeResources({ food: 1 }),
  })
  Object.assign(grid[5 * 6 + 5], {
    owner: 'IA 1',
    resources: makeResources({ production: 1 }),
    city: city(),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', militaryCapability: 20 })
  store.IA = [
    makePlayer({ name: 'IA 1', isIA: 'default', militaryCapability: 20 }),
  ]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  me.resources.food = 100
  me.resources.production = 100
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('gold from trade routes', () => {
  beforeEach(() => {
    me.players.known.push(ia.name)
    ia.players.known.push(me.name)
    APP().tradeRoutes = [
      {
        from: at(2, 2).id,
        to: at(5, 5).id,
        fromOwner: me.name,
        toOwner: ia.name,
        createdRound: 1,
      },
    ]
  })

  it('pays both ends of a route, the sender a bit more', () => {
    const gold = useGold()
    const base = GOLD_DEFINE.basePerRound

    expect(gold.getGoldIncome(me)).toBe(base + TRADE_DEFINE.origin.gold)
    expect(gold.getGoldIncome(ia)).toBe(base + TRADE_DEFINE.destination.gold)
    expect(TRADE_DEFINE.origin.gold).toBeGreaterThan(0)
    expect(TRADE_DEFINE.destination.gold).toBeGreaterThan(0)
  })

  it('stops when the route ends, leaving the base', () => {
    at(5, 5).city = undefined

    expect(useGold().getGoldIncome(me)).toBe(GOLD_DEFINE.basePerRound)
    expect(useGold().getGoldIncome(ia)).toBe(GOLD_DEFINE.basePerRound)
  })
})

describe('building upkeep', () => {
  it('costs 1 gold a round for every building', () => {
    expect(GOLD_DEFINE.structureUpkeep).toBe(1)
    expect(useGold().getGoldIncome(me)).toBe(GOLD_DEFINE.basePerRound)

    at(3, 2).structure = 'farm'
    expect(useGold().getStructureUpkeep(me)).toBe(1)
    expect(useGold().getGoldIncome(me)).toBe(GOLD_DEFINE.basePerRound - 1)
  })

  it("counts only the player's own buildings", () => {
    at(3, 2).structure = 'farm'
    at(4, 5).owner = ia.name
    at(4, 5).structure = 'farm'

    expect(useGold().getStructureUpkeep(me)).toBe(1)
    expect(useGold().getStructureUpkeep(ia)).toBe(1)
  })

  it('may make the gold income negative', () => {
    ;[at(3, 2), at(0, 0), at(1, 0), at(2, 0), at(3, 0)].forEach((t) => {
      t.owner = me.name
      t.structure = 'farm'
    })

    expect(useGold().getGoldIncome(me)).toBe(GOLD_DEFINE.basePerRound - 5)
  })

  it('adds the income to the stock each round, never below 0', () => {
    me.gold = 10
    useGold().collectGold(me)
    expect(me.gold).toBe(10 + GOLD_DEFINE.basePerRound)
    ;[at(3, 2), at(0, 0), at(1, 0), at(2, 0), at(3, 0)].forEach((t) => {
      t.owner = me.name
      t.structure = 'farm'
    })

    me.gold = 1
    useGold().collectGold(me)
    // 1 + 3 - 5 would be -1: there is no debt
    expect(me.gold).toBe(0)
  })
})

describe('base gold', () => {
  it('gives every empire 3 gold a round, routes or not', () => {
    expect(GOLD_DEFINE.basePerRound).toBe(3)
    expect(useGold().getGoldIncome(me)).toBe(3)
    expect(useGold().getGoldIncome(ia)).toBe(3)
  })

  it('gives nothing to barbarians or fallen empires', () => {
    const barbarian = makePlayer({ name: 'Bárbaros 1', isBarbarian: true })
    ia.isAlive = false

    expect(useGold().getGoldIncome(barbarian)).toBe(0)
    expect(useGold().getGoldIncome(ia)).toBe(0)
  })
})

describe('rushing a recruit order', () => {
  // 2 spearmen and an archer: 10 production, 3.3 a round
  const place = () => {
    APP().recruitUnits(me, at(2, 2), order({ spearman: 2, archer: 1 }))

    return useRecruit().getCityOrder(at(2, 2).id)!
  }

  it('costs the missing production, priced in gold', () => {
    const queued = place()
    useRecruit().runRecruitment()

    const missing = queued.required - queued.progress
    expect(useGold().getRushCost(queued)).toBe(
      Math.ceil(missing * GOLD_DEFINE.rushPerProduction)
    )
  })

  it('finishes the training at once and takes the gold', () => {
    const queued = place()
    const cost = useGold().getRushCost(queued)
    me.gold = cost + 5

    expect(useGold().rushOrder(me, queued)).toBe(true)

    expect(me.gold).toBe(5)
    expect(useRecruit().getCityOrder(at(2, 2).id)).toBeUndefined()
    expect(at(2, 2).units?.spearman.count).toBe(2)
    expect(at(2, 2).units?.archer.count).toBe(1)
  })

  it('needs enough gold', () => {
    const queued = place()
    me.gold = useGold().getRushCost(queued) - 1

    expect(useGold().rushOrder(me, queued)).toBe(false)
    expect(useRecruit().getCityOrder(at(2, 2).id)).toBeDefined()
  })

  it('keeps the gold when the units cannot reach the city', () => {
    const queued = place()
    me.gold = 999
    // an enemy squad holds the city
    at(2, 2).units = makeUnits(ia.name, { spearman: 3 })

    expect(useGold().rushOrder(me, queued)).toBe(false)
    expect(me.gold).toBe(999)
    expect(queued.progress).toBe(0)
  })

  it("does not rush another empire's order", () => {
    const queued = place()
    ia.gold = 999

    expect(useGold().rushOrder(ia, queued)).toBe(false)
    expect(ia.gold).toBe(999)
  })
})

describe('buying buildings', () => {
  it('builds with gold instead of food and production', () => {
    const cost = useGold().getStructureGoldCost('farm', me)
    me.gold = cost

    expect(APP().buyStructure(me, 'farm', at(3, 2))).toBe(true)

    expect(at(3, 2).structure).toBe('farm')
    expect(me.gold).toBe(0)
    expect(me.resources.food).toBe(100)
    expect(me.resources.production).toBe(100)
  })

  it('prices a building by its food and production', () => {
    // a farm costs 10 food and 20 production (no nation discount)
    expect(useGold().getStructureGoldCost('farm')).toBe(
      Math.ceil(30 * GOLD_DEFINE.structurePerResource)
    )
  })

  it('needs the technology of the building', () => {
    me.technologies = []
    me.gold = 999

    expect(APP().buyStructure(me, 'farm', at(3, 2))).toBe(false)
    expect(at(3, 2).structure).toBeUndefined()
    expect(me.gold).toBe(999)
  })

  it('follows the building rules: own land, no city, the right terrain', () => {
    me.gold = 999

    expect(APP().buyStructure(me, 'farm', at(4, 4))).toBe(false)
    expect(APP().buyStructure(me, 'farm', at(2, 2))).toBe(false)
    expect(APP().buyStructure(me, 'fishery', at(3, 2))).toBe(false)
    expect(me.gold).toBe(999)
  })

  it('needs enough gold', () => {
    me.gold = useGold().getStructureGoldCost('farm', me) - 1

    expect(APP().buyStructure(me, 'farm', at(3, 2))).toBe(false)
    expect(at(3, 2).structure).toBeUndefined()
  })
})

describe('the IA and gold', () => {
  it('buys buildings it can pay for with gold', () => {
    at(4, 5).owner = ia.name
    at(4, 5).type = 'plain'
    ia.resources.food = 0
    ia.resources.production = 0
    ia.gold = 999

    useIA().spendGold(ia, [])

    expect(at(4, 5).structure).toBe('farm')
    expect(ia.gold).toBeLessThan(999)
  })

  it('rushes the training of a threatened city', () => {
    ia.resources.food = 100
    ia.resources.production = 100
    APP().recruitUnits(ia, at(5, 5), order({ spearman: 2 }))
    ia.gold = 999

    useIA().spendGold(ia, [at(5, 5)])

    expect(useRecruit().getCityOrder(at(5, 5).id)).toBeUndefined()
    expect(at(5, 5).units?.spearman.count).toBe(2)
  })
})

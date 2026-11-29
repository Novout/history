import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { CONSTRUCTION_DEFINE, useConstruction } from '../use/construction'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { usePlayer } from '../use/player'
import { useEvents } from '../use/events'
import { HistoryPlayer } from '../types/player'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed plains at (3,2), (1,2).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'
  grid[2 * 6 + 1].owner = 'Player 1'

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = []
  store.barbarians = []

  me = store.player!
  me.resources.food = 500
  me.resources.production = 500
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** Production per round of the player, as the rounds see it. */
const empire = () => Math.max(0, usePlayer().getProduction(me))

describe('building takes time', () => {
  it('pays at once and leaves a construction, not the building', () => {
    const cost = usePlayer().getStructureCost('farm', me)

    APP().setStructure(me, 'farm', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(at(3, 2).construction).toEqual({
      type: 'farm',
      progress: 0,
      required: cost.production,
    })
    expect(me.resources.production).toBe(500 - cost.production)
    expect(me.resources.food).toBe(500 - cost.food)
  })

  it('stands once the rounds put enough work into it', () => {
    const construction = useConstruction()
    APP().setStructure(me, 'farm', at(3, 2))
    const rounds = construction.getRoundsLeft(at(3, 2))

    for (let i = 1; i < rounds; i++) construction.runConstructions()
    expect(at(3, 2).structure).toBeUndefined()

    construction.runConstructions()
    expect(at(3, 2).structure).toBe('farm')
    expect(at(3, 2).construction).toBeUndefined()
  })

  it('gets a base plus a share of the empire production each round', () => {
    expect(useConstruction().getRate(me)).toBeCloseTo(
      CONSTRUCTION_DEFINE.basePerRound +
        empire() * CONSTRUCTION_DEFINE.empireShare
    )
  })

  it('builds faster with more production', () => {
    const construction = useConstruction()
    const slow = construction.getBuildRounds('altar', me)

    vi.spyOn(usePlayer(), 'getProduction').mockReturnValue(200)

    expect(construction.getRate(me)).toBeGreaterThan(
      CONSTRUCTION_DEFINE.basePerRound
    )
    expect(construction.getBuildRounds('altar', me)).toBeLessThanOrEqual(slow)
  })

  it('splits the empire share among the constructions', () => {
    const construction = useConstruction()
    APP().setStructure(me, 'farm', at(3, 2))
    const one = construction.getRate(me)

    APP().setStructure(me, 'farm', at(1, 2))

    expect(
      construction.getRate(me) - CONSTRUCTION_DEFINE.basePerRound
    ).toBeCloseTo((one - CONSTRUCTION_DEFINE.basePerRound) / 2)
  })

  it('allows one construction at a time on a hex', () => {
    APP().setStructure(me, 'farm', at(3, 2))
    const production = me.resources.production

    APP().setStructure(me, 'farm', at(3, 2))

    expect(me.resources.production).toBe(production)
  })

  it('is lost with the land', () => {
    APP().setStructure(me, 'farm', at(3, 2))
    at(3, 2).owner = undefined

    useConstruction().runConstructions()

    expect(at(3, 2).construction).toBeUndefined()
    expect(at(3, 2).structure).toBeUndefined()
  })

  it('is lost when its owner falls', () => {
    APP().setStructure(me, 'farm', at(3, 2))
    at(2, 2).city = undefined

    useEvents().defeatedPlayer()

    expect(at(3, 2).construction).toBeUndefined()
  })
})

describe('gold', () => {
  it('buys a building finished', () => {
    me.gold = 500

    expect(APP().buyStructure(me, 'farm', at(3, 2))).toBe(true)
    expect(at(3, 2).structure).toBe('farm')
    expect(at(3, 2).construction).toBeUndefined()
  })

  it('finishes a construction for the work it still needs', () => {
    const gold = useGold()
    APP().setStructure(me, 'farm', at(3, 2))
    useConstruction().runConstructions()

    const c = at(3, 2).construction!
    const cost = gold.getConstructionRushCost(at(3, 2))
    expect(cost).toBe(
      Math.ceil((c.required - c.progress) * GOLD_DEFINE.rushPerProduction)
    )

    me.gold = cost
    expect(gold.rushConstruction(me, at(3, 2))).toBe(true)
    expect(me.gold).toBe(0)
    expect(at(3, 2).structure).toBe('farm')
  })

  it('spends nothing without enough gold', () => {
    APP().setStructure(me, 'farm', at(3, 2))
    me.gold = 0

    expect(useGold().rushConstruction(me, at(3, 2))).toBe(false)
    expect(at(3, 2).construction).toBeDefined()
  })
})

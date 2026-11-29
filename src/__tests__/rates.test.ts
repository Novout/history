import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { usePlayer } from '../use/player'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useTrade } from '../use/trade'
import { useRecruit } from '../use/recruit'
import { HistoryRateKey, RATE_KEYS, getRate } from '../use/rates'
import { HistoryPlayer } from '../types/player'
import {
  build,
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) with annexed land around it and a
// squad (its upkeep is not scaled).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const setRate = (key: HistoryRateKey, value: number) =>
  (useOptionsState().game.rates![key] = value)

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
  at(2, 2).units = makeUnits(me.name, { spearman: 4 })
})

describe('game rates', () => {
  it('start at 100% for every quantity', () => {
    RATE_KEYS.forEach((key) => expect(getRate(key)).toBe(1))
  })

  it('count 100% for older saves, which have none', () => {
    useOptionsState().game.rates = undefined

    RATE_KEYS.forEach((key) => expect(getRate(key)).toBe(1))
  })

  it.each(['food', 'production'] as const)(
    'scale what %s comes in, never the upkeep',
    (key) => {
      const player = usePlayer()
      const get = key === 'food' ? player.getFood : player.getProduction
      const upkeep = player.getUnitsMaintenance(me, key)
      const normal = get(me) + upkeep

      setRate(key, 2)
      expect(get(me)).toBeCloseTo(normal * 2 - upkeep)

      setRate(key, 0.5)
      expect(get(me)).toBeCloseTo(normal * 0.5 - upkeep)
    }
  )

  it('scale influence and science', () => {
    const player = usePlayer()
    const influence = player.getInfluence(me)
    const science = player.getScience(me)

    setRate('influence', 2)
    setRate('science', 0.5)

    expect(player.getInfluence(me)).toBeCloseTo(influence * 2)
    expect(player.getScience(me)).toBeCloseTo(science * 0.5)
  })

  it('scale the gold coming in, not the upkeep of buildings', () => {
    build(me, 'farm', at(3, 2))
    const gold = useGold()

    setRate('gold', 2)

    expect(gold.getGoldIncome(me)).toBe(
      GOLD_DEFINE.basePerRound * 2 - GOLD_DEFINE.structureUpkeep
    )
  })

  it('scale the military capacity', () => {
    me.militaryCapability = 10
    const capacity = usePlayer().getMilitaryCapacity(me)

    setRate('militaryCapacity', 2)
    expect(usePlayer().getMilitaryCapacity(me)).toBe(capacity * 2)

    setRate('militaryCapacity', 0.5)
    expect(usePlayer().getMilitaryCapacity(me)).toBe(Math.floor(capacity / 2))
  })

  it('scale the trade route limit, never below 1', () => {
    me.technologies = []
    const limit = useTrade().getRouteLimit(me)

    setRate('tradeRoutes', 2)
    expect(useTrade().getRouteLimit(me)).toBe(limit * 2)

    setRate('tradeRoutes', 0.5)
    expect(useTrade().getRouteLimit(me)).toBe(
      Math.max(1, Math.floor(limit / 2))
    )
  })

  it('scale the production a city puts into recruiting', () => {
    const before = useRecruit().getCityProduction(at(2, 2))

    setRate('production', 2)

    expect(useRecruit().getCityProduction(at(2, 2))).toBe(
      Math.max(1, before * 2)
    )
  })
})

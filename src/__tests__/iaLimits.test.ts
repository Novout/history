import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useIA } from '../use/ia'
import { usePlayer } from '../use/player'
import { useRecruit } from '../use/recruit'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

// 12x8 map. IA 1 has two cities and knows every technology; it is rich, so
// only the military capacity and the training time hold it back. The human
// sits far away.
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 12 + x]

const rich = (p: HistoryPlayer) => {
  p.resources.food = 5000
  p.resources.production = 5000
  p.resources.influence = 5000
  p.resources.science = 5000
}

/** The IA's army and units in training, by weight, against its capacity. */
const load = () => {
  const player = usePlayer()

  return {
    army: player.getAllUnitsCount(ia),
    training: useRecruit().getQueuedUnits(ia).weight,
    capacity: player.getMilitaryCapacity(ia),
  }
}

/** What game.next() does for the IA, round after round. */
const playRound = () => {
  useRecruit().runRecruitment()
  useIA().runTurn(ia)
  useCycleState().round++
}

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(12, 8)
  const city = () =>
    makeCity({ resources: makeResources({ food: 3, production: 3 }) })
  Object.assign(grid[2 * 12 + 2], { owner: 'IA 1', city: city() })
  Object.assign(grid[5 * 12 + 4], { owner: 'IA 1', city: city() })
  Object.assign(grid[7 * 12 + 11], { owner: 'Player 1', city: city() })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  ia = store.IA[0]
  rich(ia)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('IA military capacity', () => {
  it('never trains more than its capacity, counting units in training', () => {
    for (let round = 0; round < 40; round++) {
      rich(ia)
      playRound()

      const { army, training, capacity } = load()
      expect(army + training).toBeLessThanOrEqual(capacity)
    }

    // it did build an army, up to its capacity
    expect(load().army).toBeGreaterThan(0)
  })
})

describe('IA training time', () => {
  it('gets no units in the round it orders them', () => {
    useIA().runTurn(ia)

    // orders placed, nothing on the map yet
    expect(useRecruit().getPlayerOrders(ia).length).toBeGreaterThan(0)
    expect(load().army).toBe(0)
  })

  it('waits the rounds its cities need before the units arrive', () => {
    useIA().runTurn(ia)
    const [order] = useRecruit().getPlayerOrders(ia)
    const rounds = useRecruit().getRoundsLeft(order)

    expect(rounds).toBeGreaterThan(1)

    // one round short: still training
    for (let i = 0; i < rounds - 1; i++) useRecruit().runRecruitment()
    expect(useRecruit().getPlayerOrders(ia)).toContainEqual(order)

    useRecruit().runRecruitment()
    expect(useRecruit().getPlayerOrders(ia)).not.toContainEqual(order)
    expect(load().army).toBeGreaterThan(0)
  })

  it('only rushes training with gold, and only for threatened cities', () => {
    ia.gold = 9999
    useIA().runTurn(ia)

    // no city is threatened: the gold buys no time
    expect(load().army).toBe(0)
    expect(useRecruit().getPlayerOrders(ia).length).toBeGreaterThan(0)
  })
})

describe('the capacity counts heavy units by weight', () => {
  it('refuses an order that only fits when counted by heads', () => {
    const player = usePlayer()
    // a catapult weighs 3: room for 3 means one catapult, not three
    ia.militaryCapability = 0
    const capacity = player.getMilitaryCapacity(ia)
    const room = capacity - load().army

    const order = {
      spearman: 0,
      archer: 0,
      catapult: room,
      dragon: 0,
      wall: 0,
      barrier: 0,
    }

    expect(APP().recruitUnits(ia, at(2, 2), order)).toBe(false)
    expect(useRecruit().getCityOrder(at(2, 2).id)).toBeUndefined()

    order.catapult = Math.floor(room / 3)
    expect(APP().recruitUnits(ia, at(2, 2), order)).toBe(true)
  })
})

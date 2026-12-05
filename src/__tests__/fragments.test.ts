import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useFragments } from '../use/fragments'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) with a squad.
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], {
    owner: 'Player 1',
    city: makeCity(),
    units: makeUnits('Player 1', { spearman: 5 }),
  })

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Player 1' })
  store.player = me
  store.IA = []
  store.barbarians = []
  me.resources.influence = 500
  me.resources.food = 500
  me.annexesThisRound = 0
})

afterEach(() => {
  vi.restoreAllMocks()
})

const stock = () => ({
  ...me.resources,
  gold: me.gold ?? 0,
  spearman: at(3, 2).units?.spearman.count ?? 0,
  archer: at(3, 2).units?.archer.count ?? 0,
})

describe('placing fragments', () => {
  it('scatters some on free land only, never on water', () => {
    const grid = makeGrid(12, 8)
    grid.forEach((t, i) => {
      if (i % 5 === 0) t.type = 'water'
      if (i % 7 === 0) t.owner = 'Someone'
    })

    const placed = useFragments().placeFragments(grid)

    expect(placed.length).toBeGreaterThanOrEqual(2)
    placed.forEach((t) => {
      expect(t.fragment).toBe(true)
      expect(t.type).not.toBe('water')
      expect(t.owner).toBeUndefined()
    })
    expect(grid.filter((t) => t.fragment)).toHaveLength(placed.length)
  })

  it('puts more on bigger maps', () => {
    const small = useFragments().placeFragments(makeGrid(6, 6)).length
    const giant = useFragments().placeFragments(makeGrid(40, 16)).length

    expect(giant).toBeGreaterThan(small)
  })
})

describe('collecting a fragment', () => {
  it('pays a prize and vanishes when a squad steps on it', () => {
    at(3, 2).fragment = true
    const before = stock()

    expect(APP().marchSquad(me, at(2, 2), at(3, 2))).toBe(true)

    expect(at(3, 2).fragment).toBeUndefined()
    const after = stock()
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(before))
  })

  it('pays a prize and vanishes when the hex is annexed', () => {
    at(3, 2).fragment = true
    const before = stock()

    APP().annex(me, at(3, 2))

    expect(at(3, 2).owner).toBe('Player 1')
    expect(at(3, 2).fragment).toBeUndefined()
    // the annex cost is paid, so the prize shows as a gain over it
    const spent = {
      influence: APP().getAnnexCost(me),
      food: APP().getAnnexFoodCost(me),
    }
    expect(
      me.resources.influence !== before.influence - spent.influence ||
        me.resources.food !== before.food - spent.food ||
        (me.gold ?? 0) !== before.gold ||
        me.resources.production !== before.production ||
        me.resources.science !== before.science
    ).toBe(true)
  })

  it('gives each possible prize', () => {
    const seen = new Set<string>()

    for (let i = 0; i < 300; i++) {
      at(3, 2).fragment = true
      const reward = useFragments().collect(me, at(3, 2))
      seen.add(reward!.id)
    }

    // no squad on the hex: units are never drawn
    expect([...seen].sort()).toEqual(
      ['food', 'gold', 'influence', 'production', 'science'].sort()
    )
  })

  it('adds units to a squad standing on it', () => {
    const seen = new Set<string>()

    for (let i = 0; i < 300; i++) {
      at(3, 2).fragment = true
      at(3, 2).units = makeUnits('Player 1', { spearman: 1 })
      seen.add(useFragments().collect(me, at(3, 2))!.id)
    }

    expect(seen.has('spearmen')).toBe(true)
    expect(seen.has('archers')).toBe(true)
  })

  it('does nothing on a hex without one, and barbarians leave it alone', () => {
    expect(useFragments().collect(me, at(3, 2))).toBeUndefined()

    const barbarian = makePlayer({ name: 'Tribe', isBarbarian: true })
    at(4, 2).fragment = true

    expect(useFragments().collect(barbarian, at(4, 2))).toBeUndefined()
    expect(at(4, 2).fragment).toBe(true)
  })

  it('is lost, without a prize, when a city is founded on it', () => {
    at(3, 2).fragment = true
    at(3, 2).owner = 'Player 1'
    me.resources.production = 500
    me.cityLimit = 3
    const before = stock()

    APP().createCity(me, at(3, 2).id, false, 'Nova')

    expect(at(3, 2).fragment).toBeUndefined()
    expect(stock().gold).toBe(before.gold)
  })
})

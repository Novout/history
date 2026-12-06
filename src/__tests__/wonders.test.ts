import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { MAP_SIZES, useOptionsState } from '../store/options'
import { WONDER_SPACING, useWonders } from '../use/wonders'
import { usePlayer } from '../use/player'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useUtils } from '../use/utils'
import { useIA } from '../use/ia'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
  build,
  finishConstructions,
} from './helpers'

// 12x8 map of plains. Player 1 has a city at (2,2); IA 1 at (9,5).
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 12 + x]

const setWonder = (x: number, y: number, id: string, owner?: string) =>
  Object.assign(at(x, y), { wonder: id, isColonizable: false, owner })

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(12, 8)
  Object.assign(grid[2 * 12 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[5 * 12 + 9], { owner: 'IA 1', city: makeCity() })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('placing wonders', () => {
  it('gets more wonders on bigger maps', () => {
    const OPTIONS = useOptionsState()
    const counts = (['small', 'medium', 'large', 'giant'] as const).map(
      (size) => {
        OPTIONS.map.size = size
        return useWonders().getWonderCount()
      }
    )

    expect(counts).toEqual([1, 2, 4, 6])
    expect(counts).toEqual([...counts].sort((a, b) => a - b))
  })

  it('places different wonders apart, on free land only', () => {
    for (let run = 0; run < 20; run++) {
      const grid = makeGrid(40, 16)
      // some water to avoid
      grid
        .filter((_, i) => i % 7 === 0)
        .forEach((t) => (t.type = 'water' as HistoryTerrainType))
      grid[5].owner = 'Someone'

      const placed = useWonders().placeWonders(grid, MAP_SIZES.giant.wonders)

      expect(placed).toHaveLength(6)
      expect(new Set(placed.map((t) => t.wonder)).size).toBe(6)
      placed.forEach((t) => {
        expect(t.type).not.toBe('water')
        expect(t.owner).toBeUndefined()
        expect(t.isColonizable).toBe(false)
      })
      placed.forEach((a) =>
        placed
          .filter((b) => b !== a)
          .forEach((b) =>
            expect(useUtils().getHexDistance(a, b)).toBeGreaterThanOrEqual(
              WONDER_SPACING
            )
          )
      )
    }
  })

  it('never puts more wonders than there are', () => {
    const placed = useWonders().placeWonders(makeGrid(40, 16), 99)

    expect(placed).toHaveLength(useWonders().getWonders().length)
  })

  it('keeps players from starting on a wonder', () => {
    APP().terrain.forEach((t) => {
      if (!t.owner) setWonder(t.x, t.y, 'oracle')
    })
    at(0, 0).wonder = undefined
    at(0, 0).isColonizable = true

    expect(useUtils().getSpawnTerrainID()).toBe(at(0, 0).id)
  })
})

describe('wonder bonuses', () => {
  it('pays nothing to whoever does not own it', () => {
    setWonder(4, 4, 'hanging_gardens')

    expect(useWonders().getWonderBonus(me, 'food')).toBe(0)
  })

  it('adds food to its owner every round', () => {
    const before = usePlayer().getFood(me)
    setWonder(3, 2, 'hanging_gardens', me.name)

    expect(useWonders().getWonderBonus(me, 'food')).toBe(5)
    expect(usePlayer().getFood(me)).toBe(before + 5)
  })

  it('pays every kind of bonus: production, science, influence, gold', () => {
    const player = usePlayer()
    const before = {
      production: player.getProduction(me),
      science: player.getScience(me),
      influence: player.getInfluence(me),
      gold: useGold().getGoldIncome(me),
    }

    setWonder(3, 2, 'great_forge', me.name)
    setWonder(6, 2, 'great_library', me.name)
    setWonder(0, 6, 'oracle', me.name)
    setWonder(6, 6, 'kings_mine', me.name)

    expect(player.getProduction(me)).toBe(before.production + 5)
    expect(player.getScience(me)).toBe(before.science + 4)
    expect(player.getInfluence(me)).toBe(before.influence + 3)
    expect(useGold().getGoldIncome(me)).toBe(GOLD_DEFINE.basePerRound + 4)
  })

  it('sums wonders with two bonuses', () => {
    setWonder(3, 2, 'colossus', me.name)

    expect(useWonders().getWonderBonus(me, 'gold')).toBe(2)
    expect(useWonders().getWonderBonus(me, 'food')).toBe(2)
  })

  it('goes with the hex when it changes hands', () => {
    setWonder(3, 2, 'great_forge', me.name)

    APP().setTerrainOwner(ia, at(3, 2).id)

    expect(useWonders().getWonderBonus(me, 'production')).toBe(0)
    expect(useWonders().getWonderBonus(ia, 'production')).toBe(5)
  })
})

describe('wonder hexes', () => {
  it('can be annexed', () => {
    setWonder(3, 2, 'oracle')
    me.resources.influence = 100
    me.resources.food = 100

    APP().annex(me, at(3, 2))

    expect(at(3, 2).owner).toBe(me.name)
    expect(useWonders().getOwnedWonders(me)).toHaveLength(1)
  })

  it('hold no city and no building', () => {
    setWonder(3, 2, 'oracle', me.name)
    me.resources.food = 500
    me.resources.production = 500
    at(3, 2).resources = makeResources({ food: 1 })

    APP().createCity(me, at(3, 2).id)
    build(me, 'farm', at(3, 2))

    expect(at(3, 2).city).toBeUndefined()
    expect(at(3, 2).structure).toBeUndefined()
  })

  it('are what the IA annexes first', () => {
    setWonder(8, 5, 'great_library')
    ia.resources.influence = 100
    ia.resources.food = 100

    useIA().annexTerritory(ia)

    expect(at(8, 5).owner).toBe(ia.name)
  })
})

describe('wonder level option', () => {
  const countFor = (
    size: 'small' | 'medium' | 'large' | 'giant',
    wonders?: 'few' | 'normal' | 'many'
  ) => {
    useOptionsState().map.size = size
    useOptionsState().map.wonders = wonders

    return useWonders().getWonderCount()
  }

  it('gives half as many with Menos and twice with Mais, per size', () => {
    ;(['small', 'medium', 'large', 'giant'] as const).forEach((size) => {
      const normal = countFor(size, 'normal')

      expect(countFor(size, 'few')).toBe(Math.floor(normal / 2))
      expect(countFor(size, 'many')).toBe(
        Math.min(useWonders().getWonders().length, normal * 2)
      )
      expect(countFor(size, 'many')).toBeGreaterThanOrEqual(normal)
    })
  })

  it('counts as normal for an older save, and never passes the wonders there are', () => {
    expect(countFor('medium', undefined)).toBe(countFor('medium', 'normal'))
    expect(countFor('giant', 'many')).toBe(useWonders().getWonders().length)
  })

  it('places that many on a new map', () => {
    const grid = makeGrid(40, 16)

    useOptionsState().map.size = 'large'
    useOptionsState().map.wonders = 'many'

    expect(useWonders().placeWonders(grid)).toHaveLength(8)
  })
})

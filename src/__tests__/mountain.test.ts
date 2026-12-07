import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { useDefines } from '../use/defines'
import { useUtils } from '../use/utils'
import { useFragments } from '../use/fragments'
import { useMap } from '../use/map'
import { useMarvels } from '../use/marvels'
import { usePlayer } from '../use/player'
import { useWonders } from '../use/wonders'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city with a squad at (2,2); (3,2) is a mountain.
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
  const define = useDefines().getTerrainDefine('mountain')
  Object.assign(grid[2 * 6 + 3], {
    type: 'mountain',
    isAccessible: define.isAccessible,
    isAttachable: define.isAttachable,
    isColonizable: define.isColonizable,
    resources: { ...define.resources[0] },
  })

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Player 1' })
  store.player = me
  store.IA = []
  store.barbarians = []
  me.resources.influence = 999
  me.resources.food = 999
  me.resources.production = 999
  me.cityLimit = 5
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Montanha', () => {
  it('yields nothing', () => {
    expect(useDefines().getTerrainDefine('mountain').resources).toEqual([
      { production: 0, food: 0, influence: 0, science: 0 },
    ])
  })

  it('lets no squad in, even with Navegação', () => {
    expect(usePlayer().canEnter(me, at(3, 2))).toBe(false)
    expect(APP().marchSquad(me, at(2, 2), at(3, 2))).toBe(false)
    expect(at(3, 2).units).toBeUndefined()
  })

  it('cannot be annexed', () => {
    APP().annex(me, at(3, 2))

    expect(at(3, 2).owner).toBeUndefined()
  })

  it('takes no city, building or marvel', () => {
    // even if it somehow had an owner
    at(3, 2).owner = 'Player 1'

    APP().createCity(me, at(3, 2).id, false, 'Pico')
    APP().setStructure(me, 'altar', at(3, 2))
    APP().buyStructure(me, 'academy', at(3, 2))

    expect(at(3, 2).city).toBeUndefined()
    expect(at(3, 2).construction).toBeUndefined()
    expect(at(3, 2).structure).toBeUndefined()
    expect(
      useMarvels()
        .getMarvels()
        .some((m) => m.terrain.includes('mountain'))
    ).toBe(false)
  })

  it('holds no wonder or fragment', () => {
    APP().terrain.forEach((t) => {
      Object.assign(t, { type: 'mountain', isAccessible: false })
      t.isAttachable = false
      t.owner = undefined
      t.city = undefined
    })

    expect(useWonders().placeWonders(APP().terrain, 4)).toHaveLength(0)
    expect(useFragments().placeFragments(APP().terrain)).toHaveLength(0)
  })
})

describe('mountains on the maps', () => {
  const share = (type: 'pangea' | 'continents' | 'archipelago') => {
    useOptionsState().map.type = type
    useOptionsState().map.size = 'medium'

    let count = 0

    for (let i = 0; i < 4000; i++)
      if (useMap().generateType({ x: i % 12, y: 4 }) === 'mountain') count++

    return count / 4000
  }

  it('raises a few on pangea and continents, none on archipelagos', () => {
    ;(['pangea', 'continents'] as const).forEach((type) => {
      expect(share(type)).toBeGreaterThan(0.02)
      expect(share(type)).toBeLessThan(0.1)
    })
    expect(share('archipelago')).toBe(0)
  })

  it('has some on the Mapa-Mundi', () => {
    useOptionsState().map.type = 'world'

    const types = Array.from({ length: 16 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) => useMap().generateType({ x, y }))
    ).flat()

    expect(types.filter((t) => t === 'mountain')).toHaveLength(4)
  })
})

describe('nobody starts on a mountain', () => {
  const reset = () =>
    APP().terrain.forEach((t) => {
      t.owner = undefined
      t.city = undefined
      t.units = undefined
    })

  it('never picks one, even if the data said it could hold a city', () => {
    reset()
    // every hex a mountain flagged colonizable, but one plain
    APP().terrain.forEach((t) =>
      Object.assign(t, { type: 'mountain', isColonizable: true })
    )
    at(4, 4).type = 'plain'

    for (let i = 0; i < 50; i++)
      expect(useUtils().getSpawnTerrainID()).toBe(at(4, 4).id)

    // not even for a start terrain asked as mountain
    expect(useUtils().getSpawnTerrainID('mountain')).toBe(at(4, 4).id)
  })

  it('places human, IA and barbarians off the mountains', () => {
    vi.spyOn(APP(), 'setBarbarianPlayer')

    for (let round = 0; round < 20; round++) {
      reset()
      APP().terrain.forEach((t, i) =>
        Object.assign(t, {
          type: i % 2 ? 'mountain' : 'plain',
          isColonizable: i % 2 === 0,
        })
      )
      APP().IA = []
      APP().barbarians = []

      APP().setNewPlayer(makePlayer({ name: 'Player 1' }))
      APP().setNewPlayer(makePlayer({ name: 'IA 1', isIA: 'default' }))

      APP()
        .terrain.filter((t) => t.owner)
        .forEach((t) => expect(t.type).toBe('plain'))
    }
  })

  it('founds no capital on one either', () => {
    reset()
    at(3, 2).owner = 'Player 1'

    APP().createCity(me, at(3, 2).id, true, 'Pico')

    expect(at(3, 2).city).toBeUndefined()
  })
})

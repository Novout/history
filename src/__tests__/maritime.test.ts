import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useNation } from '../use/nation'
import { useTechnology } from '../use/technology'
import { usePlayer } from '../use/player'
import { useProfile } from '../use/profile'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrain, HistoryTerrainType } from '../types/map'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const setType = (t: HistoryTerrain, type: HistoryTerrainType) => {
  const define = useDefines().getTerrainDefine(type)

  Object.assign(t, {
    type,
    isAccessible: define.isAccessible,
    isColonizable: define.isColonizable,
    isAttachable: define.isAttachable,
    resources: makeResources(),
  })
}

beforeEach(() => {
  // the left half of the map is sea
  const grid = makeGrid(6, 6)
  const store = useTestScene(grid)
  grid.forEach((t) => setType(t, t.x < 3 ? 'water' : 'plain'))
  store.IA = []
  store.barbarians = []
  me = makePlayer({ name: 'Player 1', technologies: [] })
  store.player = me
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Marítima', () => {
  it('has three bonuses and opens at level 20', () => {
    expect(useNation().getNation('maritime')).toMatchObject({
      name: 'Marítima',
    })
    expect(useNation().getNation('maritime')?.bonuses).toHaveLength(3)
    expect(useProfile().isRewardUnlocked('nation', 'maritime')).toBe(false)

    for (let i = 0; i < 200; i++)
      expect(useNation().getRandomNationId()).not.toBe('maritime')
  })

  it('starts with Pesca and Navegação, so its squads can leave the capital', () => {
    useNation().applyNation(me, 'maritime')

    expect(me.technologies).toEqual(['fishing', 'navigation'])
    expect(usePlayer().canEnter(me, at(0, 0))).toBe(true)
  })

  it('can build the Pesqueiro from the start', () => {
    useNation().applyNation(me, 'maritime')

    expect(
      useTechnology().isUnlocked(me, { kind: 'structure', id: 'fishery' })
    ).toBe(true)
  })

  it('still gives the Erudita its single starting technology', () => {
    const scholar = makePlayer({ name: 'Scholar', technologies: [] })

    useNation().applyNation(scholar, 'scholar')

    expect(scholar.technologies).toEqual(['writing'])
  })

  it('is the only nation that colonizes water', () => {
    expect(useNation().canColonizeWater(me)).toBe(false)

    useNation().applyNation(me, 'maritime')
    expect(useNation().canColonizeWater(me)).toBe(true)
    expect(useNation().getStartTerrain(me)).toBe('water')
  })
})

describe('starting on water', () => {
  it('puts the capital on a water hex, with a city on it', () => {
    useNation().applyNation(me, 'maritime')

    APP().setNewPlayer(me)

    const capital = APP().terrain.find((t) => t.city && t.owner === me.name)!
    expect(capital.type).toBe('water')
  })

  it('turns its spawn into water when the map has none', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    APP().terrain.forEach((t) => setType(t, 'plain'))
    useNation().applyNation(me, 'maritime')

    APP().setNewPlayer(me)

    const capital = APP().terrain.find((t) => t.city && t.owner === me.name)!
    expect(capital.type).toBe('water')
  })

  it('leaves every other nation on land', () => {
    useNation().applyNation(me, 'agrarian')

    for (let i = 0; i < 20; i++) {
      const id = APP().terrain.findIndex((t) => t.type === 'plain')
      const other = makePlayer({ name: `Other ${i}` })
      APP().terrain.forEach((t) => (t.owner = undefined))
      APP().terrain.forEach((t) => (t.city = undefined))
      APP().setNewPlayer(other)

      const capital = APP().terrain.find((t) => t.city)!
      expect(capital.type).not.toBe('water')
      expect(id).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('colonizing water', () => {
  beforeEach(() => {
    Object.assign(at(1, 1), { owner: me.name, city: makeCity() })
    at(2, 1).owner = me.name
    me.cityLimit = 3
    me.resources.food = 500
    me.resources.production = 500
  })

  it('lets the nation found a city on its water hexes', () => {
    useNation().applyNation(me, 'maritime')

    APP().createCity(me, at(2, 1).id, false, 'Atlântida')

    expect(at(2, 1).city?.name).toBe('Atlântida')
  })

  it('refuses every other nation', () => {
    useNation().applyNation(me, 'agrarian')

    APP().createCity(me, at(2, 1).id, false, 'Atlântida')

    expect(at(2, 1).city).toBeUndefined()
  })

  it('still founds on land, and respects the city limit', () => {
    useNation().applyNation(me, 'maritime')
    at(3, 1).owner = me.name
    me.cityLimit = 1

    APP().createCity(me, at(3, 1).id, false, 'Terra')
    expect(at(3, 1).city).toBeUndefined()

    me.cityLimit = 2
    APP().createCity(me, at(3, 1).id, false, 'Terra')
    expect(at(3, 1).city?.name).toBe('Terra')
  })
})

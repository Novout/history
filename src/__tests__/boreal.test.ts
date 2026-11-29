import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useNation } from '../use/nation'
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
  useTestScene(makeGrid(6, 6))
  me = makePlayer({ name: 'Player 1' })
  APP().player = me
  APP().IA = []
  APP().barbarians = []
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Boreal', () => {
  it('has three bonuses and opens at level 15', () => {
    expect(useNation().getNation('boreal')).toMatchObject({ name: 'Boreal' })
    expect(useNation().getNation('boreal')?.bonuses).toHaveLength(3)
    expect(useProfile().isRewardUnlocked('nation', 'boreal')).toBe(false)

    for (let i = 0; i < 200; i++)
      expect(useNation().getRandomNationId()).not.toBe('boreal')
  })

  it('takes 15% less damage', () => {
    useNation().applyNation(me, 'boreal')

    expect(useNation().getBonus(me, 'defense')).toBeCloseTo(0.85)
  })
})

describe('starting on snow', () => {
  it('puts the capital on a free snow hex', () => {
    setType(at(4, 0), 'snow')
    setType(at(1, 5), 'snow')
    useNation().applyNation(me, 'boreal')

    APP().setNewPlayer(me)

    const capital = APP().terrain.find((t) => t.city && t.owner === me.name)!
    expect(capital.type).toBe('snow')
  })

  it('turns its spawn into snow when the map has none left', () => {
    // no textures in tests: Pixi warns about the missing assets
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(APP().terrain.some((t) => t.type === 'snow')).toBe(false)
    useNation().applyNation(me, 'boreal')

    APP().setNewPlayer(me)

    const capital = APP().terrain.find((t) => t.city && t.owner === me.name)!
    expect(capital.type).toBe('snow')
    expect(capital.isAccessible).toBe(true)
    // its sprite was drawn anew, in the same place of the scene
    expect(
      (APP().terrainContainer!.children[capital.id] as { id?: number }).id
    ).toBe(capital.id)
  })

  it('leaves the other nations where they spawn', () => {
    ;[at(4, 0), at(1, 5)].forEach((t) => setType(t, 'snow'))
    useNation().applyNation(me, 'agrarian')

    APP().setNewPlayer(me)

    const capital = APP().terrain.find((t) => t.city && t.owner === me.name)!
    expect(capital.type).not.toBe('snow')
  })
})

describe('living off the snow', () => {
  beforeEach(() => {
    setType(at(3, 2), 'snow')
    at(3, 2).owner = me.name
  })

  it('makes each of its snow hexes yield 1 food and 2 production', () => {
    useNation().applyNation(me, 'boreal')
    const player = usePlayer()

    expect(player.getTerritoryYield(me, at(3, 2), 'food')).toBe(1)
    expect(player.getTerritoryYield(me, at(3, 2), 'production')).toBe(2)
    expect(player.getTerritoryYield(me, at(3, 2), 'science')).toBe(0)
  })

  it('gives nothing to other nations on the same snow', () => {
    useNation().applyNation(me, 'agrarian')

    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'food')).toBe(0)
    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'production')).toBe(0)
  })

  it('counts for a city on snow too', () => {
    useNation().applyNation(me, 'boreal')
    at(3, 2).city = makeCity()
    const city = at(3, 2).city!

    expect(usePlayer().getTerritoryYield(me, at(3, 2), 'production')).toBe(
      2 + city.resources.production + city.structure.townHall
    )
  })

  it('shows the player its own yield of a snow hex', () => {
    useNation().applyNation(me, 'boreal')

    expect(useNation().getTerrainResources(me, at(3, 2))).toMatchObject({
      food: 1,
      production: 2,
    })
    expect(
      useNation().getTerrainResources(makePlayer(), at(3, 2))
    ).toMatchObject({ food: 0, production: 0 })
  })
})

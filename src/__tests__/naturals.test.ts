import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useIA } from '../use/ia'
import { useNaturals } from '../use/naturals'
import { usePlayer } from '../use/player'
import { useWonders } from '../use/wonders'
import { HistoryTerrainType } from '../types/map'
import { HistoryPlayer } from '../types/player'
import {
  finishConstructions,
  makeCity,
  makeGrid,
  makePlayer,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and a forest with Oud at (3,2).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Player 1',
    type: 'forest',
    natural: 'oud',
  })

  const store = useTestScene(grid)
  me = makePlayer({ name: 'Player 1' })
  store.player = me
  store.IA = []
  store.barbarians = []
  me.resources.food = 500
  me.resources.production = 500
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('placing natural resources', () => {
  const types: HistoryTerrainType[] = [
    'plain',
    'forest',
    'water',
    'snow',
    'tundra',
    'desert',
    'mountain',
  ]
  const mixed = () => {
    const grid = makeGrid(40, 16)
    grid.forEach((t, i) => (t.type = types[i % types.length]))

    return grid
  }

  it('gives a few hexes one, never snow or mountain, fitting the terrain', () => {
    const grid = mixed()
    const placed = useNaturals().placeNaturals(grid)

    expect(placed.length).toBeGreaterThan(10)
    expect(placed.length).toBeLessThan(grid.length * 0.12)
    placed.forEach((t) => {
      expect(['snow', 'mountain']).not.toContain(t.type)
      expect(useNaturals().getNatural(t.natural)!.terrain).toContain(t.type)
    })
  })

  it('has nothing for snow or mountain, and skips cities and wonders', () => {
    const grid = mixed()
    grid.forEach((t) => {
      if (t.type === 'plain') t.city = makeCity()
      if (t.type === 'forest') t.wonder = 'oracle'
    })

    useNaturals()
      .placeNaturals(grid)
      .forEach((t) => expect(['water', 'tundra', 'desert']).toContain(t.type))

    useNaturals()
      .getNaturals()
      .forEach((n) => {
        expect(n.terrain).not.toContain('snow')
        expect(n.terrain).not.toContain('mountain')
        expect(n.structures.length).toBeGreaterThan(0)
      })
  })

  it('has an icon for every resource', () => {
    const files = Object.keys(
      import.meta.glob('../../public/icons/naturals/*.svg', { query: '?url' })
    )

    useNaturals()
      .getNaturals()
      .forEach((n) =>
        expect(files.some((f) => f.endsWith(`/${n.id}.svg`))).toBe(true)
      )
  })
})

describe('extracting', () => {
  it('pays nothing without the building', () => {
    expect(useNaturals().isExtracted(at(3, 2))).toBe(false)
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(0)
  })

  it('pays once the Madeireira stands on the Oud', () => {
    APP().setStructure(me, 'lumber', at(3, 2))
    // under way: not yet
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(0)

    finishConstructions()

    expect(useNaturals().isExtracted(at(3, 2))).toBe(true)
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(2)
    expect(useNaturals().getNaturalBonus(me, 'influence')).toBe(2)
    expect(useWonders().getWonderBonus(me, 'gold')).toBe(2)
  })

  it('needs one of its own buildings', () => {
    at(3, 2).structure = 'altar'

    expect(useNaturals().isExtracted(at(3, 2))).toBe(false)
  })

  it('is stopped by a city on the hex', () => {
    at(3, 2).structure = 'lumber'
    at(3, 2).city = makeCity()

    expect(useNaturals().isExtracted(at(3, 2))).toBe(false)
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(0)
  })

  it('follows the owner of the hex', () => {
    at(3, 2).structure = 'lumber'
    const other = makePlayer({ name: 'Other' })

    expect(useNaturals().getNaturalBonus(other, 'gold')).toBe(0)
    at(3, 2).owner = 'Other'
    expect(useNaturals().getNaturalBonus(other, 'gold')).toBe(2)
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(0)
  })

  it('counts military capacity from horses', () => {
    const before = usePlayer().getMilitaryCapacity(me)

    Object.assign(at(1, 2), {
      owner: 'Player 1',
      natural: 'horses',
      structure: 'farm',
    })

    expect(usePlayer().getMilitaryCapacity(me)).toBe(before + 4)
  })
})

describe('the IA', () => {
  it('builds what extracts the resource, over the usual building', () => {
    // incense wants an altar, not the farm a plain would get
    Object.assign(at(1, 2), {
      owner: 'Player 1',
      type: 'plain',
      natural: 'papyrus',
    })
    me.resources.food = 5000
    me.resources.production = 5000
    me.gold = 0

    useIA().buildStructures(me, useIA().getPersonality(me))
    finishConstructions()

    expect(['farm', 'academy']).toContain(at(1, 2).structure)
    expect(at(3, 2).structure).toBe('lumber')
  })
})

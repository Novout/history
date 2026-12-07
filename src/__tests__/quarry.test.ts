import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { useDefines } from '../use/defines'
import { STRUCTURE_NAMES } from '../use/construction'
import { useIA } from '../use/ia'
import { useMap } from '../use/map'
import { useNaturals } from '../use/naturals'
import { usePlayer } from '../use/player'
import { useTechnology } from '../use/technology'
import { HistoryPlayer } from '../types/player'
import {
  build,
  finishConstructions,
  makeCity,
  makeGrid,
  makePlayer,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and a stone hex at (3,2).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  const stone = useDefines().getTerrainDefine('stone')
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Player 1',
    type: 'stone',
    isColonizable: false,
    resources: { ...stone.resources[0] },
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

describe('Pedras and the Pedreira', () => {
  it('is annexable land that squads cross, with no city', () => {
    const define = useDefines().getTerrainDefine('stone')

    expect(define.isAccessible).toBe(true)
    expect(define.isAttachable).toBe(true)
    expect(define.isColonizable).toBe(false)
  })

  it('needs Alvenaria', () => {
    expect(
      useTechnology().getRequiredTechnology({
        kind: 'structure',
        id: 'quarry',
      })?.id
    ).toBe('masonry')

    me.technologies = []
    APP().setStructure(me, 'quarry', at(3, 2))
    expect(at(3, 2).construction).toBeUndefined()
  })

  it('goes only on stone, and yields a lot of production', () => {
    APP().setStructure(me, 'quarry', at(1, 2))
    expect(at(1, 2).construction).toBeUndefined()

    const before = usePlayer().getTerritoryYield(me, at(3, 2), 'production')
    build(me, 'quarry', at(3, 2))
    const after = usePlayer().getTerritoryYield(me, at(3, 2), 'production')

    expect(at(3, 2).structure).toBe('quarry')
    expect(after - before).toBeGreaterThanOrEqual(5)
  })

  it('beats the Madeireira on production', () => {
    const lumber = useDefines().getStructureDefine('lumber')
    const quarry = useDefines().getStructureDefine('quarry')

    expect(quarry.resources.production[0]).toBeGreaterThan(
      lumber.resources.production[0]
    )
  })

  it('has its own natural resource, extracted by the Pedreira alone', () => {
    const only = useNaturals()
      .getNaturals()
      .filter((n) => n.terrain.includes('stone'))

    expect(only.map((n) => n.id)).toEqual(['obsidian'])
    expect(only[0].terrain).toEqual(['stone'])
    expect(only[0].structures).toEqual(['quarry'])

    at(3, 2).natural = 'obsidian'
    expect(useNaturals().getNaturalBonus(me, 'production')).toBe(0)

    build(me, 'quarry', at(3, 2))

    expect(useNaturals().getNaturalBonus(me, 'production')).toBe(2)
    expect(useNaturals().getNaturalBonus(me, 'gold')).toBe(2)
    expect(useNaturals().getNaturalBonus(me, 'militaryCapacity')).toBe(3)
  })

  it('is what the IA builds on stone', () => {
    useIA().buildStructures(me, useIA().getPersonality(me))
    finishConstructions()

    expect(at(3, 2).structure).toBe('quarry')
  })

  it('appears on random maps and on the Mapa-Mundi', () => {
    useOptionsState().map.type = 'pangea'
    useOptionsState().map.size = 'medium'

    let count = 0

    for (let i = 0; i < 3000; i++)
      if (useMap().generateType({ x: i % 12, y: 4 }) === 'stone') count++

    expect(count).toBeGreaterThan(60)

    useOptionsState().map.type = 'world'
    const world = Array.from({ length: 16 }, (_, y) =>
      Array.from({ length: 40 }, (_, x) => useMap().generateType({ x, y }))
    ).flat()

    expect(world.filter((t) => t === 'stone')).toHaveLength(5)
  })
})

describe('names in the technology window', () => {
  it('has a Portuguese name for every building a technology unlocks', () => {
    useTechnology()
      .getTechnologies()
      .flatMap((t) => t.unlocks.structures)
      .forEach((s) => {
        expect(STRUCTURE_NAMES[s], s).toBeTruthy()
        expect(STRUCTURE_NAMES[s]).not.toBe(s)
      })
    expect(STRUCTURE_NAMES.quarry).toBe('Pedreira')
  })
})

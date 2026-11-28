import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { useTechnology } from '../use/technology'
import { useGold } from '../use/gold'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed (3,2).
let me: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const setType = (x: number, y: number, type: HistoryTerrainType) => {
  const define = useDefines().getTerrainDefine(type)

  Object.assign(at(x, y), {
    type,
    isAccessible: define.isAccessible,
    isColonizable: define.isColonizable,
    resources: makeResources(),
  })
}

const learnUnity = () => {
  me.resources.science = 100
  useTechnology().research(me, 'writing')
  useTechnology().research(me, 'unity')
}

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = []
  store.barbarians = []

  me = store.player!
  me.resources.food = 100
  me.resources.production = 100
})

describe('Unidade', () => {
  it('needs Escrita and unlocks the Altar', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('unity')).toMatchObject({
      name: 'Unidade',
      requires: ['writing'],
    })
    expect(
      technology.getRequiredTechnology({ kind: 'structure', id: 'altar' })?.id
    ).toBe('unity')
  })
})

describe('Altar', () => {
  it('cannot be built before Unidade', () => {
    APP().setStructure(me, 'altar', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('adds 5 influence per round', () => {
    learnUnity()
    const before = usePlayer().getInfluence(me)

    APP().setStructure(me, 'altar', at(3, 2))

    expect(at(3, 2).structure).toBe('altar')
    expect(usePlayer().getInfluence(me)).toBe(before + 5)
  })

  it('is raised by the influence multiplier', () => {
    learnUnity()
    me.resources.multipliers.influence = 2
    const before = usePlayer().getInfluence(me)

    APP().setStructure(me, 'altar', at(3, 2))

    expect(usePlayer().getInfluence(me)).toBe(before + 10)
  })

  it.each(['plain', 'forest', 'snow', 'tundra'] as const)(
    'is built on %s',
    (type) => {
      learnUnity()
      setType(3, 2, type)

      APP().setStructure(me, 'altar', at(3, 2))

      expect(at(3, 2).structure).toBe('altar')
    }
  )

  it('is not built on water', () => {
    learnUnity()
    setType(3, 2, 'water')

    APP().setStructure(me, 'altar', at(3, 2))
    me.gold = 999
    APP().buyStructure(me, 'altar', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(me.resources.production).toBe(100)
    expect(me.gold).toBe(999)
  })

  it('can be bought with gold', () => {
    learnUnity()
    me.gold = useGold().getStructureGoldCost('altar', me)

    expect(APP().buyStructure(me, 'altar', at(3, 2))).toBe(true)
    expect(at(3, 2).structure).toBe('altar')
  })
})

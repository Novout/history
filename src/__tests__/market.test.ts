import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { useTechnology } from '../use/technology'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useIA } from '../use/ia'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
  build,
  finishConstructions,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed (3,2); IA 1 a city at
// (5,5) with annexed land around it.
let me: HistoryPlayer
let ia: HistoryPlayer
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

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'
  Object.assign(grid[5 * 6 + 5], { owner: 'IA 1', city: makeCity() })
  ;[grid[5 * 6 + 4], grid[4 * 6 + 5], grid[4 * 6 + 4]].forEach(
    (t) => (t.owner = 'IA 1')
  )

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  me.resources.food = 100
  me.resources.production = 100
  me.resources.science = 100
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('technologies', () => {
  it('Cunhagem needs only Lavoura and unlocks the Mercado', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('coinage')).toMatchObject({
      name: 'Cunhagem',
      requires: ['agriculture'],
    })
    expect(
      technology.getRequiredTechnology({ kind: 'structure', id: 'market' })?.id
    ).toBe('coinage')
  })

  it('Logística needs Militarismo and unlocks the Centro Militar', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('logistics')).toMatchObject({
      name: 'Logística',
      requires: ['militarism'],
    })
    expect(
      technology.getRequiredTechnology({
        kind: 'structure',
        id: 'military_center',
      })?.id
    ).toBe('logistics')
  })
})

describe('Mercado', () => {
  it('cannot be built before Cunhagem', () => {
    build(me, 'market', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('makes 5 gold a round, 4 after its own upkeep', () => {
    me.technologies = ['coinage']
    const before = useGold().getGoldIncome(me)

    build(me, 'market', at(3, 2))

    expect(at(3, 2).structure).toBe('market')
    expect(useGold().getStructureGold(me)).toBe(5)
    expect(useGold().getGoldIncome(me)).toBe(
      before + 5 - GOLD_DEFINE.structureUpkeep
    )
  })

  it('is not built on water', () => {
    me.technologies = ['coinage']
    setType(3, 2, 'water')

    build(me, 'market', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })
})

describe('Centro Militar', () => {
  it('cannot be built before Logística', () => {
    build(me, 'military_center', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('adds 8 to the military capacity', () => {
    me.technologies = ['logistics']
    const before = usePlayer().getMilitaryCapacity(me)

    build(me, 'military_center', at(3, 2))

    expect(at(3, 2).structure).toBe('military_center')
    expect(usePlayer().getStructureMilitaryCapacity(at(3, 2))).toBe(8)
    expect(usePlayer().getMilitaryCapacity(me)).toBe(before + 8)
  })

  it('lets the player recruit more', () => {
    me.technologies = ['logistics']
    me.militaryCapability = 0
    me.resources.food = 9999
    me.resources.production = 9999
    const capacity = usePlayer().getMilitaryCapacity(me)
    const order = {
      spearman: capacity + 4,
      archer: 0,
      catapult: 0,
      dragon: 0,
      wall: 0,
      barrier: 0,
    }

    expect(APP().recruitUnits(me, at(2, 2), order)).toBe(false)

    build(me, 'military_center', at(3, 2))
    expect(APP().recruitUnits(me, at(2, 2), order)).toBe(true)
  })

  it('is not built on water', () => {
    me.technologies = ['logistics']
    setType(3, 2, 'water')

    build(me, 'military_center', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })
})

describe('the IA', () => {
  const rich = () => {
    ia.resources.food = 500
    ia.resources.production = 500
  }
  const built = (type: string) =>
    APP().terrain.filter((t) => t.owner === ia.name && t.structure === type)

  it('builds a Mercado when its gold income is low', () => {
    rich()
    // the upkeep of three farms leaves 0 gold a round
    ;[at(0, 0), at(1, 0), at(2, 0)].forEach((t) => {
      t.owner = ia.name
      t.structure = 'farm'
    })

    useIA().buildNeededStructures(ia, useIA().getPersonality(ia))
    finishConstructions()

    expect(built('market')).toHaveLength(1)
  })

  it('builds a Centro Militar when its army nears the capacity', () => {
    rich()
    // before Flanco, which brings the Academia Militar
    ia.technologies = ia.technologies.filter((t) => t !== 'flank')
    at(4, 4).units = makeUnits(ia.name, { spearman: 30 })

    useIA().buildNeededStructures(ia, useIA().getPersonality(ia))
    finishConstructions()

    expect(built('military_center')).toHaveLength(1)
  })

  it('builds neither while it has gold and room', () => {
    rich()

    useIA().buildNeededStructures(ia, useIA().getPersonality(ia))
    finishConstructions()

    expect(APP().terrain.filter((t) => t.structure)).toHaveLength(0)
  })
})

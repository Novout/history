import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { useTechnology } from '../use/technology'
import { useIA } from '../use/ia'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import { HistoryTerrainType } from '../types/map'
import {
  build,
  finishConstructions,
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a city at (2,2) and annexed (3,2); IA 1 a city at
// (5,5) with annexed land around it.
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

beforeEach(() => {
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
  me.resources.food = 200
  me.resources.production = 200
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Flanco', () => {
  it('needs Militarismo and unlocks the Academia Militar', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('flank')).toMatchObject({
      name: 'Flanco',
      requires: ['militarism'],
    })
    expect(
      technology.getRequiredTechnology({
        kind: 'structure',
        id: 'military_academy',
      })?.id
    ).toBe('flank')
  })
})

describe('Academia Militar', () => {
  it('cannot be built before Flanco', () => {
    build(me, 'military_academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })

  it('raises the whole military capacity by 20%, adding nothing flat', () => {
    me.technologies = ['flank']
    me.militaryCapability = 14
    const before = usePlayer().getMilitaryCapacity(me)

    build(me, 'military_academy', at(3, 2))

    expect(at(3, 2).structure).toBe('military_academy')
    expect(usePlayer().getStructureMilitaryCapacity(at(3, 2))).toBe(0)
    expect(usePlayer().getMilitaryCapacityMultiplier(me)).toBeCloseTo(0.2)
    expect(usePlayer().getMilitaryCapacity(me)).toBe(Math.floor(before * 1.2))
  })

  it('applies the 20% to the other buildings too (Centro Militar)', () => {
    me.technologies = ['flank', 'logistics']
    me.militaryCapability = 0
    at(1, 2).owner = me.name
    build(me, 'military_center', at(1, 2))
    const before = usePlayer().getMilitaryCapacity(me)

    build(me, 'military_academy', at(3, 2))

    expect(usePlayer().getMilitaryCapacity(me)).toBe(Math.floor(before * 1.2))
  })

  it('stacks: two academies give 40%', () => {
    me.technologies = ['flank']
    at(1, 2).owner = me.name
    build(me, 'military_academy', at(3, 2))
    build(me, 'military_academy', at(1, 2))

    expect(usePlayer().getMilitaryCapacityMultiplier(me)).toBeCloseTo(0.4)
  })

  it('gives nothing while it is still being built', () => {
    me.technologies = ['flank']
    const before = usePlayer().getMilitaryCapacity(me)

    APP().setStructure(me, 'military_academy', at(3, 2))

    expect(usePlayer().getMilitaryCapacity(me)).toBe(before)
  })

  it('takes rounds to build, like every building', () => {
    me.technologies = ['flank']

    APP().setStructure(me, 'military_academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(at(3, 2).construction?.type).toBe('military_academy')
  })

  it('is not built on water', () => {
    me.technologies = ['flank']
    const define = useDefines().getTerrainDefine('water' as HistoryTerrainType)
    Object.assign(at(3, 2), {
      type: 'water',
      isAccessible: define.isAccessible,
      resources: makeResources(),
    })

    build(me, 'military_academy', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
  })
})

describe('the IA', () => {
  it('builds an Academia Militar when its army nears the capacity', () => {
    ia.resources.food = 500
    ia.resources.production = 500
    at(4, 4).units = makeUnits(ia.name, { spearman: 30 })

    useIA().buildNeededStructures(ia, useIA().getPersonality(ia))
    finishConstructions()

    expect(
      APP().terrain.filter(
        (t) => t.owner === ia.name && t.structure === 'military_academy'
      )
    ).toHaveLength(1)
  })
})

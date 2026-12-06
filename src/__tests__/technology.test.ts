import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useTechnology } from '../use/technology'
import { useTrade } from '../use/trade'
import { useIA } from '../use/ia'
import { usePlayer } from '../use/player'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
  build,
  finishConstructions,
} from './helpers'

// 6x6 map: the human (no technology) has a city at (2,2) and a plain at (3,2);
// IA 1 has a city at (5,5)
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const order = (units: Partial<Record<string, number>>) => ({
  spearman: 0,
  archer: 0,
  catapult: 0,
  dragon: 0,
  wall: 0,
  barrier: 0,
  ...units,
})

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  grid[2 * 6 + 3].owner = 'Player 1'
  Object.assign(grid[5 * 6 + 5], {
    owner: 'IA 1',
    city: makeCity({ name: 'Cartago' }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1', technologies: [] })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default', technologies: [] })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
  me.resources.food = 100
  me.resources.production = 100
  me.resources.science = 0
  me.players.known.push(ia.name)
  ia.players.known.push(me.name)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('technology tree', () => {
  it('has technologies with valid requirements', () => {
    const technology = useTechnology()
    const ids = technology.getTechnologies().map((t) => t.id)

    expect(new Set(ids).size).toBe(ids.length)
    technology.getTechnologies().forEach((t) => {
      expect(t.cost).toBeGreaterThan(0)
      t.requires.forEach((r) => expect(ids).toContain(r))
    })
  })

  it('locks every structure, every unit but the spearman, and trade routes', () => {
    const technology = useTechnology()

    ;(['farm', 'lumber', 'fishery', 'academy', 'altar'] as const).forEach(
      (id) =>
        expect(technology.isUnlocked(me, { kind: 'structure', id })).toBe(false)
    )
    ;(['archer', 'catapult', 'dragon'] as const).forEach((id) =>
      expect(technology.isUnlocked(me, { kind: 'unit', id })).toBe(false)
    )
    expect(technology.isUnlocked(me, { kind: 'unit', id: 'spearman' })).toBe(
      true
    )
  })

  it('names the technology that unlocks each thing', () => {
    const technology = useTechnology()

    expect(
      technology.getRequiredTechnology({ kind: 'structure', id: 'farm' })?.id
    ).toBe('agriculture')
    expect(
      technology.getRequiredTechnology({ kind: 'unit', id: 'spearman' })
    ).toBeUndefined()
  })
})

describe('research', () => {
  it('costs science', () => {
    const technology = useTechnology()

    expect(technology.research(me, 'agriculture')).toBe(false)

    me.resources.science = 10
    expect(technology.research(me, 'agriculture')).toBe(true)

    expect(me.technologies).toEqual(['agriculture'])
    expect(me.resources.science).toBe(6)
    expect(technology.isUnlocked(me, { kind: 'structure', id: 'farm' })).toBe(
      true
    )
  })

  it('needs the required technologies first', () => {
    const technology = useTechnology()
    me.resources.science = 100

    expect(technology.isAvailable(me, 'coinage')).toBe(false)
    expect(technology.research(me, 'coinage')).toBe(false)

    technology.research(me, 'agriculture')
    expect(technology.research(me, 'coinage')).toBe(true)

    // Comércio comes after Cunhagem
    expect(technology.research(me, 'trade')).toBe(true)
  })

  it('is done once', () => {
    const technology = useTechnology()
    me.resources.science = 100
    technology.research(me, 'archery')

    expect(technology.research(me, 'archery')).toBe(false)
    expect(me.technologies).toEqual(['archery'])
  })
})

describe('locked actions', () => {
  it('does not build a structure before its technology', () => {
    build(me, 'farm', at(3, 2))

    expect(at(3, 2).structure).toBeUndefined()
    expect(me.resources.food).toBe(100)
    expect(useToast().error).toHaveBeenCalledWith(
      'Pesquise a tecnologia necessária para construir isto!'
    )

    me.resources.science = 4
    useTechnology().research(me, 'agriculture')
    build(me, 'farm', at(3, 2))

    expect(at(3, 2).structure).toBe('farm')
  })

  it('recruits spearmen right away but archers only after Arquearia', () => {
    expect(APP().recruitUnits(me, at(2, 2), order({ archer: 1 }))).toBe(false)
    expect(useToast().error).toHaveBeenCalledWith(
      'Pesquise a tecnologia necessária para recrutar estas tropas!'
    )

    expect(APP().recruitUnits(me, at(2, 2), order({ spearman: 1 }))).toBe(true)
  })

  it('opens trade routes without any technology', () => {
    expect(useTrade().createRoute(me, at(2, 2), at(5, 5))).toBe(true)
  })

  it('gives 2 more trade routes with Comércio', () => {
    const trade = useTrade()
    const base = trade.getRouteLimit(me)

    me.technologies = ['agriculture', 'trade']

    expect(trade.getRouteLimit(me)).toBe(base + 2)
    expect(useTechnology().getTradeRouteBonus(me)).toBe(2)
    expect(useTechnology().getTechnology('trade')?.unlocks.features).toEqual([])
  })
})

describe('IA', () => {
  it('researches what it can afford, economy first', () => {
    ia.resources.science = 9

    useIA().researchTechnologies(ia)

    // agriculture (4) then archery (5)
    expect(ia.technologies).toEqual(['agriculture', 'archery'])
    expect(ia.resources.science).toBe(0)
  })

  it('recruits only the units it has researched', () => {
    ia.resources.food = 500
    ia.resources.production = 500

    const plan = useIA().planRecruit(ia, useIA().getPersonality(ia), 6, true)

    expect(plan).toMatchObject({ spearman: 6, archer: 0, catapult: 0 })
  })

  it('builds only the structures it has researched', () => {
    at(4, 5).owner = ia.name
    ia.resources.food = 500
    ia.resources.production = 500

    useIA().buildStructures(ia, useIA().getPersonality(ia))
    expect(at(4, 5).structure).toBeUndefined()

    ia.technologies = ['agriculture']
    useIA().buildStructures(ia, useIA().getPersonality(ia))
    finishConstructions()
    expect(at(4, 5).structure).toBe('farm')
  })
})

describe('tree layout', () => {
  it('puts each technology one column after its requirements', () => {
    const technology = useTechnology()

    expect(technology.getTier('agriculture')).toBe(0)
    expect(technology.getTier('coinage')).toBe(1)
    expect(technology.getTier('trade')).toBe(2)
    expect(technology.getTier('engineering')).toBe(1)
    expect(technology.getTier('dragons')).toBe(2)

    const layout = technology.getTreeLayout()
    const column = (id: string) => layout.nodes.find((n) => n.id === id)!.column

    expect(layout.columns).toBe(3)
    layout.links.forEach((link) =>
      expect(column(link.to)).toBeGreaterThan(column(link.from))
    )
  })

  it('links every requirement to its technology', () => {
    const links = useTechnology().getTreeLayout().links

    expect(links).toContainEqual({ from: 'agriculture', to: 'coinage' })
    expect(links).toContainEqual({ from: 'woodworking', to: 'engineering' })
    expect(links).toContainEqual({ from: 'engineering', to: 'dragons' })
    expect(links).toContainEqual({ from: 'archery', to: 'dragons' })
    expect(links).toContainEqual({ from: 'woodworking', to: 'blacksmith' })
    expect(links).toContainEqual({ from: 'center_1', to: 'center_2' })
    expect(links).toContainEqual({ from: 'center_2', to: 'center_3' })
    expect(links).toContainEqual({ from: 'fishing', to: 'navigation' })
    expect(links).toContainEqual({ from: 'writing', to: 'education' })
    expect(links).toContainEqual({
      from: 'agriculture',
      to: 'advanced_agriculture',
    })
    expect(links).toContainEqual({ from: 'blacksmith', to: 'heavy_metals' })
    expect(links).toContainEqual({ from: 'engineering', to: 'heavy_metals' })
    expect(links).toContainEqual({ from: 'archery', to: 'militarism' })
    expect(links).toContainEqual({ from: 'writing', to: 'unity' })
    expect(links).toContainEqual({ from: 'coinage', to: 'trade' })
    expect(links).toContainEqual({ from: 'militarism', to: 'logistics' })
    expect(links).toContainEqual({ from: 'militarism', to: 'flank' })
    expect(links).toContainEqual({ from: 'unity', to: 'theology' })
    expect(links).toHaveLength(18)
  })

  it('never puts two technologies in the same place', () => {
    const nodes = useTechnology().getTreeLayout().nodes
    const places = nodes.map((n) => `${n.column}:${n.row}`)

    expect(new Set(places).size).toBe(nodes.length)
  })

  it('keeps a technology on the row of its requirement when it is free', () => {
    const nodes = useTechnology().getTreeLayout().nodes
    const row = (id: string) => nodes.find((n) => n.id === id)!.row

    expect(row('coinage')).toBe(row('agriculture'))
    expect(row('center_3')).toBe(row('center_2'))
    // a requirement's row may be taken by a sibling pushed down: never above it
    expect(row('center_2')).toBeGreaterThanOrEqual(row('center_1'))
  })

  it('pushes a technology down when a sibling took its row', () => {
    const nodes = useTechnology().getTreeLayout().nodes
    const row = (id: string) => nodes.find((n) => n.id === id)!.row

    // Lavoura opens Comércio and Agricultura: the second one goes below
    expect(row('advanced_agriculture')).toBeGreaterThan(row('agriculture'))
    expect(row('engineering')).toBeGreaterThanOrEqual(row('woodworking'))
  })
})

describe('technology effects', () => {
  it('Ferreiro gives 20% more production', () => {
    me.resources.science = 100
    const technology = useTechnology()
    technology.research(me, 'woodworking')

    // the city makes 2 production a round (city 1 + town hall 1)
    const before = usePlayer().getProduction(me)
    technology.research(me, 'blacksmith')

    expect(me.resources.multipliers.production).toBeCloseTo(1.2)
    expect(usePlayer().getProduction(me)).toBeCloseTo(before * 1.2)
  })

  it('Ferreiro needs Carpintaria', () => {
    me.resources.science = 100

    expect(useTechnology().research(me, 'blacksmith')).toBe(false)
  })

  it('each Centro lets the player found one more city', () => {
    const technology = useTechnology()
    me.resources.science = 100
    const limit = me.cityLimit

    expect(technology.research(me, 'center_2')).toBe(false)

    technology.research(me, 'center_1')
    expect(me.cityLimit).toBe(limit + 1)

    technology.research(me, 'center_2')
    technology.research(me, 'center_3')
    expect(me.cityLimit).toBe(limit + 3)
  })

  it('a Centro opens the way to a new city', () => {
    me.cityLimit = 1
    me.resources.science = 100
    at(4, 4).owner = me.name

    APP().createCity(me, at(4, 4).id)
    expect(at(4, 4).city).toBeUndefined()

    useTechnology().research(me, 'center_1')
    APP().createCity(me, at(4, 4).id)
    expect(at(4, 4).city).toBeDefined()
  })

  it('applies the effects once', () => {
    const technology = useTechnology()
    me.resources.science = 100
    technology.research(me, 'center_1')
    const limit = me.cityLimit

    technology.research(me, 'center_1')

    expect(me.cityLimit).toBe(limit)
  })
})

describe('Alvenaria', () => {
  it('allows no wall until researched', () => {
    const technology = useTechnology()

    expect(technology.getWallLimit(me)).toBe(0)

    me.resources.science = 8
    technology.research(me, 'masonry')

    expect(technology.getWallLimit(me)).toBe(5)
  })

  it('refuses even the first wall level without Alvenaria', () => {
    const food = me.resources.food
    const production = me.resources.production

    expect(APP().upgradeWall(me, at(2, 2))).toBe(false)

    expect(at(2, 2).city?.structure.wall).toBe(0)
    expect(me.resources.food).toBe(food)
    expect(me.resources.production).toBe(production)
    expect(useToast().error).toHaveBeenCalledWith(
      'Pesquise Alvenaria para construir muralhas!'
    )
  })

  it('builds walls, every level, after Alvenaria', () => {
    me.resources.science = 8
    useTechnology().research(me, 'masonry')

    expect(APP().upgradeWall(me, at(2, 2))).toBe(true)
    expect(at(2, 2).city?.structure.wall).toBe(1)
    expect(APP().upgradeWall(me, at(2, 2))).toBe(true)
    expect(at(2, 2).city?.structure.wall).toBe(2)
  })

  it('leaves the IA cities without walls until it researches it', () => {
    ia.resources.food = 500
    ia.resources.production = 500
    at(5, 4).units = makeUnits('Bárbaros 1', { spearman: 3 })
    APP().barbarians = [
      makePlayer({ name: 'Bárbaros 1', isIA: 'barbarian', isBarbarian: true }),
    ]

    const personality = useIA().getPersonality(ia)
    useIA().buildWalls(ia, personality, useIA().getThreatenedCities(ia))
    expect(at(5, 5).city?.structure.wall).toBe(0)

    ia.technologies = ['masonry']
    useIA().buildWalls(ia, personality, useIA().getThreatenedCities(ia))
    expect(at(5, 5).city?.structure.wall).toBe(
      personality.wallLevelWhenThreatened
    )
  })
})

describe('Militarismo', () => {
  const learnMilitarism = () => {
    me.resources.science = 15
    useTechnology().research(me, 'archery')
    useTechnology().research(me, 'militarism')
  }

  it('needs Arquearia and opens the military academy above level 2', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('militarism')).toMatchObject({
      name: 'Militarismo',
      requires: ['archery'],
    })
    expect(technology.getAcademyLimit(me)).toBe(2)

    learnMilitarism()

    expect(technology.getAcademyLimit(me)).toBe(5)
  })

  it('lets anyone raise the academy up to level 2', () => {
    // makeCity starts at academy level 1
    expect(APP().upgradeMilitarAcademy(me, at(2, 2))).toBe(true)
    expect(at(2, 2).city?.structure.militaryAcademy).toBe(2)
  })

  it('refuses level 3 without Militarismo, and keeps the resources', () => {
    at(2, 2).city!.structure.militaryAcademy = 2
    const food = me.resources.food

    expect(APP().upgradeMilitarAcademy(me, at(2, 2))).toBe(false)

    expect(at(2, 2).city?.structure.militaryAcademy).toBe(2)
    expect(me.resources.food).toBe(food)
    expect(useToast().error).toHaveBeenCalledWith(
      'Pesquise Militarismo para melhorar o Militar acima do nível 2!'
    )
  })

  it('raises the academy past level 2 after Militarismo, up to 5', () => {
    learnMilitarism()
    me.resources.food = 9999
    me.resources.production = 9999
    at(2, 2).city!.structure.militaryAcademy = 2

    expect(APP().upgradeMilitarAcademy(me, at(2, 2))).toBe(true)
    expect(at(2, 2).city?.structure.militaryAcademy).toBe(3)

    at(2, 2).city!.structure.militaryAcademy = 5
    expect(APP().upgradeMilitarAcademy(me, at(2, 2))).toBe(false)
    expect(at(2, 2).city?.structure.militaryAcademy).toBe(5)
  })

  it('keeps the IA academies at level 2 without it', () => {
    ia.resources.food = 9999
    ia.resources.production = 9999
    at(5, 5).city!.structure.militaryAcademy = 2
    // an army at capacity, so the IA wants a bigger academy
    at(4, 4).units = makeUnits(ia.name, { spearman: 30 })
    const personality = useIA().getPersonality(ia)

    useIA().upgradeAcademy(ia, personality)
    expect(at(5, 5).city?.structure.militaryAcademy).toBe(2)

    ia.technologies = ['archery', 'militarism']
    useIA().upgradeAcademy(ia, personality)
    expect(at(5, 5).city?.structure.militaryAcademy).toBe(3)
  })
})

describe('Escrita', () => {
  it('gives 0.5 science a round, besides the Academia', () => {
    const technology = useTechnology()

    expect(technology.getTechnology('writing')?.effects).toEqual([
      expect.objectContaining({
        type: 'perRound',
        resource: 'science',
        value: 0.5,
      }),
    ])
    expect(
      technology.getRequiredTechnology({ kind: 'structure', id: 'academy' })?.id
    ).toBe('writing')
  })

  it('adds the 0.5 to the science of every round once researched', () => {
    const before = usePlayer().getScience(me)
    me.resources.science = 100

    expect(useTechnology().research(me, 'writing')).toBe(true)

    expect(useTechnology().getPerRoundBonus(me, 'science')).toBe(0.5)
    expect(usePlayer().getScience(me)).toBeCloseTo(before + 0.5)
  })
})

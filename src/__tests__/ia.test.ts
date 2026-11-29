import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useIA } from '../use/ia'
import { useRecruit } from '../use/recruit'
import { useConstruction } from '../use/construction'
import { usePlayer } from '../use/player'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import DEFAULT_PERSONALITY from '../defines/factors/default.json'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
  finishConstructions,
} from './helpers'

// 6x6 map: IA 1 has its capital at (2,2), Player 1 at (5,5).
let grid: HistoryTerrain[]
let ia: HistoryPlayer
let human: HistoryPlayer
let barbarian: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const rich = (p: HistoryPlayer) => {
  p.resources.food = 500
  p.resources.production = 500
  p.resources.influence = 500
}

beforeEach(() => {
  grid = makeGrid(6, 6)
  ia = makePlayer({ name: 'IA 1', isIA: 'default' })
  human = makePlayer({ name: 'Player 1' })
  barbarian = makePlayer({
    name: 'Bárbaros 1',
    isIA: 'barbarian',
    isBarbarian: true,
  })

  Object.assign(grid[2 * 6 + 2], {
    owner: ia.name,
    resources: makeResources({ food: 2, production: 2 }),
    city: makeCity({ name: 'IA capital' }),
  })
  Object.assign(grid[5 * 6 + 5], {
    owner: human.name,
    city: makeCity({ name: 'Human capital' }),
  })

  const store = useTestScene(grid)
  store.player = human
  store.IA = [ia]
  store.barbarians = [barbarian]

  // the store keeps reactive copies: use those from now on
  ia = store.IA[0]
  human = store.player!
  barbarian = store.barbarians[0]
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useIA', () => {
  it('reads its personality from the factors define', () => {
    expect(useIA().getPersonality(ia)).toMatchObject({
      attackRatio: 1.2,
      warRatio: 1.5,
      graceTurns: 10,
    })
  })

  describe('findPath', () => {
    const free = (t: HistoryTerrain) => t.isAccessible && !t.units

    it('returns the first step toward the closest goal', () => {
      const path = useIA().findPath(at(0, 0), (t) => t.id === at(3, 0).id, free)

      expect(path?.distance).toBe(3)
      expect(path?.goal.id).toBe(at(3, 0).id)
      expect(path?.next.id).toBe(at(1, 0).id)
    })

    it('walks around terrain it cannot enter', () => {
      at(1, 0).isAccessible = false
      at(1, 1).isAccessible = false

      const path = useIA().findPath(at(0, 0), (t) => t.id === at(3, 0).id, free)

      expect(path?.next.id).toBe(at(0, 1).id)
      expect(path!.distance).toBeGreaterThan(3)
    })

    it('returns null when the goal cannot be reached', () => {
      const path = useIA().findPath(
        at(0, 0),
        (t) => t.id === at(3, 0).id,
        () => false
      )

      expect(path).toBeNull()
    })
  })

  describe('strength', () => {
    it('weighs units by attack and HP', () => {
      // spearman: attack 5 + HP 18 / 4
      expect(
        useIA().getSquadStrength(makeUnits(ia.name, { spearman: 2 }))
      ).toBe(2 * (5 + 18 / 4))
      expect(useIA().getSquadStrength(undefined)).toBe(0)
    })

    it('adds the city wall to the defense, nothing at level 0', () => {
      const city = at(5, 5)

      // no wall, no squad: nothing defends it
      expect(useIA().getDefenseStrength(city)).toBe(0)

      city.city!.structure.wall = 1
      // 3 wall pieces with 50 HP
      expect(useIA().getDefenseStrength(city)).toBe(37.5)
    })
  })

  describe('relations', () => {
    it('is hostile to barbarians and enemies, not to strangers or allies', () => {
      const { isHostile } = useIA()

      expect(isHostile(ia, 'Bárbaros 1')).toBe(true)
      expect(isHostile(ia, 'Player 1')).toBe(false)

      ia.players.enemies.push('Player 1')
      expect(isHostile(ia, 'Player 1')).toBe(true)

      ia.players.allies.push('Player 1')
      expect(isHostile(ia, 'Player 1')).toBe(false)
      expect(isHostile(ia, 'IA 1')).toBe(false)
    })

    it('finds neighbours through land and squads', () => {
      at(3, 2).owner = human.name
      at(1, 2).units = makeUnits(barbarian.name, { spearman: 1 })

      const names = useIA()
        .getNeighbourPlayers(ia)
        .map((p) => p.name)

      expect(names.sort()).toEqual(['Bárbaros 1', 'Player 1'])
    })
  })

  describe('declareWars', () => {
    const personality = () => useIA().getPersonality(ia)

    beforeEach(() => {
      at(3, 2).owner = human.name
      at(2, 2).units = makeUnits(ia.name, { spearman: 5 })
      // the IA dislikes the human enough for war
      ia.opinions[human.name] = -40
    })

    it('keeps the peace with neighbours it does not dislike', () => {
      useCycleState().round = 10
      ia.opinions[human.name] = -10

      useIA().declareWars(ia, personality())

      expect(ia.players.enemies).toEqual([])
    })

    it('keeps the peace during the grace period', () => {
      useCycleState().round = 1

      useIA().declareWars(ia, personality())

      expect(ia.players.enemies).toEqual([])
    })

    it('declares war on a much weaker neighbour after the grace period', () => {
      useCycleState().round = 10

      useIA().declareWars(ia, personality())

      expect(ia.players.enemies).toEqual(['Player 1'])
      expect(human.players.enemies).toEqual(['IA 1'])
    })

    it('does not attack a neighbour with a comparable army', () => {
      useCycleState().round = 10
      at(5, 5).units = makeUnits(human.name, { spearman: 4 })

      useIA().declareWars(ia, personality())

      expect(ia.players.enemies).toEqual([])
    })
  })

  describe('difficulty', () => {
    const set = (difficulty: 'weak' | 'medium' | 'strong') =>
      (useOptionsState().game.difficulty = difficulty)
    const personality = () => useIA().getPersonality(ia)

    it('is medium by default: the factors as they are', () => {
      expect(useOptionsState().game.difficulty).toBe('medium')
      expect(personality()).toEqual(DEFAULT_PERSONALITY)
    })

    it('makes a weak IA slower to fight and a strong one quicker', () => {
      set('weak')
      const weak = personality()
      set('medium')
      const medium = personality()
      set('strong')
      const strong = personality()

      // stronger: goes to war sooner, with less of an edge, in smaller squads
      expect(weak.graceTurns).toBeGreaterThan(medium.graceTurns)
      expect(medium.graceTurns).toBeGreaterThan(strong.graceTurns)
      expect(weak.warRatio).toBeGreaterThan(medium.warRatio)
      expect(medium.warRatio).toBeGreaterThan(strong.warRatio)
      expect(weak.attackRatio).toBeGreaterThan(medium.attackRatio)
      expect(medium.attackRatio).toBeGreaterThan(strong.attackRatio)
      expect(weak.minSquadToMove).toBeGreaterThan(medium.minSquadToMove)
      expect(medium.minSquadToMove).toBeGreaterThan(strong.minSquadToMove)
    })

    it('leaves the barbarians as they are', () => {
      set('strong')

      expect(useIA().getPersonality(barbarian)).toEqual(DEFAULT_PERSONALITY)
    })

    it('decides whether a close neighbour gets a war in round 6', () => {
      // 5 spearmen against 4: an edge of 1.25 only
      at(3, 2).owner = human.name
      at(2, 2).units = makeUnits(ia.name, { spearman: 5 })
      at(5, 5).units = makeUnits(human.name, { spearman: 4 })
      ia.opinions[human.name] = -40
      useCycleState().round = 6

      const declares = (difficulty: 'weak' | 'medium' | 'strong') => {
        set(difficulty)
        ia.players.enemies = []
        human.players.enemies = []
        useIA().declareWars(ia, personality())

        return ia.players.enemies.includes(human.name)
      }

      expect(declares('weak')).toBe(false)
      expect(declares('medium')).toBe(false)
      expect(declares('strong')).toBe(true)
    })
  })

  describe('economy', () => {
    const personality = () => useIA().getPersonality(ia)

    it('dismisses the costliest units when it would run out of food', () => {
      at(2, 2).units = makeUnits(ia.name, { spearman: 2, dragon: 2 })
      ia.resources.food = 0

      useIA().manageUpkeep(ia)

      expect(at(2, 2).units?.dragon.count).toBe(0)
      expect(at(2, 2).units?.spearman.count).toBe(2)
      expect(
        ia.resources.food + usePlayer().getFood(ia)
      ).toBeGreaterThanOrEqual(0)
    })

    it('keeps units it can pay for', () => {
      at(2, 2).units = makeUnits(ia.name, { spearman: 2 })

      useIA().manageUpkeep(ia)

      expect(at(2, 2).units?.spearman.count).toBe(2)
    })

    it('annexes the best neighbour it can pay for, one per round', () => {
      ia.resources.influence = 100
      at(3, 2).resources = makeResources({ food: 3, production: 3 })

      useIA().annexTerritory(ia)
      useIA().annexTerritory(ia)

      expect(at(3, 2).owner).toBe(ia.name)
      // 5 * 2 territories; the second call waits for the next round
      expect(usePlayer().getTerritories(ia)).toHaveLength(2)
      expect(ia.resources.influence).toBe(100 - 10)

      useCycleState().round++
      useIA().annexTerritory(ia)

      expect(usePlayer().getTerritories(ia)).toHaveLength(3)
      expect(ia.resources.influence).toBe(100 - 10 - 15)
    })

    it('pays the annex cost of its own territory count', () => {
      // the human has many territories; the IA has only its capital
      for (let x = 0; x < 6; x++) at(x, 5).owner = human.name

      expect(APP().getAnnexCost(ia)).toBe(10)
    })

    it('does not annex without influence', () => {
      ia.resources.influence = 0

      useIA().annexTerritory(ia)

      expect(usePlayer().getTerritories(ia)).toHaveLength(1)
    })

    it('founds a city away from its other cities', () => {
      rich(ia)
      at(3, 2).owner = ia.name
      at(4, 2).owner = ia.name

      useIA().colonize(ia, personality())

      expect(at(3, 2).city).toBeUndefined()
      expect(at(4, 2).city).toBeDefined()
      expect(ia.resources.food).toBe(500 - 50)
    })

    it('keeps the food reserve when founding a city', () => {
      at(4, 2).owner = ia.name
      ia.resources.food = 55

      useIA().colonize(ia, personality())

      expect(at(4, 2).city).toBeUndefined()
    })

    it('builds farms on plains, lumber camps on forests and academies on snow', () => {
      rich(ia)
      at(3, 2).owner = ia.name
      at(1, 2).owner = ia.name
      at(1, 2).type = 'forest'
      at(2, 1).owner = ia.name
      at(2, 1).type = 'snow'

      useIA().buildStructures(ia, personality())
      finishConstructions()

      expect(at(3, 2).structure).toBe('farm')
      expect(at(1, 2).structure).toBe('lumber')
      expect(at(2, 1).structure).toBe('academy')
      expect(at(2, 2).structure).toBeUndefined()
    })

    it('builds altars on tundra, after Unidade only', () => {
      rich(ia)
      at(2, 1).owner = ia.name
      at(2, 1).type = 'tundra'

      ia.technologies = ia.technologies.filter((t) => t !== 'unity')
      useIA().buildStructures(ia, personality())
      expect(at(2, 1).structure).toBeUndefined()

      ia.technologies.push('unity')
      useIA().buildStructures(ia, personality())
      finishConstructions()
      expect(at(2, 1).structure).toBe('altar')
    })

    it('builds no academy before Escrita', () => {
      rich(ia)
      ia.technologies = ia.technologies.filter((t) => t !== 'writing')
      at(2, 1).owner = ia.name
      at(2, 1).type = 'snow'

      useIA().buildStructures(ia, personality())

      expect(at(2, 1).structure).toBeUndefined()
    })

    it('upgrades the town hall when it can afford it', () => {
      rich(ia)

      useIA().upgradeTownHall(ia, personality())

      expect(at(2, 2).city?.structure.townHall).toBe(2)
    })

    it('upgrades the military academy when the army is near capacity', () => {
      rich(ia)
      // capacity is 6
      at(2, 2).units = makeUnits(ia.name, { spearman: 5 })

      useIA().upgradeAcademy(ia, personality())

      expect(at(2, 2).city?.structure.militaryAcademy).toBe(2)
    })

    it('builds walls in threatened cities', () => {
      rich(ia)
      at(3, 2).units = makeUnits(barbarian.name, { spearman: 3 })

      const threatened = useIA().getThreatenedCities(ia)
      useIA().buildWalls(ia, personality(), threatened)

      expect(threatened.map((t) => t.id)).toEqual([at(2, 2).id])
      expect(at(2, 2).city?.structure.wall).toBe(2)
    })
  })

  describe('recruitment', () => {
    const personality = () => useIA().getPersonality(ia)

    it('fills the military capacity with a mixed army', () => {
      rich(ia)

      // 2 spearmen + 1 archer + 1 catapult (weight 3) = 6
      expect(useIA().planRecruit(ia, personality(), 6, true)).toMatchObject({
        spearman: 2,
        archer: 1,
        catapult: 1,
        dragon: 0,
      })
    })

    it('keeps the reserve in peace', () => {
      ia.resources.food = 15

      // a spearman costs 3; an archer would leave less than 10 food
      expect(useIA().planRecruit(ia, personality(), 6, true)).toMatchObject({
        spearman: 1,
        archer: 0,
      })
    })

    it('spends the reserve when a city is threatened', () => {
      ia.resources.food = 15

      expect(
        usePlayer().getUnitsCountInRecord(
          useIA().planRecruit(ia, personality(), 6, false)
        )
      ).toBeGreaterThan(1)
    })

    it('never makes its income per round negative', () => {
      rich(ia)

      const order = useIA().planRecruit(ia, personality(), 100, true)
      const upkeep = usePlayer().getUnitsMaintenanceInBaseResources(
        order,
        'food'
      )

      expect(usePlayer().getFood(ia) - upkeep).toBeGreaterThanOrEqual(0)
    })

    it('orders units in a city and gets them once the city trains them', () => {
      rich(ia)

      useIA().recruit(ia, personality(), [])

      const order = useRecruit().getCityOrder(at(2, 2).id)
      expect(order?.owner).toBe(ia.name)
      expect(useRecruit().getQueuedUnits(ia).weight).toBe(6)
      expect(ia.resources.food).toBeLessThan(500)

      // the city trains the order with its production, round after round
      for (let i = 0; i < 20 && useRecruit().getCityOrder(at(2, 2).id); i++)
        useRecruit().runRecruitment()

      expect(at(2, 2).units?.owner).toBe(ia.name)
      expect(usePlayer().getAllUnitsCount(ia)).toBe(6)
    })

    it('does not order more while a city is training', () => {
      rich(ia)

      useIA().recruit(ia, personality(), [])
      useIA().recruit(ia, personality(), [])

      expect(APP().recruitQueue).toHaveLength(1)
    })

    it('does not leave an empty squad when it cannot recruit', () => {
      ia.resources.food = 0

      useIA().recruit(ia, personality(), [])

      expect(at(2, 2).units).toBeUndefined()
    })
  })

  describe('squads', () => {
    const personality = () => useIA().getPersonality(ia)

    it('attacks a weaker barbarian squad next to it', () => {
      at(2, 2).units = makeUnits(ia.name, { spearman: 10 })
      at(3, 2).units = makeUnits(barbarian.name, { spearman: 2 })

      useIA().moveSquads(ia, personality())

      const [battle] = useBattleStore().battles
      expect(battle.attacker.id).toBe(at(2, 2).id)
      expect(battle.defender.id).toBe(at(3, 2).id)
      expect(at(2, 2).units?.inCombat).toBe(true)
    })

    it('holds against a stronger squad', () => {
      at(2, 2).units = makeUnits(ia.name, { spearman: 2 })
      at(3, 2).units = makeUnits(barbarian.name, { spearman: 10 })

      useIA().moveSquads(ia, personality())

      expect(useBattleStore().battles).toHaveLength(0)
      expect(at(2, 2).units?.owner).toBe(ia.name)
    })

    it('does not attack players it is not at war with', () => {
      at(2, 2).units = makeUnits(ia.name, { spearman: 10 })
      at(3, 2).units = makeUnits(human.name, { spearman: 1 })

      useIA().moveSquads(ia, personality())

      expect(useBattleStore().battles).toHaveLength(0)
    })

    it('takes undefended enemy land without asking', () => {
      const confirm = vi.fn(() => true)
      vi.stubGlobal('confirm', confirm)
      ia.players.enemies.push(human.name)
      at(2, 2).units = makeUnits(ia.name, { spearman: 10 })
      at(3, 2).owner = human.name

      useIA().moveSquads(ia, personality())

      expect(at(3, 2).owner).toBe(ia.name)
      expect(at(3, 2).units?.owner).toBe(ia.name)
      expect(at(2, 2).units).toBeUndefined()
      expect(confirm).not.toHaveBeenCalled()
    })

    it('marches one step toward the closest target', () => {
      ia.players.enemies.push(human.name)
      at(2, 2).units = makeUnits(ia.name, { spearman: 10 })

      const distanceToEnemy = (from: HistoryTerrain) =>
        useIA().findPath(
          from,
          (t) => t.id === at(5, 5).id,
          () => true
        )!.distance
      const before = distanceToEnemy(at(2, 2))

      useIA().moveSquads(ia, personality())

      const moved = APP().terrain.find((t) => t.units?.owner === ia.name)!
      expect(moved.id).not.toBe(at(2, 2).id)
      expect(moved.units?.wasMoved).toBe(true)
      expect(distanceToEnemy(moved)).toBe(before - 1)
    })

    it('keeps small squads home', () => {
      ia.players.enemies.push(human.name)
      at(2, 2).units = makeUnits(ia.name, { spearman: 2 })

      useIA().moveSquads(ia, personality())

      expect(at(2, 2).units?.owner).toBe(ia.name)
    })

    it('does not move squads that are fighting', () => {
      ia.players.enemies.push(human.name)
      at(2, 2).units = makeUnits(ia.name, { spearman: 10 })
      at(2, 2).units!.inCombat = true

      useIA().moveSquads(ia, personality())

      expect(at(2, 2).units?.owner).toBe(ia.name)
    })
  })

  describe('runTurn', () => {
    it('only plays living IA players', () => {
      const { runTurn } = useIA()

      runTurn(human)
      runTurn(barbarian)
      ia.isAlive = false
      runTurn(ia)

      expect(usePlayer().getAllUnitsCount(ia)).toBe(0)
      expect(usePlayer().getTerritories(ia)).toHaveLength(1)
    })

    it('expands, recruits and builds from the starting resources', () => {
      ia.resources.influence = 20

      useIA().runTurn(ia)

      const player = usePlayer()
      expect(player.getTerritories(ia).length).toBeGreaterThan(1)
      // the units are in training
      expect(useRecruit().getQueuedUnits(ia).count).toBeGreaterThan(0)
      expect(ia.resources.food).toBeGreaterThanOrEqual(0)
      expect(ia.resources.production).toBeGreaterThanOrEqual(0)
    })

    it('grows over many rounds without going broke', () => {
      const { runTurn } = useIA()
      const player = usePlayer()

      for (let round = 1; round <= 30; round++) {
        useCycleState().round = round
        useRecruit().runRecruitment()
        useConstruction().runConstructions()
        runTurn(ia)

        // what game.next() does after the IA plays
        ia.resources.food += player.getFood(ia)
        ia.resources.production += player.getProduction(ia)
        ia.resources.influence += player.getInfluence(ia)
        APP().terrain.forEach((t) => {
          if (t.units) t.units.wasMoved = false
        })

        expect(ia.resources.food).toBeGreaterThanOrEqual(0)
        expect(ia.resources.production).toBeGreaterThanOrEqual(0)
      }

      // influence (+3 per round, annex cost 5 per territory) allows 4 annexes
      expect(player.getTerritories(ia).length).toBeGreaterThanOrEqual(5)
      expect(player.getCityTerritories(ia).length).toBeGreaterThan(1)
      expect(player.getAllUnitsCount(ia)).toBeGreaterThan(0)
    })
  })
})

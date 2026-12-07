import { beforeEach, describe, expect, it } from 'vitest'
import { usePlayer } from '../use/player'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
} from './helpers'

// 6x6 map. Player 1 owns a city at (2,2) and a farm at (3,2).
// The IA owns (4,2), next to the farm. A barbarian camps at (0,5).
let grid: HistoryTerrain[]
let me: HistoryPlayer
let ia: HistoryPlayer
let barbarian: HistoryPlayer
const at = (x: number, y: number) => grid[y * 6 + x]

beforeEach(() => {
  grid = makeGrid(6, 6)
  me = makePlayer({ name: 'Player 1' })
  ia = makePlayer({ name: 'IA 1', isIA: 'default' })
  barbarian = makePlayer({ name: 'Bárbaro 1', isBarbarian: true })

  Object.assign(at(2, 2), {
    owner: me.name,
    resources: makeResources({ food: 2, production: 1 }),
    city: makeCity(),
  })
  Object.assign(at(3, 2), {
    owner: me.name,
    resources: makeResources({ food: 1, production: 1 }),
    structure: 'farm',
  })
  Object.assign(at(4, 2), {
    owner: ia.name,
    city: makeCity({ name: 'IA city' }),
  })
  Object.assign(at(0, 5), { owner: barbarian.name })

  const APP = useApplicationStore()
  APP.terrain = grid
  APP.player = me
  APP.IA = [ia]
  APP.barbarians = [barbarian]
})

describe('usePlayer', () => {
  describe('players', () => {
    it('finds the player, IAs and barbarians by name', () => {
      const player = usePlayer()

      expect(player.getPlayer('Player 1')).toStrictEqual(me)
      expect(player.getPlayer('IA 1')).toStrictEqual(ia)
      expect(player.getPlayer('Bárbaro 1')).toStrictEqual(barbarian)
      expect(player.getPlayer('Nobody')).toBe(false)
      expect(player.getAllPlayers()).toHaveLength(3)
    })

    it('recognizes barbarians by name', () => {
      expect(usePlayer().isBarbarian('Bárbaro 2')).toBe(true)
      expect(usePlayer().isBarbarian('IA 1')).toBe(false)
    })

    it('knows which players were met', () => {
      me.players.known.push('IA 1')

      expect(usePlayer().isKnownPlayer(me, 'IA 1')).toBe(true)
      expect(usePlayer().isKnownPlayer(me, 'Bárbaro 1')).toBe(false)
    })
  })

  describe('territories', () => {
    it('lists owned territories and cities', () => {
      const player = usePlayer()

      expect(player.getTerritories(me)).toEqual([at(2, 2), at(3, 2)])
      expect(player.getCityTerritories(me)).toEqual([at(2, 2)])
      expect(player.getAllCityTerritories()).toEqual([at(2, 2), at(4, 2)])
      expect(player.getTerritories(null)).toEqual([])
    })

    it('lists the unowned neighbours of all owned territories', () => {
      const adjacent = usePlayer().getAllAdjacentTerritories(me)

      // the store wraps terrain in reactive proxies, so compare by id
      expect(adjacent.map((t) => t.id).sort((a, b) => a - b)).toEqual(
        [
          at(2, 1),
          at(3, 1),
          at(4, 1),
          at(1, 2),
          at(4, 2),
          at(1, 3),
          at(2, 3),
          at(3, 3),
        ]
          .map((t) => t.id)
          .sort((a, b) => a - b)
      )
    })

    it('checks if a terrain borders the player', () => {
      const player = usePlayer()

      expect(player.isAdjacentTerritory(me, at(2, 1))).toBe(true)
      expect(player.isAdjacentTerritory(me, at(0, 0))).toBe(false)
      expect(player.isAdjacentTerritory(null, at(2, 1))).toBe(false)
    })

    it('picks the territory with the most resources', () => {
      const poor = at(0, 0)
      const rich = at(1, 0)
      rich.resources = makeResources({ food: 3, production: 2 })

      expect(usePlayer().getBestCaseTerritory([poor, rich])).toBe(rich)
    })
  })

  describe('resources per turn', () => {
    it('adds city, town hall and structure food', () => {
      // city: 2 terrain + 1 city + 1 town hall; farm: 1 terrain + 2 farm
      expect(usePlayer().getFood(me)).toBe(4 + 3)
    })

    it('adds city and town hall production', () => {
      // the farm gives no production
      expect(usePlayer().getProduction(me)).toBe(1 + 1 + 1)
    })

    it('takes influence from the influence base', () => {
      expect(usePlayer().getInfluence(me)).toBe(3)
    })

    it('adds city science, and the 0.5 a round of Escrita', () => {
      expect(usePlayer().getScience(me)).toBe(1 + 0.5)
    })

    it('applies the player multipliers', () => {
      me.resources.multipliers.food = 2

      expect(usePlayer().getFood(me)).toBe(14)
    })

    it('subtracts unit maintenance', () => {
      // spearman maintenance is 0.3 food and 0.3 production each
      at(2, 2).units = makeUnits(me.name, { spearman: 10 })

      expect(usePlayer().getFood(me)).toBeCloseTo(7 - 3)
      expect(usePlayer().getProduction(me)).toBeCloseTo(3 - 3)
    })

    it('returns 0 for no player', () => {
      const player = usePlayer()

      expect(player.getFood(null)).toBe(0)
      expect(player.getProduction(null)).toBe(0)
      expect(player.getInfluence(null)).toBe(0)
      expect(player.getScience(null)).toBe(0)
    })
  })

  describe('structures', () => {
    it('returns the construction cost of each structure', () => {
      const player = usePlayer()

      expect(player.getStructureCost('farm')).toEqual({
        food: 10,
        production: 20,
      })
      expect(player.getStructureCost('academy')).toEqual({
        food: 10,
        production: 30,
      })
    })

    it('adds the structure bonus to the terrain resources', () => {
      const value = usePlayer().getStructureValue(at(3, 2), 'farm')

      expect(value.food).toBe(1 + 2)
      expect(value.production).toBe(0)
    })

    it('gives the academy its science and its empire multiplier', () => {
      const value = usePlayer().getStructureValue(at(3, 2), 'academy')

      expect(value.food).toBe(0)
      expect(value.science).toBe(3)
      expect(value.multipliers.science[0]).toBe(0.25)
    })
  })

  describe('units', () => {
    it('counts units by weight and by head', () => {
      const terrain = at(2, 2)
      terrain.units = makeUnits(me.name, { spearman: 10, catapult: 2 })

      const player = usePlayer()

      // catapult weight is 3
      expect(player.getUnitsCountByWeightInTerrain(terrain)).toBe(10 + 6)
      expect(player.getUnitsCountInTerrain(terrain)).toBe(12)
      expect(player.getAllUnitsCount(me)).toBe(16)
      expect(player.getUnitsCountInTerrain(at(0, 0))).toBe(0)
    })

    it('computes maintenance and cost of a recruit order', () => {
      const order = {
        spearman: 10,
        archer: 0,
        catapult: 1,
        dragon: 0,
        wall: 0,
        barrier: 0,
      }
      const player = usePlayer()

      expect(
        player.getUnitsMaintenanceInBaseResources(order, 'food')
      ).toBeCloseTo(10 * 0.3 + 0.7)
      expect(player.getUnitsCostInBaseResources(order, 'production')).toBe(
        10 * 3 + 10
      )
      expect(player.getUnitsCountInRecord(order)).toBe(11)
      expect(player.getUnitsCountInRecord()).toBe(0)
    })

    it('computes military capacity and power', () => {
      at(2, 2).units = makeUnits(me.name, { spearman: 10 })

      const player = usePlayer()

      // military academy level 1 gives 6 capacity
      expect(player.getMilitaryCapacity(me)).toBe(6)
      // (10 * 1.25 + 6 / 2) / 2 = 7.75
      expect(player.getMilitaryPower(me)).toBe('8')
    })

    it('lists squads that can move to a free neighbour', () => {
      at(2, 2).units = makeUnits(me.name, { spearman: 5 })

      const player = usePlayer()

      expect(player.getPossibleUnitsMove(me, at(2, 1))).toEqual([at(2, 2)])
      // not next to the squad
      expect(player.getPossibleUnitsMove(me, at(0, 0))).toEqual([])
      // owned by someone else
      expect(player.getPossibleUnitsMove(me, at(4, 2))).toEqual([])
    })

    it('does not move squads that already moved this round', () => {
      at(2, 2).units = makeUnits(me.name, { spearman: 5 })
      at(2, 2).units!.wasMoved = true

      expect(usePlayer().getPossibleUnitsMove(me, at(2, 1))).toEqual([])
    })

    it('lists squads that can attack an enemy neighbour', () => {
      at(3, 2).units = makeUnits(me.name, { spearman: 5 })
      at(4, 2).units = makeUnits(ia.name, { spearman: 5 })

      expect(usePlayer().getPossibleUnitsAttack(me, at(4, 2))).toEqual([
        at(3, 2),
      ])
    })

    it('does not attack allies or own territory', () => {
      at(3, 2).units = makeUnits(me.name, { spearman: 5 })
      me.players.allies.push(ia.name)

      const player = usePlayer()

      expect(player.getPossibleUnitsAttack(me, at(4, 2))).toEqual([])
      expect(player.getPossibleUnitsAttack(me, at(2, 2))).toEqual([])
    })
  })
})

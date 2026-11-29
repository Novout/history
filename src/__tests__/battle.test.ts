import { describe, expect, it } from 'vitest'
import { useBattle } from '../use/battle'
import { HistoryBattleRoundPlayer } from '../types/battle'
import { HistoryTerrain } from '../types/map'
import { makeCity, makeTerrain, makeUnits } from './helpers'

describe('useBattle', () => {
  describe('splitUnitsByStack', () => {
    it('splits a count into full stacks and a remainder', () => {
      const { splitUnitsByStack } = useBattle()

      expect(splitUnitsByStack(25, 10)).toEqual([10, 10, 5])
      expect(splitUnitsByStack(10, 10)).toEqual([10])
      expect(splitUnitsByStack(3, 1)).toEqual([1, 1, 1])
      expect(splitUnitsByStack(0, 10)).toEqual([])
    })
  })

  describe('getStack / getMaxCountByStack', () => {
    it('reads the stack size from the unit definition', () => {
      const { getStack } = useBattle()

      expect(getStack('spearman')).toBe(10)
      expect(getStack('catapult')).toBe(3)
      expect(getStack('dragon')).toBe(1)
      expect(getStack('wall')).toBe(1)
      expect(getStack('barrier')).toBe(1)
    })

    it('caps the units that fight in a round at three stacks', () => {
      const { getMaxCountByStack } = useBattle()

      expect(getMaxCountByStack(50, 'spearman')).toBe(30)
      expect(getMaxCountByStack(5, 'spearman')).toBe(5)
      expect(getMaxCountByStack(10, 'catapult')).toBe(9)
    })
  })

  describe('getUnitsCounter', () => {
    it('orders the attacker from the extra line to the front line', () => {
      const terrain = makeTerrain({
        units: makeUnits('A', {
          spearman: 4,
          archer: 3,
          catapult: 2,
          dragon: 1,
        }),
      })

      expect(useBattle().getUnitsCounter(terrain, 'attacker')).toEqual([
        ['dragon', 'extra', 1],
        ['catapult', 'destruction_line', 2],
        ['archer', 'back_line', 3],
        ['spearman', 'front_line', 4],
      ])
    })

    it('puts nothing in front of a city at wall level 0', () => {
      const terrain = makeTerrain({
        city: makeCity(),
        units: makeUnits('D', { spearman: 4 }),
      })

      const counter = useBattle().getUnitsCounter(terrain, 'defender')

      // no barrier: the units take the blows themselves
      expect(counter).toEqual([['spearman', 'front_line', 4]])
    })

    it('puts a wall in front of a defending city with walls', () => {
      const city = makeCity()
      city.structure.wall = 2
      const terrain = makeTerrain({ city, units: makeUnits('D') })

      expect(useBattle().getUnitsCounter(terrain, 'defender')[0]).toEqual([
        'wall',
        'wall',
        3,
      ])
    })

    it('has no wall outside of cities', () => {
      const terrain = makeTerrain({ units: makeUnits('D', { spearman: 1 }) })

      expect(useBattle().getUnitsCounter(terrain, 'defender')[0][0]).toBe(
        'spearman'
      )
    })
  })

  describe('getLineSequence', () => {
    it('returns the first line that still has units', () => {
      const { getLineSequence } = useBattle()

      expect(
        getLineSequence([
          ['archer', 'back_line', 1],
          ['spearman', 'front_line', 1],
        ])
      ).toBe('front_line')
      expect(getLineSequence([['archer', 'back_line', 1]])).toBe('back_line')
      expect(getLineSequence([['catapult', 'destruction_line', 1]])).toBe(
        'destruction_line'
      )
      expect(getLineSequence([])).toBe(false)
    })

    it('returns the extra line when only dragons are left', () => {
      expect(useBattle().getLineSequence([['dragon', 'extra', 1]])).toBe(
        'extra'
      )
    })
  })

  describe('damage', () => {
    const army: HistoryBattleRoundPlayer = [
      ['catapult', 'destruction_line', 2],
      ['spearman', 'front_line', 4],
    ]

    it('gives catapults their field attack against units', () => {
      // spearman attack 5 * 4 + catapult field attack 8 * 2
      expect(useBattle().getFieldAttack('catapult')).toBe(8)
      expect(useBattle().damageInUnits(army)).toBe(5 * 4 + 8 * 2)
    })

    it('uses each unit attack in the field otherwise', () => {
      expect(useBattle().getFieldAttack('spearman')).toBe(5)
      expect(useBattle().getFieldAttack('archer')).toBe(3)
      expect(useBattle().getFieldAttack('dragon')).toBe(35)
    })

    it('gives every unit its siege attack against a wall', () => {
      // catapult 35 * 2 + 4 spearmen * 1
      expect(useBattle().damageInWall(army)).toBe(70 + 4)
      // dragons break walls too, far better than foot soldiers
      expect(useBattle().damageInWall([['dragon', 'extra', 2]])).toBe(30)
    })

    it('makes a defender take less damage in a forest or a city', () => {
      const battle = useBattle()
      const hex = (type: 'plain' | 'forest', city = false) =>
        ({ type, city: city ? {} : undefined }) as HistoryTerrain

      expect(battle.getDefenseFactor(hex('plain'))).toBe(1)
      expect(battle.getDefenseFactor(hex('forest'))).toBe(0.9)
      expect(battle.getDefenseFactor(hex('plain', true))).toBe(0.85)
      expect(battle.getDefenseFactor(hex('forest', true))).toBeCloseTo(0.765)
    })

    it('limits damage to three stacks of each unit', () => {
      expect(useBattle().damageInUnits([['spearman', 'front_line', 100]])).toBe(
        5 * 30
      )
    })
  })

  describe('wallSet', () => {
    it('returns how many wall pieces were destroyed', () => {
      // barrier HP is 20: 40 damage destroys 2 of 3
      expect(useBattle().wallSet(['barrier', 'wall', 3], 40, 0)).toBe(2)
    })

    it('returns true when the whole wall falls', () => {
      expect(useBattle().wallSet(['barrier', 'wall', 3], 60, 0)).toBe(true)
      // wall level 1 HP is 50
      expect(useBattle().wallSet(['wall', 'wall', 3], 150, 1)).toBe(true)
    })
  })

  describe('killUnits', () => {
    it('removes units from the first group by HP', () => {
      const context: HistoryBattleRoundPlayer = [
        ['spearman', 'front_line', 5],
        ['archer', 'back_line', 3],
      ]

      // spearman HP is 18: 36 damage kills 2
      expect(useBattle().killUnits(36, context)).toEqual([
        ['spearman', 'front_line', 3],
        ['archer', 'back_line', 3],
      ])
    })

    it('drops the first group when all of it dies', () => {
      const context: HistoryBattleRoundPlayer = [
        ['spearman', 'front_line', 5],
        ['archer', 'back_line', 3],
      ]

      // 5 spearmen take 90: the 4 left over wound an archer (HP 7)
      const [archers] = useBattle().killUnits(94, context)

      expect(archers[0]).toBe('archer')
      expect(archers[2]).toBeCloseTo(3 - 4 / 7)
    })

    it('carries the damage left over to the next lines', () => {
      const context: HistoryBattleRoundPlayer = [
        ['spearman', 'front_line', 1],
        ['archer', 'back_line', 10],
        ['catapult', 'destruction_line', 2],
      ]

      // 18 kills the spearman, 70 the archers, 22 one catapult
      expect(useBattle().killUnits(18 + 70 + 22, context)).toEqual([
        ['catapult', 'destruction_line', 1],
      ])
      expect(useBattle().killUnits(1000, context)).toEqual([])
    })

    it('hits the front line first, whatever the order of the line-up', () => {
      // the attacker's line-up is shown dragons first
      const context: HistoryBattleRoundPlayer = [
        ['dragon', 'extra', 1],
        ['catapult', 'destruction_line', 1],
        ['archer', 'back_line', 2],
        ['spearman', 'front_line', 2],
      ]

      expect(useBattle().killUnits(36 + 14, context)).toEqual([
        ['dragon', 'extra', 1],
        ['catapult', 'destruction_line', 1],
      ])
    })
  })

  it('counts every unit left in a battle line-up', () => {
    expect(
      useBattle().getCounterUnitsInContext([
        ['spearman', 'front_line', 5],
        ['archer', 'back_line', 3],
      ])
    ).toBe(8)
    expect(useBattle().getCounterUnitsInContext([])).toBe(0)
  })

  it('generates a sample battle between two players', () => {
    const battle = useBattle().generateRandomBattle()

    expect(battle.isActive).toBe(true)
    expect(battle.attacker.owner).toBe('Player 1')
    expect(battle.defender.owner).toBe('Player 2')
    expect(battle.defender.city).toBeDefined()
    expect(battle.attacker.units?.spearman.count).toBe(24)
    expect(battle.defender.units?.archer.count).toBe(60)
  })
})

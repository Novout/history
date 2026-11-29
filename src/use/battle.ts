import {
  HistoryBattle,
  HistoryBattleLosses,
  HistoryBattleRoundPlayer,
  HistoryBattleRoundPlayerItem,
} from '../types/battle'
import { HistoryTerrain } from '../types/map'
import { HistoryUnitLineType, HistoryUnitType } from '../types/units'
import { useDefines } from './defines'
import COMBAT from '../defines/factors/combat.json'

/** A share of a unit this small is gone (floating point leftovers). */
const DEAD = 1e-6

/** The order in which the lines of a line-up take the blows. */
export const LINE_ORDER: HistoryUnitLineType[] = [
  'front_line',
  'back_line',
  'destruction_line',
  'extra',
]

export const useBattle = () => {
  const defines = useDefines()

  const generateRandomBattle = (): HistoryBattle => {
    const battle: HistoryBattle = {
      terrainId: 0,
      isActive: true,
      attacker: {
        id: 1,
        x: 1,
        y: 1,
        isColonizable: true,
        isAccessible: true,
        isAttachable: true,
        isSpecialHex: true,
        owner: 'Player 1',
        type: 'forest',
        structure: undefined,
        city: undefined,
        resources: {
          food: 0,
          production: 0,
          science: 0,
          influence: 0,
          multipliers: {
            food: 0,
            production: 0,
            science: 0,
            influence: 0,
          },
        },
        units: defines.getUnits(),
      },
      defender: {
        id: 1,
        x: 1,
        y: 1,
        isColonizable: true,
        isAccessible: true,
        isAttachable: true,
        isSpecialHex: true,
        owner: 'Player 2',
        type: 'forest',
        structure: undefined,
        city: {
          name: defines.getRandomCityName(),
          resources: {
            influence: 0,
            food: 1,
            production: 1,
            science: 1,
            multipliers: {
              influence: 1.0,
              food: 1.0,
              production: 1.0,
              science: 1.0,
            },
          },
          structure: {
            townHall: 1,
            wall: 0,
            militaryAcademy: 1,
          },
        },
        resources: {
          food: 0,
          production: 0,
          science: 0,
          influence: 0,
          multipliers: {
            food: 0,
            production: 0,
            science: 0,
            influence: 0,
          },
        },
        units: defines.getUnits(),
      },
    }

    battle.attacker.units!.spearman.count = 24
    battle.attacker.units!.archer.count = 0
    battle.attacker.units!.catapult.count = 10
    battle.attacker.units!.dragon.count = 2

    battle.defender.units!.spearman.count = 40
    battle.defender.units!.archer.count = 60
    battle.defender.units!.catapult.count = 10
    battle.defender.units!.dragon.count = 10

    return battle
  }

  const splitUnitsByStack = (count: number, stack: number): number[] => {
    const arr: number[] = []
    let counter = 0

    while (count > 0) {
      if (counter >= stack) {
        arr.push(counter)

        counter = 0
      }

      count--
      counter++
    }

    if (counter > 0) arr.push(counter)

    return arr
  }

  /** Barrier (level 0) or wall define of a city wall level. */
  const getWallDefineByLevel = (level: number) =>
    level > 0 ? defines.getWallDefine() : defines.getBarrierDefine()

  /** HP of one wall piece: the barrier at level 0, then wall levels 1 to 5. */
  const getWallHP = (level: number): number => {
    const { HP } = getWallDefineByLevel(level)

    return HP[Math.min(Math.max(level - 1, 0), HP.length - 1)]
  }

  /** Damage one wall piece deals to the attackers each battle round. */
  const getWallAttack = (level: number): number => {
    const { attack } = getWallDefineByLevel(level)

    return attack[Math.min(Math.max(level - 1, 0), attack.length - 1)]
  }

  const getUnitsCounter = (
    terrain: HistoryTerrain,
    type: 'attacker' | 'defender'
  ): HistoryBattleRoundPlayer => {
    const units: unknown[][] = !terrain.units
      ? []
      : type === 'attacker'
        ? [
            ['dragon', 'extra', terrain.units!.dragon.count],
            ['catapult', 'destruction_line', terrain.units!.catapult.count],
            ['archer', 'back_line', terrain.units!.archer.count],
            ['spearman', 'front_line', terrain.units!.spearman.count],
          ]
        : [
            ['spearman', 'front_line', terrain.units!.spearman.count],
            ['archer', 'back_line', terrain.units!.archer.count],
            ['catapult', 'destruction_line', terrain.units!.catapult.count],
            ['dragon', 'extra', terrain.units!.dragon.count],
          ]

    // empty lines would soak up a whole round of damage in killUnits
    const lineUp = (units as HistoryBattleRoundPlayer).filter(
      ([, , count]) => count > 0
    )

    // a city fights behind its wall; at level 0 it has none, and its units
    // take the blows themselves
    if (type === 'defender' && terrain.city && terrain.city.structure.wall > 0)
      lineUp.unshift(['wall', 'wall', 3])

    return lineUp
  }

  const getLineSequence = (
    context: HistoryBattleRoundPlayer
  ): HistoryUnitLineType | false => {
    const asFrontLine = asType(context, 'front_line')

    if (!asFrontLine) {
      const asBackLine = asType(context, 'back_line')

      if (!asBackLine) {
        const asDestructionLine = asType(context, 'destruction_line')

        if (!asDestructionLine) {
          const asExtraLine = asType(context, 'extra')

          if (!asExtraLine) {
            return false
          } else {
            return 'extra'
          }
        } else {
          return 'destruction_line'
        }
      } else {
        return 'back_line'
      }
    }

    return 'front_line'
  }

  const asType = (
    context: HistoryBattleRoundPlayer,
    type: HistoryUnitLineType
  ) => {
    return context.find(([_, target]) => {
      if (target === type) return true

      return false
    })
  }

  /**
   * Damage one unit deals to other units: its attack, or its field attack
   * when `factors/combat.json` gives one (a catapult, built for walls, hits
   * troops for 8 instead of its 35).
   */
  const getFieldAttack = (type: HistoryUnitType): number => {
    const field = (COMBAT.fieldAttack as Partial<Record<string, number>>)[type]

    if (field !== undefined) return field

    const unit = (defines.getUnits() as Record<string, any>)[type]

    return typeof unit?.attack === 'number' ? unit.attack : 0
  }

  /**
   * Damage one unit deals to a wall piece (`factors/combat.json`): catapults
   * the most, dragons a good share, foot soldiers little.
   */
  const getSiegeAttack = (type: HistoryUnitType): number =>
    (COMBAT.siegeAttack as Partial<Record<string, number>>)[type] ?? 1

  /** Attacker damage to a city wall: each fighting unit's siege attack. */
  const damageInWall = (context: HistoryBattleRoundPlayer) =>
    context.reduce(
      (val, [type, line, count]) =>
        line === 'wall'
          ? val
          : val + getSiegeAttack(type) * getMaxCountByStack(count, type),
      0
    )

  /** Damage a line-up deals to units: each fighting unit's field attack. */
  const damageInUnits = (context: HistoryBattleRoundPlayer) =>
    context.reduce(
      (val, [type, line, count]) =>
        line === 'wall'
          ? val
          : val + getFieldAttack(type) * getMaxCountByStack(count, type),
      0
    )

  /** Defender damage while the wall stands: the units plus the wall pieces. */
  /**
   * Whether a unit can shoot over its city's wall
   * (`factors/combat.json` `rangedBehindWall`: archers and catapults).
   */
  const isRanged = (type: HistoryUnitType) =>
    (COMBAT.rangedBehindWall as string[]).includes(type)

  /**
   * Defender damage while the wall stands: the wall pieces, plus only the
   * units that shoot over it (archers, catapults). Spearmen and dragons wait
   * behind the wall until it falls.
   */
  const damageInUnitsWithWall = (
    context: HistoryBattleRoundPlayer,
    wallLevel: number
  ) =>
    context.reduce(
      (val, [type, line, count]) =>
        line === 'wall'
          ? val + getWallAttack(wallLevel) * getFighting(count)
          : isRanged(type)
            ? val + getFieldAttack(type) * getMaxCountByStack(count, type)
            : val,
      0
    )

  /**
   * Share of the damage a defender's units take on their hex
   * (`factors/combat.json` `defense`): less in a forest and in a city, and
   * both together in a city on a forest.
   */
  const getDefenseFactor = (terrain: HistoryTerrain): number => {
    const defense = COMBAT.defense as Partial<Record<string, number>>

    return (
      (terrain.city ? (defense.city ?? 1) : 1) * (defense[terrain.type] ?? 1)
    )
  }

  /**
   * Wall pieces destroyed by the damage, or true when the whole wall falls.
   * Like units, a piece can be left damaged (a fraction), so small hits add up.
   */
  const wallSet = (
    [_type, _line, count]: HistoryBattleRoundPlayerItem,
    damage: number,
    wallLevel: number
  ): number | true => {
    const kill = damage / getWallHP(wallLevel)

    if (kill >= count) {
      return true
    }

    return kill
  }

  const getHPByType = (type: HistoryUnitType) => {
    const units = defines.getUnits()

    // @ts-expect-error
    const target: HistoryUnit<type> = units[type]

    return target.HP
  }

  /**
   * Fighting units of a line: a wounded unit (a fraction left) still fights
   * with all its strength. Counting it by its fraction made even battles
   * shrink both sides by the same share forever (6 spearmen x 6 spearmen:
   * 4.33, 3.13, ... never 0), with one "unit" left on each side.
   */
  const getFighting = (count: number) =>
    count <= DEAD ? 0 : Math.ceil(count - DEAD)

  /**
   * The entry of the line-up that takes the next blow: the first line still
   * standing in `LINE_ORDER` (front line first), whatever the order the
   * line-up is shown in.
   */
  const getTarget = (context: HistoryBattleRoundPlayer) => {
    for (const line of LINE_ORDER) {
      const index = context.findIndex(([, l, count]) => l === line && count > 0)

      if (index >= 0) return index
    }

    return -1
  }

  /**
   * Deals `damage` to a line-up: the front line first, and what is left once
   * a line falls goes on to the next one (back line, siege, dragons). It
   * used to stop at the first line, so a single spearman in front soaked a
   * whole round of damage.
   */
  const killUnits = (damage: number, context: HistoryBattleRoundPlayer) => {
    let left = damage

    while (left > DEAD) {
      const index = getTarget(context)

      if (index < 0) break

      const [type, line, count] = context[index]
      const HP = getHPByType(type)
      const kill = left / HP

      // what is left below DEAD is rounding noise, not a wounded unit
      if (kill >= count - DEAD) {
        left -= count * HP
        context.splice(index, 1)
      } else {
        context[index] = [type, line, count - kill]
        left = 0
      }
    }

    return context
  }

  const getStack = (type: HistoryUnitType): number => {
    const unit = defines.getUnits() as Record<any, any>

    if (type === 'wall' || type === 'barrier') return 1

    return unit[type].stack
  }

  const getMaxCountByStack = (count: number, type: HistoryUnitType) => {
    const stack = getStack(type) * 3
    const fighting = getFighting(count)

    return fighting <= stack ? fighting : stack
  }

  const getCounterUnitsInContext = (context: HistoryBattleRoundPlayer) => {
    return context.reduce((sum, val) => {
      return (sum += val[2])
    }, 0)
  }

  /**
   * Units still standing per type. Damage can leave a fraction of a unit: a
   * wounded unit is still standing, so counts round up.
   */
  const getAliveByType = (
    context: HistoryBattleRoundPlayer
  ): HistoryBattleLosses => {
    const alive: HistoryBattleLosses = {}

    context.forEach(([type, _, count]) => {
      alive[type] = (alive[type] || 0) + Math.ceil(Math.max(count, 0))
    })

    return alive
  }

  /** Units per type in `before` that are no longer in `after`. */
  const getLosses = (
    before: HistoryBattleLosses,
    after: HistoryBattleLosses
  ): HistoryBattleLosses => {
    const losses: HistoryBattleLosses = {}

    ;(Object.keys(before) as HistoryUnitType[]).forEach((type) => {
      const lost = (before[type] || 0) - (after[type] || 0)

      if (lost > 0) losses[type] = lost
    })

    return losses
  }

  /** Makes the squad on the map match the units left in its battle line-up. */
  const syncSquad = (
    terrain: HistoryTerrain,
    context: HistoryBattleRoundPlayer
  ) => {
    if (!terrain.units) return

    const alive = getAliveByType(context)

    ;(['spearman', 'archer', 'catapult', 'dragon'] as const).forEach((type) => {
      terrain.units![type].count = alive[type] || 0
    })
  }

  return {
    getAliveByType,
    getLosses,
    syncSquad,
    generateRandomBattle,
    splitUnitsByStack,
    getUnitsCounter,
    getLineSequence,
    getTarget,
    asType,
    damageInWall,
    damageInUnits,
    damageInUnitsWithWall,
    getFieldAttack,
    isRanged,
    getSiegeAttack,
    getDefenseFactor,
    wallSet,
    getWallHP,
    getWallAttack,
    killUnits,
    getStack,
    getMaxCountByStack,
    getFighting,
    getCounterUnitsInContext,
  }
}

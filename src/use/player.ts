import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import {
  HistoryResourcesType,
  HistoryTerrain,
  HistoryTerrainStructure,
} from '../types/map'
import { HistoryPlayer } from '../types/player'
import { useUtils } from './utils'
import { useDefines } from './defines'
import { HistoryUnitType } from '../types/units'
import COST_DEFINE from '../defines/cost.json'
import CITY_DEFINE from '../defines/city.json'
import { HistoryContainer } from '../types/sprite'
import { useNation } from './nation'
import { useTrade } from './trade'
import { useTechnology } from './technology'
import { useWonders } from './wonders'
import { useMarvels } from './marvels'
import { useReligion } from './religion'
import { useNaturals } from './naturals'
import { RIVER_FOOD_BONUS } from './rivers'
import { getRate } from './rates'

export const usePlayer = () => {
  const APP = useApplicationStore()

  const utils = useUtils()
  const defines = useDefines()

  const isFogTerrain = (terrain: HistoryTerrain): boolean => {
    const index = APP.terrain.indexOf(terrain)
    const target = APP.terrainContainer?.children[index] as HistoryContainer

    const fog = target.children.find((c) => c.type === 'fog')

    return !!fog
  }

  const isAdjacentTerritory = (
    player: HistoryPlayer | null,
    target: HistoryTerrain
  ): boolean => {
    if (player === null) return false

    const isAdjacent = getTerritories(player).find((t) =>
      utils.isAdjacentHex(t, target)
    )

    return !!isAdjacent
  }

  const isAdjacentUnitOwnerTerritory = (
    player: HistoryPlayer | null,
    target: HistoryTerrain
  ) => {
    if (player === null) return false

    const isAdjacent = getUnitsTerritories(player).find(
      (t) => utils.isAdjacentHex(t, target) || t === target
    )

    return isAdjacent
  }

  const isKnownPlayer = (p1: HistoryPlayer, name: string) => {
    return p1.players.known.includes(name)
  }

  const isBarbarian = (name: string) => {
    return name.includes('Bárbaro')
  }

  const getPlayer = (name: string): HistoryPlayer | false => {
    if (isBarbarian(name))
      return APP.barbarians.find((p) => p.name === name) || false

    return APP.player?.name === name
      ? (APP.player as HistoryPlayer)
      : APP.IA.find((p) => p.name === name) || false
  }

  const getAllPlayers = (): HistoryPlayer[] => {
    return [APP.player as HistoryPlayer, ...APP.IA, ...APP.barbarians]
  }

  const getTerritories = (player: HistoryPlayer | null) => {
    if (player === null) return []

    return APP.terrain.filter((t) => t.owner === player.name)
  }

  const getAllAdjacentTerritories = (player: HistoryPlayer | null) => {
    if (player === null) return []

    // the player's land is listed once, not again for every hex of the map
    const owned = getTerritories(player)

    return APP.terrain.filter(
      (f) =>
        f.owner !== player.name && owned.some((t) => utils.isAdjacentHex(t, f))
    )
  }

  const getCityTerritories = (player: HistoryPlayer | null) => {
    if (player === null) return []

    return getTerritories(player).filter((t) => t.city)
  }

  const getUnitsTerritories = (player: HistoryPlayer | null) => {
    if (player === null) return []

    return APP.terrain.filter((t) => t.units && t.units.owner === player.name)
  }

  const getAllCityTerritories = () => {
    return APP.terrain.filter((t) => t.city)
  }

  /**
   * A player's multiplier for a resource: its own (nation, technologies) plus
   * the global bonus of every structure it owns (the Academia's
   * science, level 0 of the building's `multipliers`).
   */
  const getMultiplier = (
    player: HistoryPlayer,
    resource: HistoryResourcesType
  ): number =>
    getTerritories(player).reduce((sum, t) => {
      if (!t.structure) return sum

      const bonus = defines.getStructureDefine(t.structure)?.multipliers?.[
        resource
      ]?.[0]

      return sum + (bonus || 0)
    }, player.resources.multipliers[resource])

  /**
   * Food or production a hex of the player yields each round, before the
   * multipliers: the city (terrain, city and town hall) or the structure on
   * it. Bare annexed land yields nothing. A hex already yielding at least 1
   * gets the technology bonus (Agricultura, Metais Pesados).
   */
  const getTerritoryYield = (
    player: HistoryPlayer | null,
    terrain: HistoryTerrain,
    resource: 'food' | 'production' | 'science'
  ): number => {
    // a nation that lives off a terrain (Boreal: snow) gets its yield from
    // every hex of it, built on or not
    const nationYield =
      resource === 'science'
        ? undefined
        : useNation().getTerrainYield(player, terrain.type)?.[resource]
    // a river adds its food to the nation's own yield too
    const own =
      nationYield === undefined
        ? undefined
        : nationYield +
          (resource === 'food' && terrain.river ? RIVER_FOOD_BONUS : 0)

    const base =
      (terrain.city
        ? (own ?? terrain.resources[resource]) +
          terrain.city.resources[resource] +
          // the town hall adds food and production, not science
          (resource === 'science' ? 0 : terrain.city.structure.townHall)
        : (own ?? 0)) +
      (terrain.structure
        ? getStructureValue(terrain, terrain.structure)[resource]
        : 0)

    return base >= 1
      ? base + useTechnology().getTileYieldBonus(player, resource)
      : base
  }

  const getFood = (player: HistoryPlayer | null) => {
    if (player === null) return 0

    const add =
      getTerritories(player).reduce(
        (sum, t) => sum + getTerritoryYield(player, t, 'food'),
        0
      ) * getMultiplier(player, 'food')

    const sub = getUnitsMaintenance(player, 'food')

    // the game's food rate scales what comes in, not the upkeep
    return (
      (add +
        useTrade().getTradeBonus(player).food +
        useWonders().getWonderBonus(player, 'food')) *
        getRate('food') -
      sub
    )
  }

  const getProduction = (player: HistoryPlayer | null) => {
    if (player === null) return 0

    const add =
      getTerritories(player).reduce(
        (sum, t) => sum + getTerritoryYield(player, t, 'production'),
        0
      ) * getMultiplier(player, 'production')

    const sub = getUnitsMaintenance(player, 'production')

    return (
      (add +
        useTrade().getTradeBonus(player).production +
        useWonders().getWonderBonus(player, 'production')) *
        getRate('production') -
      sub
    )
  }

  const getInfluence = (player: HistoryPlayer | null) => {
    if (player === null) return 0.0

    // the base, plus what buildings give (the Altar)
    const buildings = getTerritories(player).reduce(
      (sum, t) =>
        sum + (t.structure ? getStructureValue(t, t.structure).influence : 0),
      0
    )
    const add =
      (player.influenceBase + buildings) * getMultiplier(player, 'influence')

    const sub = getUnitsMaintenance(player, 'influence')

    return (
      (add + useWonders().getWonderBonus(player, 'influence')) *
        getRate('influence') -
      sub
    )
  }

  const getScience = (player: HistoryPlayer | null) => {
    if (player === null) return 0

    // each hex's science; Educação adds 1 to every hex already making some
    const add =
      getTerritories(player).reduce(
        (sum, t) => sum + getTerritoryYield(player, t, 'science'),
        0
      ) * getMultiplier(player, 'science')

    const sub = getUnitsMaintenance(player, 'science')

    return (
      (add +
        useWonders().getWonderBonus(player, 'science') +
        useTechnology().getPerRoundBonus(player, 'science')) *
        getRate('science') -
      sub
    )
  }

  /**
   * Units a city adds to its owner's military capacity: each level of its
   * military academy (src/defines/city.json).
   */
  const getCityMilitaryCapacity = (terrain: HistoryTerrain): number =>
    terrain.city
      ? terrain.city.structure.militaryAcademy *
        CITY_DEFINE.militaryCapacityPerAcademy
      : 0

  /** Military capacity a building on a hex adds (the Centro Militar). */
  const getStructureMilitaryCapacity = (terrain: HistoryTerrain): number =>
    terrain.structure
      ? (defines.getStructureDefine(terrain.structure)?.militaryCapacity?.[0] ??
        0)
      : 0

  /**
   * Share added to the whole military capacity by the player's buildings
   * (Academia Militar +20% each; they add up).
   */
  const getMilitaryCapacityMultiplier = (player: HistoryPlayer | null) =>
    player
      ? getTerritories(player).reduce(
          (sum, t) =>
            sum +
            (t.structure
              ? (defines.getStructureDefine(t.structure)
                  ?.militaryCapacityMultiplier?.[0] ?? 0)
              : 0),
          0
        )
      : 0

  const getMilitaryCapacity = (player: HistoryPlayer | null) => {
    if (player === null) return 0

    const base = getTerritories(player).reduce(
      (sum, t) =>
        sum + getCityMilitaryCapacity(t) + getStructureMilitaryCapacity(t),
      // the marvels' military capacity is flat, like the nation's
      player.militaryCapability +
        useMarvels().getMarvelBonus(player, 'militaryCapacity') +
        useReligion().getReligionBonus(player, 'militaryCapacity') +
        useNaturals().getNaturalBonus(player, 'militaryCapacity')
    )

    // the game's military capacity rate scales it all
    return Math.floor(
      base *
        (1 + getMilitaryCapacityMultiplier(player)) *
        getRate('militaryCapacity')
    )
  }

  const getBaseStructureCost = (type: HistoryTerrainStructure) => {
    switch (type) {
      case 'farm':
        return {
          food: COST_DEFINE.CONSTRUCTION_FARM_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_FARM_UPGRADE_PRODUCTION[0],
        }
      case 'lumber':
        return {
          food: COST_DEFINE.CONSTRUCTION_LUMBER_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_LUMBER_UPGRADE_PRODUCTION[0],
        }
      case 'theater':
        return {
          food: COST_DEFINE.CONSTRUCTION_THEATER_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_THEATER_UPGRADE_PRODUCTION[0],
        }
      case 'quarry':
        return {
          food: COST_DEFINE.CONSTRUCTION_QUARRY_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_QUARRY_UPGRADE_PRODUCTION[0],
        }
      case 'fishery':
        return {
          food: COST_DEFINE.CONSTRUCTION_FISHERY_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_FISHERY_UPGRADE_PRODUCTION[0],
        }
      case 'market':
        return {
          food: COST_DEFINE.CONSTRUCTION_MARKET_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_MARKET_UPGRADE_PRODUCTION[0],
        }
      case 'military_center':
        return {
          food: COST_DEFINE.CONSTRUCTION_MILITARY_CENTER_UPGRADE_FOOD[0],
          production:
            COST_DEFINE.CONSTRUCTION_MILITARY_CENTER_UPGRADE_PRODUCTION[0],
        }
      case 'military_academy':
        return {
          food: COST_DEFINE.CONSTRUCTION_MILITARY_ACADEMY_UPGRADE_FOOD[0],
          production:
            COST_DEFINE.CONSTRUCTION_MILITARY_ACADEMY_UPGRADE_PRODUCTION[0],
        }
      case 'altar':
        return {
          food: COST_DEFINE.CONSTRUCTION_ALTAR_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_ALTAR_UPGRADE_PRODUCTION[0],
        }
      case 'academy':
        return {
          food: COST_DEFINE.CONSTRUCTION_ACADEMY_UPGRADE_FOOD[0],
          production: COST_DEFINE.CONSTRUCTION_ACADEMY_UPGRADE_PRODUCTION[0],
        }
    }
  }

  /** Building cost, with the `player`'s nation discount when given. */
  const getStructureCost = (
    type: HistoryTerrainStructure,
    player?: HistoryPlayer | null
  ) => {
    const cost = getBaseStructureCost(type)
    const factor = useNation().getBonus(player, 'structureCost')

    return {
      food: Math.round(cost.food * factor),
      production: Math.round(cost.production * factor),
    }
  }

  const getStructureValue = (
    terrain: HistoryTerrain,
    type: HistoryTerrainStructure
  ) => {
    const define = defines.getStructureDefine(type)

    return {
      food: define?.resources?.food
        ? terrain.resources.food + define?.resources?.food[0] || 0.0
        : 0.0,
      production: define?.resources?.production
        ? terrain.resources.production + define?.resources?.production[0] || 0.0
        : 0.0,
      influence: define?.resources?.influence
        ? terrain.resources.influence + define?.resources?.influence[0] || 0.0
        : 0.0,
      science: define?.resources?.science
        ? terrain.resources.science + define?.resources?.science[0] || 0.0
        : 0.0,
      multipliers: define?.multipliers || undefined,
    }
  }

  const getBestCaseTerritory = (tr: HistoryTerrain[]) => {
    return tr.reduce((a1, a2) => {
      const t1: number =
        a1.resources.food +
        a1.resources.production +
        a1.resources.science +
        a1.resources.influence
      const t2: number =
        a2.resources.food +
        a2.resources.production +
        a2.resources.science +
        a2.resources.influence

      const max = Math.max(t1, t2)

      return max === t1 ? a1 : a2
    })
  }

  const getEconomicPower = (player: HistoryPlayer | null): string => {
    if (!player) return '0'

    const tr = getTerritories(player)

    const resourcesPerTurn =
      getFood(player) * 2.0 +
      getProduction(player) * 2.0 +
      getInfluence(player) * 2.0 +
      getScience(player) * 2.0

    const resourcesBase =
      (player.resources.food +
        player.resources.influence +
        player.resources.production +
        player.resources.science) /
      20.0

    const cities = getCityTerritories(player).reduce((acc, t) => {
      return (acc += (t.city?.structure?.townHall || 0.0) * 5.0)
    }, 0)

    const territories = tr.length

    const structures = tr.reduce((acc, t) => {
      return (acc += t.structure ? 3.0 : 0.0)
    }, 0.0)

    const result =
      resourcesPerTurn + resourcesBase + cities + territories + structures

    return (result / 2).toFixed(0)
  }

  const getUnitsCost = (
    player: HistoryPlayer | null,
    resource: HistoryResourcesType
  ) => {
    if (!player) return 0.0

    const tr = getTerritories(player)

    return tr.reduce((sum, t) => {
      return (sum += getUnitsCostInTerrain(t, resource))
    }, 0.0)
  }

  const getUnitsMaintenance = (
    player: HistoryPlayer | null,
    resource: HistoryResourcesType
  ): number => {
    if (!player) return 0.0

    return APP.terrain.reduce((sum, t) => {
      return (sum +=
        t.units?.owner === player.name
          ? getUnitsMaintenanceInTerrain(t, resource)
          : 0)
    }, 0.0)
  }

  const getUnitsMaintenanceInTerrain = (
    terrain: HistoryTerrain,
    resource: HistoryResourcesType
  ): number => {
    if (!terrain.units) return 0.0

    return (
      terrain.units.archer.maintenance[resource] * terrain.units.archer.count +
      terrain.units.spearman.maintenance[resource] *
        terrain.units.spearman.count +
      terrain.units.catapult.maintenance[resource] *
        terrain.units.catapult.count +
      terrain.units.dragon.maintenance[resource] * terrain.units.dragon.count
    )
  }

  const getUnitsMaintenanceInBase = (
    { spearman, archer, catapult, dragon }: Record<HistoryUnitType, number>,
    resource: HistoryResourcesType
  ): Record<HistoryUnitType, number> => {
    const define = defines.getUnits()

    return {
      spearman: spearman * define.spearman.maintenance[resource],
      archer: archer * define.archer.maintenance[resource],
      catapult: catapult * define.catapult.maintenance[resource],
      dragon: dragon * define.dragon.maintenance[resource],
    } as Record<HistoryUnitType, number>
  }

  const getUnitsMaintenanceInBaseResources = (
    units: Record<HistoryUnitType, number>,
    resource: HistoryResourcesType
  ): number => {
    const values = getUnitsMaintenanceInBase(units, resource)

    return Object.values(values).reduce((sum, val) => {
      return (sum += val)
    }, 0)
  }

  const getUnitsCostInTerrain = (
    terrain: HistoryTerrain,
    resource: HistoryResourcesType
  ) => {
    if (!terrain.units) return 0.0

    return (
      terrain.units.archer.cost[resource] +
      terrain.units.spearman.cost[resource] +
      terrain.units.catapult.cost[resource] +
      terrain.units.dragon.cost[resource]
    )
  }

  const getUnitsCostInBase = (
    { spearman, archer, catapult, dragon }: Record<HistoryUnitType, number>,
    resource: HistoryResourcesType
  ): Record<HistoryUnitType, number> => {
    const define = defines.getUnits()

    return {
      spearman: spearman * define.spearman.cost[resource],
      archer: archer * define.archer.cost[resource],
      catapult: catapult * define.catapult.cost[resource],
      dragon: dragon * define.dragon.cost[resource],
    } as Record<HistoryUnitType, number>
  }

  const getUnitsCostInBaseResources = (
    units: Record<HistoryUnitType, number>,
    resource: HistoryResourcesType
  ): number => {
    const values = getUnitsCostInBase(units, resource)

    return Object.values(values).reduce((sum, val) => {
      return (sum += val)
    }, 0)
  }

  const getAllUnitsCount = (player: HistoryPlayer | null): number => {
    if (!player) return 0

    return APP.terrain.reduce((sum, t) => {
      return (sum +=
        t.units?.owner === player.name ? getUnitsCountByWeightInTerrain(t) : 0)
    }, 0)
  }

  const getUnitsCountByWeightInTerrain = (terrain: HistoryTerrain): number => {
    if (!terrain.units) return 0

    return (
      terrain.units.archer.count * terrain.units.archer.weight +
      terrain.units.spearman.count * terrain.units.spearman.weight +
      terrain.units.catapult.count * terrain.units.catapult.weight +
      terrain.units.dragon.count * terrain.units.dragon.weight
    )
  }

  const getUnitsCountInTerrain = (terrain: HistoryTerrain): number => {
    if (!terrain.units) return 0

    return (
      terrain.units.archer.count +
      terrain.units.spearman.count +
      terrain.units.catapult.count +
      terrain.units.dragon.count
    )
  }

  const getUnitsCountInRecord = (units?: Record<HistoryUnitType, number>) => {
    if (!units) return 0

    return units.archer + units.spearman + units.catapult + units.dragon
  }

  /**
   * Military capacity an order uses: each unit by its weight (a catapult 3,
   * a dragon 5), like the army on the map.
   */
  const getUnitsWeightInRecord = (
    units?: Record<HistoryUnitType, number>
  ): number => {
    if (!units) return 0

    const define = defines.getUnits()

    return (['spearman', 'archer', 'catapult', 'dragon'] as const).reduce(
      (sum, type) => sum + (units[type] || 0) * define[type].weight,
      0
    )
  }

  const getMilitaryPower = (player: HistoryPlayer | null): string => {
    if (!player) return '0'

    const troops = getAllUnitsCount(player) * 1.25

    const capacity = getMilitaryCapacity(player) / 2.0

    const result = troops + capacity

    return (result / 2).toFixed(0)
  }

  /** A squad that can still act this round: not moved, not fighting, not empty. */
  /**
   * Whether the player's squads may stand on a hex: land they can walk, or
   * water once they know Navegação.
   */
  const canEnter = (
    player: HistoryPlayer | null | undefined,
    to: HistoryTerrain
  ): boolean =>
    to.isAccessible ||
    (to.type === 'water' &&
      useTechnology().isUnlocked(player, { kind: 'feature', id: 'navigation' }))

  const isSquadReady = (player: HistoryPlayer | null, from: HistoryTerrain) =>
    !!player &&
    !player.isBarbarian &&
    from.units?.owner === player.name &&
    !from.units.wasMoved &&
    !from.units.inCombat &&
    getUnitsCountInTerrain(from) > 0

  /**
   * Squads raised in cities march once per round to an adjacent hex that is
   * accessible, free of other squads and either unowned or the player's own.
   */
  const canMarch = (
    player: HistoryPlayer | null,
    from: HistoryTerrain,
    to: HistoryTerrain
  ): boolean =>
    isSquadReady(player, from) &&
    utils.isAdjacentHex(from, to) &&
    canEnter(player, to) &&
    !to.units &&
    (!to.owner || to.owner === player!.name) &&
    // a city under siege only fights with the walls it had
    !useBattleStore().battles.some((b) => b.isActive && b.defender.id === to.id)

  /** Hexes the squad on `from` can march to this round. */
  const getSquadMoves = (
    player: HistoryPlayer | null,
    from: HistoryTerrain
  ): HistoryTerrain[] => APP.terrain.filter((to) => canMarch(player, from, to))

  /** Hexes the squad on `from` can attack this round. */
  const getSquadAttacks = (
    player: HistoryPlayer | null,
    from: HistoryTerrain
  ): HistoryTerrain[] => {
    if (!isSquadReady(player, from)) return []

    return APP.terrain.filter((to) => {
      if (!utils.isAdjacentHex(from, to) || !canEnter(player, to)) return false
      // a hex already fighting a battle cannot be attacked again
      if (useBattleStore().isEngaged(to)) return false

      const owner = to.units ? to.units.owner : to.owner

      return (
        !!owner &&
        owner !== player!.name &&
        !player!.players.allies.includes(owner)
      )
    })
  }

  const getPossibleUnitsMove = (
    player: HistoryPlayer | null,
    terrain: HistoryTerrain
  ): HistoryTerrain[] => {
    return APP.terrain.filter((tr) => canMarch(player, tr, terrain))
  }

  const getPossibleUnitsAttack = (
    player: HistoryPlayer | null,
    terrain: HistoryTerrain
  ): HistoryTerrain[] => {
    if (!player) return []

    if (
      player.name === terrain.units?.owner ||
      player.players.allies.includes(terrain.owner || '') ||
      terrain.owner === player.name
    )
      return []

    const possibleAttack = APP.terrain
      .filter(
        (tr) =>
          utils.isAdjacentHex(tr, terrain) &&
          getUnitsCountInTerrain(tr) > 0 &&
          !tr.units?.wasMoved
      )
      .filter((tr) => tr.units && tr.units.owner === player.name)

    return possibleAttack
  }

  return {
    canEnter,
    getMultiplier,
    getCityMilitaryCapacity,
    getStructureMilitaryCapacity,
    getTerritoryYield,
    isFogTerrain,
    isAdjacentTerritory,
    isAdjacentUnitOwnerTerritory,
    isKnownPlayer,
    isBarbarian,
    getPlayer,
    getAllPlayers,
    getAllAdjacentTerritories,
    getCityTerritories,
    getAllCityTerritories,
    getUnitsCountByWeightInTerrain,
    getUnitsTerritories,
    getTerritories,
    getInfluence,
    getFood,
    getProduction,
    getScience,
    getMilitaryCapacity,
    getMilitaryCapacityMultiplier,
    getStructureCost,
    getStructureValue,
    getBestCaseTerritory,
    getEconomicPower,
    getUnitsMaintenance,
    getUnitsMaintenanceInTerrain,
    getUnitsMaintenanceInBase,
    getUnitsMaintenanceInBaseResources,
    getUnitsCost,
    getUnitsCostInTerrain,
    getUnitsCostInBase,
    getUnitsCostInBaseResources,
    getAllUnitsCount,
    getUnitsCountInRecord,
    getUnitsWeightInRecord,
    getUnitsCountInTerrain,
    getMilitaryPower,
    getPossibleUnitsMove,
    getPossibleUnitsAttack,
    isSquadReady,
    canMarch,
    getSquadMoves,
    getSquadAttacks,
  }
}

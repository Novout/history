import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import {
  HistoryTerrain,
  HistoryTerrainStructure,
  HistoryTerrainType,
  HistoryTerrainUnits,
} from '../types/map'
import { HistoryPlayer, HistoryPlayerIA } from '../types/player'
import {
  HistoryIADifficulty,
  HistoryIAPersonality,
  HistoryIARecruitOrder,
} from '../types/ia'
import COST_DEFINE from '../defines/cost.json'
import DEFAULT_PERSONALITY from '../defines/factors/default.json'
import DIFFICULTY_DEFINE from '../defines/factors/difficulty.json'
import { useOptionsState } from '../store/options'
import { useDefines } from './defines'
import { OPINION, useDiplomacy } from './diplomacy'
import { usePlayer } from './player'
import { useTrade } from './trade'
import { useRecruit } from './recruit'
import { useTechnology } from './technology'
import { HistoryTechnologyId } from '../types/technology'
import { useUtils } from './utils'
import { useBattle } from './battle'
import { GOLD_DEFINE, useGold } from './gold'
import { useConstruction } from './construction'
import { useMarvels } from './marvels'
import { useCulture } from './culture'
import { useVictory, VICTORY } from './victory'
import { useNaturals } from './naturals'
import { RELIGION, useReligion } from './religion'

type SquadUnitType = 'spearman' | 'archer' | 'catapult' | 'dragon'

const SQUAD_UNIT_TYPES: SquadUnitType[] = [
  'spearman',
  'archer',
  'catapult',
  'dragon',
]

// The building the IA puts on each terrain type.
const STRUCTURE_BY_TERRAIN: Partial<
  Record<HistoryTerrainType, HistoryTerrainStructure>
> = {
  plain: 'farm',
  forest: 'lumber',
  water: 'fishery',
  // land with nothing else to give hosts the academies
  snow: 'academy',
  // influence for annexing more land
  tundra: 'altar',
  // barren sand: the same, influence
  desert: 'altar',
  stone: 'quarry',
}

// Economy first, then the army, then trade and the late technologies.
const RESEARCH_ORDER: HistoryTechnologyId[] = [
  'agriculture',
  'archery',
  'center_1',
  'woodworking',
  'trade',
  'coinage',
  'masonry',
  'militarism',
  'logistics',
  'flank',
  'blacksmith',
  'fishing',
  'advanced_agriculture',
  'center_2',
  'engineering',
  'heavy_metals',
  'writing',
  'education',
  'unity',
  'theology',
  'center_3',
  'navigation',
  'dragons',
]

// Two spearmen in front for each archer, a catapult when there is room.
const RECRUIT_PATTERN: SquadUnitType[] = [
  'spearman',
  'archer',
  'spearman',
  'catapult',
]

/**
 * IA for the computer players. Each round `runTurn` plays one IA player in
 * phases: keep the economy afloat, decide on war, expand, recruit, build and
 * finally move or attack with its squads.
 */
export const useIA = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const utils = useUtils()
  const player = usePlayer()
  const defines = useDefines()

  /** Tuning of the game's difficulty (Fraca, Média, Forte). */
  const getDifficultyFactors = (): Partial<HistoryIAPersonality> =>
    (
      DIFFICULTY_DEFINE as Record<
        HistoryIADifficulty,
        Partial<HistoryIAPersonality>
      >
    )[useOptionsState().game.difficulty ?? 'medium'] ?? {}

  /**
   * The IA's tuning: the defaults, its type, then the game's difficulty
   * (`src/defines/factors/difficulty.json`), which only changes the empires,
   * not the barbarians.
   */
  const getPersonality = (p: HistoryPlayer): HistoryIAPersonality => ({
    ...DEFAULT_PERSONALITY,
    ...(defines.getIAType(p.isIA as HistoryPlayerIA) || {}),
    ...(p.isBarbarian ? {} : getDifficultyFactors()),
  })

  // ---------------------------------------------------------------- map

  const getNeighbours = (terrain: HistoryTerrain) =>
    utils.getNeighbourHexes(terrain)

  /**
   * Breadth-first search from `from` to the closest terrain where `isGoal` is
   * true, walking only on terrain where `canEnter` is true (the goal itself
   * does not need to be enterable). Returns the goal and the first step.
   */
  const findPath = (
    from: HistoryTerrain,
    isGoal: (t: HistoryTerrain) => boolean,
    canEnter: (t: HistoryTerrain) => boolean
  ): {
    goal: HistoryTerrain
    next: HistoryTerrain
    distance: number
  } | null => {
    const parent = new Map<number, number>()
    const visited = new Set([from.id])

    let queue = [from]
    let distance = 0

    while (queue.length > 0) {
      distance++
      const nextQueue: HistoryTerrain[] = []

      for (const terrain of queue) {
        for (const neighbour of getNeighbours(terrain)) {
          if (visited.has(neighbour.id)) continue

          visited.add(neighbour.id)
          parent.set(neighbour.id, terrain.id)

          if (isGoal(neighbour)) {
            let step = neighbour.id
            while (parent.get(step) !== from.id) step = parent.get(step)!

            return { goal: neighbour, next: APP.terrain[step], distance }
          }

          if (canEnter(neighbour)) nextQueue.push(neighbour)
        }
      }

      queue = nextQueue
    }

    return null
  }

  const getTerrainValue = (terrain: HistoryTerrain) =>
    terrain.resources.food +
    terrain.resources.production +
    terrain.resources.science +
    terrain.resources.influence +
    (terrain.isColonizable ? 1 : 0) +
    // a wonder pays every round: worth more than any plain land
    (terrain.wonder ? 20 : 0) +
    // a natural resource pays once its building stands
    (terrain.natural ? 8 : 0)

  const byBestValue = (a: HistoryTerrain, b: HistoryTerrain) =>
    getTerrainValue(b) - getTerrainValue(a)

  // ----------------------------------------------------------- strength

  const getSquadStrength = (units?: HistoryTerrainUnits) => {
    if (!units) return 0

    return SQUAD_UNIT_TYPES.reduce((sum, type) => {
      const unit = units[type]

      // what the unit deals in the field (a catapult is built for walls)
      return sum + unit.count * (useBattle().getFieldAttack(type) + unit.HP / 4)
    }, 0)
  }

  /** Squad strength plus the wall of a city (none at level 0). */
  const getDefenseStrength = (terrain: HistoryTerrain) => {
    // a forest or a city makes the squad harder to beat
    const squad =
      getSquadStrength(terrain.units) / useBattle().getDefenseFactor(terrain)

    if (!terrain.city || terrain.city.structure.wall === 0) return squad

    // a city line-up starts with 3 wall pieces
    return squad + (useBattle().getWallHP(terrain.city.structure.wall) * 3) / 4
  }

  const getArmyStrength = (p: HistoryPlayer) =>
    APP.terrain.reduce(
      (sum, t) =>
        sum + (t.units?.owner === p.name ? getSquadStrength(t.units) : 0),
      0
    )

  // ---------------------------------------------------------- relations

  const isHostile = (p: HistoryPlayer, name?: string) =>
    !!name &&
    name !== p.name &&
    !p.players.allies.includes(name) &&
    (player.isBarbarian(name) || p.players.enemies.includes(name))

  /** Terrain the squad can fight for: a hostile squad or hostile land with no squad. */
  const isTarget = (p: HistoryPlayer, terrain: HistoryTerrain) =>
    player.canEnter(p, terrain) &&
    // one battle at a time on a hex
    !useBattleStore().isEngaged(terrain) &&
    (terrain.units
      ? isHostile(p, terrain.units.owner)
      : isHostile(p, terrain.owner))

  const canWalk = (p: HistoryPlayer, terrain: HistoryTerrain) =>
    player.canEnter(p, terrain) &&
    !terrain.units &&
    (!terrain.owner || terrain.owner === p.name)

  /** Living players whose land or squads touch this player's land or squads. */
  const getNeighbourPlayers = (p: HistoryPlayer): HistoryPlayer[] => {
    const mine = APP.terrain.filter(
      (t) => t.owner === p.name || t.units?.owner === p.name
    )
    const names = new Set<string>()

    mine.forEach((t) =>
      getNeighbours(t).forEach((n) => {
        if (n.owner && n.owner !== p.name) names.add(n.owner)
        if (n.units?.owner && n.units.owner !== p.name) names.add(n.units.owner)
      })
    )

    return [...names]
      .map((name) => player.getPlayer(name))
      .filter((o): o is HistoryPlayer => !!o && o.isAlive)
  }

  const meetNeighbours = (p: HistoryPlayer) => {
    getNeighbourPlayers(p).forEach((o) => {
      if (!p.players.known.includes(o.name)) p.players.known.push(o.name)
    })
  }

  /**
   * Fights one war at a time: after the grace period, declares war on the
   * weakest neighbour it dislikes (opinion at most `OPINION.WAR`) if its own
   * army is `warRatio` times stronger.
   */
  const declareWars = (p: HistoryPlayer, personality: HistoryIAPersonality) => {
    if (CYCLE.round < personality.graceTurns) return

    const atWar = p.players.enemies.some((name) => {
      const enemy = player.getPlayer(name)

      return enemy && enemy.isAlive
    })

    if (atWar) return

    const power = getArmyStrength(p)

    if (power === 0) return

    const [target] = getNeighbourPlayers(p)
      .filter(
        (o) =>
          !o.isBarbarian &&
          !p.players.allies.includes(o.name) &&
          useDiplomacy().getOpinion(p, o.name) <= OPINION.WAR
      )
      .sort((a, b) => getArmyStrength(a) - getArmyStrength(b))

    if (target && power >= getArmyStrength(target) * personality.warRatio)
      APP.declareWar(p, target)
  }

  const isThreatened = (p: HistoryPlayer, terrain: HistoryTerrain) =>
    getNeighbours(terrain).some((n) => !!n.units && isHostile(p, n.units.owner))

  const getThreatenedCities = (p: HistoryPlayer) =>
    player.getCityTerritories(p).filter((c) => isThreatened(p, c))

  // ----------------------------------------------------------- economy

  const canAfford = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality,
    food: number | undefined,
    production: number | undefined,
    keepReserve: boolean
  ) => {
    // undefined cost: the upgrade is already at its last level
    if (food === undefined || production === undefined) return false

    const foodReserve = keepReserve ? personality.foodReserve : 0
    const productionReserve = keepReserve ? personality.productionReserve : 0

    return (
      p.resources.food - food >= foodReserve &&
      p.resources.production - production >= productionReserve
    )
  }

  /**
   * Dismisses units, most expensive upkeep first, while the stock would go
   * below zero at the end of the round.
   */
  const manageUpkeep = (p: HistoryPlayer) => {
    const isBroke = () =>
      p.resources.food + player.getFood(p) < 0 ||
      p.resources.production + player.getProduction(p) < 0

    while (isBroke()) {
      const [squad] = player
        .getUnitsTerritories(p)
        .filter((t) => !t.units!.inCombat)
        .sort(
          (a, b) =>
            player.getUnitsCountInTerrain(b) - player.getUnitsCountInTerrain(a)
        )

      if (!squad) return

      const type = [...SQUAD_UNIT_TYPES]
        .reverse()
        .find((t) => squad.units![t].count > 0)

      if (!type) {
        APP.removeSquadFromTerrain(squad)
        continue
      }

      squad.units![type].count--

      if (player.getUnitsCountInTerrain(squad) === 0)
        APP.removeSquadFromTerrain(squad)
      else APP.setSquadSprite(squad)
    }
  }

  /**
   * Annexes the best adjacent hex, within the player's annexes per round.
   * Returns true if it annexed one.
   */
  const annexTerritory = (p: HistoryPlayer): boolean => {
    if (!APP.canAnnexThisRound(p)) return false
    if (p.resources.influence < APP.getAnnexCost(p)) return false

    // annexing eats food too: keep the reserve, and once there is a spot for
    // a new city, save the food to found it first
    const reserve =
      getPersonality(p).foodReserve +
      (getColonizeSpot(p) ? COST_DEFINE.COLONIZE_FOOD : 0)

    if (p.resources.food - APP.getAnnexFoodCost(p) < reserve) return false

    const [best] = player
      .getAllAdjacentTerritories(p)
      .filter(
        (t) =>
          t.isAttachable && !t.owner && (!t.units || t.units.owner === p.name)
      )
      .sort(byBestValue)

    if (!best) return false

    APP.annex(p, best)

    return best.owner === p.name
  }

  /**
   * The best own terrain for a new city (not next to another city), while the
   * player is under its city limit.
   */
  const getColonizeSpot = (p: HistoryPlayer): HistoryTerrain | undefined => {
    const cities = player.getCityTerritories(p)

    if (cities.length >= p.cityLimit) return undefined

    const [best] = player
      .getTerritories(p)
      .filter(
        (t) =>
          t.isColonizable &&
          !t.city &&
          !t.structure &&
          !t.construction &&
          (!t.units || t.units.owner === p.name) &&
          !cities.some((c) => utils.isAdjacentHex(c, t))
      )
      .sort(byBestValue)

    return best
  }

  /** Founds a city on the best spot it has. */
  const colonize = (p: HistoryPlayer, personality: HistoryIAPersonality) => {
    if (
      !canAfford(
        p,
        personality,
        COST_DEFINE.COLONIZE_FOOD,
        COST_DEFINE.COLONIZE_PRODUCTION,
        true
      )
    )
      return

    const best = getColonizeSpot(p)

    if (best) APP.createCity(p, best.id)
  }

  const buildWalls = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality,
    threatened: HistoryTerrain[]
  ) => {
    // walls need Alvenaria
    const target = Math.min(
      personality.wallLevelWhenThreatened,
      useTechnology().getWallLimit(p)
    )

    threatened.forEach((city) => {
      while (city.city!.structure.wall < target) {
        const level = city.city!.structure.wall

        if (
          !canAfford(
            p,
            personality,
            COST_DEFINE.CITY_WALL_UPGRADE_FOOD[level],
            COST_DEFINE.CITY_WALL_UPGRADE_PRODUCTION[level],
            false
          )
        )
          return

        if (!APP.upgradeWall(p, city)) return
      }
    })
  }

  /**
   * Gold a building adds to the income once it stands: its own gold (the
   * Mercado) minus its upkeep.
   */
  const getStructureGoldDelta = (type: HistoryTerrainStructure) =>
    (defines.getStructureDefine(type)?.gold?.[0] ?? 0) -
    GOLD_DEFINE.structureUpkeep

  /**
   * Gold income per round once the buildings under way stand too: they will
   * cost their upkeep as soon as they are done.
   */
  const getProjectedGoldIncome = (p: HistoryPlayer) =>
    useConstruction()
      .getPlayerConstructions(p)
      .reduce(
        (income, t) =>
          income +
          // a marvel under way has no upkeep
          (t.construction!.type === 'marvel'
            ? 0
            : getStructureGoldDelta(t.construction!.type)),
        useGold().getGoldIncome(p)
      )

  /**
   * Whether the IA can keep one more building of `type`: its gold income
   * stays at 0 or above with the upkeep of the new one. A building that pays
   * for itself (the Mercado) always passes.
   */
  const canKeepUpStructure = (
    p: HistoryPlayer,
    type: HistoryTerrainStructure
  ) => {
    const delta = getStructureGoldDelta(type)

    return delta >= 0 || getProjectedGoldIncome(p) + delta >= 0
  }

  /**
   * Buildings it needs rather than the terrain's usual one: a Mercado when
   * its gold income is low (counting the buildings under way), a Centro
   * Militar when its army nears the military capacity. They go on its poorest free land, leaving the best to
   * farms and lumber camps.
   */
  const buildNeededStructures = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    const needs: HistoryTerrainStructure[] = []

    if (getProjectedGoldIncome(p) < 2) needs.push('market')
    if (
      player.getAllUnitsCount(p) >=
      player.getMilitaryCapacity(p) * personality.academyUpgradeAt
    )
      // the Academia Militar holds more; the Centro Militar until Flanco
      needs.push(
        useTechnology().isUnlocked(p, {
          kind: 'structure',
          id: 'military_academy',
        })
          ? 'military_academy'
          : 'military_center'
      )

    const spot = getColonizeSpot(p)

    for (const type of needs) {
      if (!useTechnology().isUnlocked(p, { kind: 'structure', id: type }))
        continue

      const [terrain] = player
        .getTerritories(p)
        .filter(
          (t) =>
            !t.city &&
            !t.structure &&
            !t.construction &&
            !t.wonder &&
            !t.marvel &&
            t.id !== spot?.id &&
            defines.getStructureDefine(type).isBuildable.includes(t.type)
        )
        .sort((a, b) => getTerrainValue(a) - getTerrainValue(b))

      if (!terrain) continue

      const { food, production } = player.getStructureCost(type, p)

      if (!canAfford(p, personality, food, production, true)) continue
      if (!canKeepUpStructure(p, type)) continue

      APP.setStructure(p, type, terrain)
    }
  }

  /** One Teatro, for culture, on its poorest free land that fits. */
  const buildTheater = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    const land = player.getTerritories(p)

    if (
      land.some(
        (t) => t.structure === 'theater' || t.construction?.type === 'theater'
      )
    )
      return

    const spot = getColonizeSpot(p)
    const [terrain] = land
      .filter(
        (t) =>
          !t.city &&
          !t.structure &&
          !t.construction &&
          !t.wonder &&
          !t.marvel &&
          !t.natural &&
          t.id !== spot?.id &&
          defines.getStructureDefine('theater').isBuildable.includes(t.type)
      )
      .sort((a, b) => getTerrainValue(a) - getTerrainValue(b))

    if (!terrain) return

    const { food, production } = player.getStructureCost('theater', p)

    if (!canAfford(p, personality, food, production, true)) return
    if (!canKeepUpStructure(p, 'theater')) return

    APP.setStructure(p, 'theater', terrain)
  }

  const buildStructures = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    // the spot for the next city stays free: a building would block the city
    const spot = getColonizeSpot(p)

    const free = player
      .getTerritories(p)
      .filter(
        (t) =>
          !t.city &&
          !t.structure &&
          !t.construction &&
          !t.wonder &&
          !t.marvel &&
          t.id !== spot?.id
      )
      .sort(byBestValue)

    for (const terrain of free) {
      // a hex with a natural resource gets the building that extracts it
      const type =
        useNaturals().getExtractor(
          terrain,
          (s) =>
            defines.getStructureDefine(s).isBuildable.includes(terrain.type) &&
            useTechnology().isUnlocked(p, { kind: 'structure', id: s })
        ) ?? STRUCTURE_BY_TERRAIN[terrain.type]

      if (!type) continue
      if (!useTechnology().isUnlocked(p, { kind: 'structure', id: type }))
        continue

      const { food, production } = player.getStructureCost(type, p)

      if (!canAfford(p, personality, food, production, true)) return
      // no building it could not keep: its upkeep would push the gold
      // income below 0
      if (!canKeepUpStructure(p, type)) return

      APP.setStructure(p, type, terrain)
    }
  }

  /**
   * A marvel, one at a time: the cheapest one its nation and technologies
   * allow that nobody has built yet, on its poorest free land that fits it,
   * paid without touching its reserves. Others may be building the same
   * marvel: the first to finish keeps it.
   */
  const buildMarvel = (p: HistoryPlayer, personality: HistoryIAPersonality) => {
    const marvels = useMarvels()

    if (APP.terrain.some((t) => t.construction?.marvel && t.owner === p.name))
      return

    // a new city comes first: keep the food for it
    const spot = getColonizeSpot(p)

    if (spot) return

    const land = player.getTerritories(p)

    const options = marvels
      .getMarvels()
      .filter((m) => !marvels.getBlocker(p, m.id))
      .filter((m) =>
        canAfford(p, personality, m.cost.food, m.cost.production, true)
      )
      .sort((a, b) => a.cost.production - b.cost.production)

    for (const marvel of options) {
      const [terrain] = land
        .filter((t) => marvels.canBuild(p, marvel.id, t))
        .sort((a, b) => getTerrainValue(a) - getTerrainValue(b))

      if (terrain && marvels.build(p, marvel.id, terrain)) return
    }
  }

  /**
   * Spends gold (from trade routes): first it rushes the training of the
   * threatened cities, then it buys the buildings it could not pay for with
   * food and production.
   */
  const spendGold = (p: HistoryPlayer, threatened: HistoryTerrain[]) => {
    const gold = useGold()
    const threatenedIds = threatened.map((t) => t.id)

    useRecruit()
      .getPlayerOrders(p)
      .filter((o) => threatenedIds.includes(o.terrainId))
      .forEach((order) => {
        if (gold.getGold(p) >= gold.getRushCost(order)) gold.rushOrder(p, order)
      })

    // half way to the economic victory: it saves the gold
    if (gold.getGold(p) >= VICTORY.goldGoal / 2) return

    const spot = getColonizeSpot(p)

    player
      .getTerritories(p)
      .filter(
        (t) =>
          !t.city &&
          !t.structure &&
          !t.construction &&
          !t.marvel &&
          t.id !== spot?.id
      )
      .sort(byBestValue)
      .forEach((terrain) => {
        const type = STRUCTURE_BY_TERRAIN[terrain.type]

        if (!type) return
        if (!useTechnology().isUnlocked(p, { kind: 'structure', id: type }))
          return
        if (gold.getGold(p) < gold.getStructureGoldCost(type, p)) return
        if (!canKeepUpStructure(p, type)) return

        APP.buyStructure(p, type, terrain)
      })
  }

  /** Influence an IA keeps for annexing before it spends any on its faith. */
  const RELIGION_RESERVE = 30

  /**
   * Faith: it founds a religion as soon as it knows Teologia and can pay
   * (two random beliefs), then converts the cheapest cities it may (its own
   * first, then allies', then foreign ones) while its influence stays above
   * a reserve for annexing.
   */
  const manageReligion = (p: HistoryPlayer) => {
    const religion = useReligion()

    if (!religion.getFounded(p)) {
      if (!religion.hasTheology(p)) return

      const beliefs = [...religion.getBeliefs()]
        .sort(() => Math.random() - 0.5)
        .slice(0, RELIGION.beliefCount)
        .map((b) => b.id)

      if (
        p.resources.influence - RELIGION.foundCost.influence >=
        RELIGION_RESERVE
      )
        religion.found(p, `Fé de ${p.name}`, beliefs)

      return
    }

    while (religion.getConversionsLeft(p) > 0) {
      const target = religion
        .getTargets(p)
        .find(
          (t) =>
            !religion.getConversionBlocker(p, t) &&
            p.resources.influence - religion.getConversionCost(p, t) >=
              RELIGION_RESERVE
        )

      if (!target || !religion.convert(p, target)) return
    }
  }

  const upgradeTownHall = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    // a new city comes first: keep the food for it
    if (getColonizeSpot(p)) return

    const [city] = player
      .getCityTerritories(p)
      .sort((a, b) => a.city!.structure.townHall - b.city!.structure.townHall)

    if (!city) return

    const level = city.city!.structure.townHall

    if (
      canAfford(
        p,
        personality,
        COST_DEFINE.CITY_UPGRADE_FOOD[level],
        COST_DEFINE.CITY_UPGRADE_PRODUCTION[level],
        true
      )
    )
      APP.upgradeCity(p, city)
  }

  const upgradeAcademy = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    // a new city comes first: keep the food for it
    if (getColonizeSpot(p)) return

    const capacity = player.getMilitaryCapacity(p)

    if (player.getAllUnitsCount(p) < capacity * personality.academyUpgradeAt)
      return

    // above level 2 the academy needs Militarismo
    const limit = useTechnology().getAcademyLimit(p)
    const [city] = player
      .getCityTerritories(p)
      .filter((c) => c.city!.structure.militaryAcademy < limit)
      .sort(
        (a, b) =>
          a.city!.structure.militaryAcademy - b.city!.structure.militaryAcademy
      )

    if (!city) return

    const level = city.city!.structure.militaryAcademy

    if (
      canAfford(
        p,
        personality,
        COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_FOOD[level],
        COST_DEFINE.CITY_MILITAR_ACADEMY_UPGRADE_PRODUCTION[level],
        true
      )
    )
      APP.upgradeMilitarAcademy(p, city)
  }

  // ---------------------------------------------------------- military

  /**
   * Picks units to recruit that fit the free military capacity, the stock
   * (keeping the reserve unless `keepReserve` is false) and keep the food and
   * production per round from going negative.
   */
  const planRecruit = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality,
    capacity: number,
    keepReserve: boolean
  ): HistoryIARecruitOrder => {
    const order: HistoryIARecruitOrder = {
      spearman: 0,
      archer: 0,
      catapult: 0,
      dragon: 0,
      wall: 0,
      barrier: 0,
    }
    const units = defines.getUnits()

    let food = p.resources.food
    let production = p.resources.production
    // units still in training will add their upkeep once they are done
    const queued = useRecruit().getPlayerOrders(p)
    const queuedUpkeep = (resource: 'food' | 'production') =>
      queued.reduce(
        (sum, order) =>
          sum +
          player.getUnitsMaintenanceInBaseResources(order.units, resource),
        0
      )

    let foodIncome = player.getFood(p) - queuedUpkeep('food')
    let productionIncome = player.getProduction(p) - queuedUpkeep('production')
    let weight = 0

    const foodReserve = keepReserve ? personality.foodReserve : 0
    const productionReserve = keepReserve ? personality.productionReserve : 0

    for (let i = 0; i < 100; i++) {
      const type = RECRUIT_PATTERN[i % RECRUIT_PATTERN.length]
      const unit = units[type]

      // units it has not researched yet are skipped (spearmen are free)
      if (!useTechnology().isUnlocked(p, { kind: 'unit', id: type })) continue

      const fits =
        weight + unit.weight <= capacity &&
        food - unit.cost.food >= foodReserve &&
        production - unit.cost.production >= productionReserve &&
        foodIncome - unit.maintenance.food >= 0 &&
        productionIncome - unit.maintenance.production >= 0

      if (!fits) {
        // catapults are a bonus: skip them and keep filling with cheaper units
        if (type === 'catapult') continue

        break
      }

      order[type]++
      weight += unit.weight
      food -= unit.cost.food
      production -= unit.cost.production
      foodIncome -= unit.maintenance.food
      productionIncome -= unit.maintenance.production
    }

    return order
  }

  /** Keeps a squad in every city (threatened first) and fills it. */
  const recruit = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality,
    threatened: HistoryTerrain[]
  ) => {
    const threatenedIds = threatened.map((t) => t.id)
    const cities = player
      .getCityTerritories(p)
      .sort(
        (a, b) =>
          Number(threatenedIds.includes(b.id)) -
          Number(threatenedIds.includes(a.id))
      )

    // while saving food for a new city, only threatened cities recruit
    const saving = !!getColonizeSpot(p)

    for (const city of cities) {
      // units in training already use military capacity
      const capacity =
        player.getMilitaryCapacity(p) -
        player.getAllUnitsCount(p) -
        useRecruit().getQueuedUnits(p).weight

      if (capacity <= 0) return

      if (saving && !threatenedIds.includes(city.id)) continue

      // one order at a time per city
      if (useRecruit().getCityOrder(city.id)) continue

      if (city.units && (city.units.owner !== p.name || city.units.inCombat))
        continue

      const order = planRecruit(
        p,
        personality,
        capacity,
        !threatenedIds.includes(city.id)
      )

      if (player.getUnitsCountInRecord(order) === 0) return

      APP.recruitUnits(p, city, order)
    }
  }

  /**
   * Calls off its attacks that are lost: when the attacking squad has grown
   * weaker than `retreatRatio` of the defence, it retreats with what is left
   * (a weak IA gives up sooner, a strong one fights on).
   */
  const retreatLostBattles = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality
  ) => {
    useBattleStore()
      .battles.filter((b) => b.isActive && b.attackerOwner === p.name)
      .forEach((battle) => {
        const attack = getSquadStrength(APP.terrain[battle.attacker.id].units)
        const defence = getDefenseStrength(APP.terrain[battle.defender.id])

        if (attack < defence * personality.retreatRatio)
          useBattleStore().retreat(battle)
      })
  }

  /** Attacks the best neighbour target the squad is strong enough for. */
  const tryAttack = (
    p: HistoryPlayer,
    personality: HistoryIAPersonality,
    from: HistoryTerrain
  ) => {
    const strength = getSquadStrength(from.units)

    const [target] = getNeighbours(from)
      .filter((t) => isTarget(p, t))
      .filter(
        (t) => strength >= getDefenseStrength(t) * personality.attackRatio
      )
      // cities first, then the weakest target
      .sort(
        (a, b) =>
          Number(!!b.city) - Number(!!a.city) ||
          getDefenseStrength(a) - getDefenseStrength(b)
      )

    if (!target) return false

    APP.attack(from, target)

    return true
  }

  /**
   * Each squad attacks a target next to it if strong enough. Otherwise it
   * guards a threatened city, or marches one step toward the closest target
   * once it has grown to `minSquadToMove`.
   */
  const moveSquads = (p: HistoryPlayer, personality: HistoryIAPersonality) => {
    const ids = player.getUnitsTerritories(p).map((t) => t.id)

    for (const id of ids) {
      const from = APP.terrain[id]
      const squad = from.units

      if (!squad || squad.owner !== p.name) continue
      if (squad.wasMoved || squad.inCombat) continue

      if (tryAttack(p, personality, from)) continue

      if (from.city && from.owner === p.name && isThreatened(p, from)) continue

      if (
        player.getUnitsCountByWeightInTerrain(from) < personality.minSquadToMove
      )
        continue

      const path = findPath(
        from,
        (t) => isTarget(p, t),
        (t) => canWalk(p, t)
      )

      // next to a target that is too strong: hold the position
      if (!path || path.next.id === path.goal.id) continue

      APP.marchSquad(p, from, path.next)
    }
  }

  // -------------------------------------------------------- technology

  /** Researches every technology it can afford, in `RESEARCH_ORDER`. */
  const researchTechnologies = (p: HistoryPlayer) => {
    const technology = useTechnology()

    RESEARCH_ORDER.forEach((id) => technology.research(p, id))
    // cultures: whatever it can already adopt
    useCulture()
      .getCultures()
      .forEach((c) => useCulture().adopt(p, c.id))
    // and the final one, for the science victory
    useVictory().researchFinal(p)
  }

  // ------------------------------------------------------------- trade

  /**
   * Every city without a route opens one to the best partner: allies first,
   * then the player it likes most, never one it dislikes.
   */
  const openTradeRoutes = (p: HistoryPlayer) => {
    const trade = useTrade()
    const diplomacy = useDiplomacy()

    player
      .getCityTerritories(p)
      .filter((city) => !trade.getCityRoute(city.id))
      .forEach((city) => {
        const score = (t: HistoryTerrain) =>
          (p.players.allies.includes(t.owner as string) ? 1000 : 0) +
          diplomacy.getOpinion(p, t.owner as string)

        const [best] = trade
          .getPartnerCities(p)
          .filter((t) => score(t) >= 0)
          .sort((a, b) => score(b) - score(a))

        if (best) trade.createRoute(p, city, best)
      })
  }

  // -------------------------------------------------------------- turn

  const runTurn = (p: HistoryPlayer) => {
    if (!p.isIA || p.isBarbarian || !p.isAlive) return

    const personality = getPersonality(p)

    meetNeighbours(p)
    manageUpkeep(p)
    researchTechnologies(p)
    declareWars(p, personality)
    retreatLostBattles(p, personality)

    const threatened = getThreatenedCities(p)

    // usually one annex per round; some nations get more
    while (annexTerritory(p));
    buildWalls(p, personality, threatened)
    recruit(p, personality, threatened)
    colonize(p, personality)
    buildNeededStructures(p, personality)
    buildStructures(p, personality)
    buildTheater(p, personality)
    buildMarvel(p, personality)
    spendGold(p, threatened)
    upgradeTownHall(p, personality)
    upgradeAcademy(p, personality)
    openTradeRoutes(p)
    manageReligion(p)
    moveSquads(p, personality)
  }

  return {
    runTurn,
    openTradeRoutes,
    researchTechnologies,
    getPersonality,
    findPath,
    getSquadStrength,
    getDefenseStrength,
    getArmyStrength,
    isHostile,
    getNeighbourPlayers,
    getThreatenedCities,
    manageUpkeep,
    declareWars,
    annexTerritory,
    colonize,
    buildWalls,
    buildNeededStructures,
    getProjectedGoldIncome,
    canKeepUpStructure,
    retreatLostBattles,
    spendGold,
    buildStructures,
    buildTheater,
    buildMarvel,
    manageReligion,
    upgradeTownHall,
    upgradeAcademy,
    planRecruit,
    recruit,
    moveSquads,
  }
}

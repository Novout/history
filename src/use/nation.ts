import { RIVER_FOOD_BONUS } from './rivers'
import NATIONS_DEFINE from '../defines/nations.json'
import LEVELS_DEFINE from '../defines/levels.json'
import {
  HistoryNation,
  HistoryNationBonus,
  HistoryNationBonusType,
  HistoryNationId,
} from '../types/nation'
import { HistoryPlayer } from '../types/player'
import {
  HistoryResources,
  HistoryTerrain,
  HistoryTerrainType,
} from '../types/map'
import { useTechnology } from './technology'
import LEADERS_DEFINE from '../defines/leaders.json'
import CULTURES_DEFINE from '../defines/cultures.json'
import { HistoryCulture } from '../types/culture'
import { HistoryLeader, HistoryLeaderId } from '../types/leader'

const NATIONS = NATIONS_DEFINE as HistoryNation[]
const LEADERS = LEADERS_DEFINE as HistoryLeader[]

/** Nations a player level unlocks: only the human gets them, once earned. */
const LEVEL_NATIONS = (LEVELS_DEFINE.rewards as { kind: string; id: string }[])
  .filter((r) => r.kind === 'nation')
  .map((r) => r.id)

/** Bonus types multiplied together; the rest are added up. */
const MULTIPLIED: HistoryNationBonusType[] = [
  'annexCost',
  'structureCost',
  'attack',
  'defense',
  'researchCost',
  'conversionCost',
]

/**
 * Nation types: each gives the player three bonuses, chosen on the new game
 * screen (the IAs get a random one).
 */
export const useNation = () => {
  const getNations = (): HistoryNation[] => NATIONS

  const getNation = (id?: HistoryNationId): HistoryNation | undefined =>
    NATIONS.find((n) => n.id === id)

  /**
   * A nation for an IA: never one a player level unlocks (levels.json
   * rewards), those are the human's to earn.
   */
  const getRandomNationId = (): HistoryNationId => {
    const open = NATIONS.filter((n) => !LEVEL_NATIONS.includes(n.id))

    return open[Math.floor(Math.random() * open.length)].id
  }

  const getBonuses = (
    p: HistoryPlayer | null | undefined,
    type: HistoryNationBonusType
  ): HistoryNationBonus[] =>
    // the nation's, the leader's and the cultures': every rule reads them
    // together
    [
      ...(getNation(p?.nation)?.bonuses ?? []),
      ...(getLeader(p?.leader)?.bonuses ?? []),
      ...getCultureBonuses(p),
    ].filter((b) => b.type === type)

  const getCultureBonuses = (
    p: HistoryPlayer | null | undefined
  ): HistoryNationBonus[] =>
    (p?.cultures ?? []).flatMap(
      (id) =>
        (CULTURES_DEFINE.cultures as HistoryCulture[]).find((c) => c.id === id)
          ?.bonuses ?? []
    )

  const getLeaders = (): HistoryLeader[] => LEADERS

  const getLeader = (id?: HistoryLeaderId): HistoryLeader | undefined =>
    LEADERS.find((l) => l.id === id)

  /** A leader for an IA, none of the `taken` ones while others are left. */
  const getRandomLeaderId = (
    taken: (HistoryLeaderId | undefined)[] = []
  ): HistoryLeaderId => {
    const free = LEADERS.filter((l) => !taken.includes(l.id))
    const pool = free.length > 0 ? free : LEADERS

    return pool[Math.floor(Math.random() * pool.length)].id
  }

  /**
   * The player's bonus of a type: a factor for multiplied types (1 without a
   * bonus), a sum for the others (0 without a bonus).
   */
  const getBonus = (
    p: HistoryPlayer | null | undefined,
    type: HistoryNationBonusType
  ): number => {
    const bonuses = getBonuses(p, type)
    const value = (b: HistoryNationBonus) => ('value' in b ? b.value : 0)

    return MULTIPLIED.includes(type)
      ? bonuses.reduce((factor, b) => factor * value(b), 1)
      : bonuses.reduce((sum, b) => sum + value(b), 0)
  }

  /** Whether the player may found cities on water (Marítima). */
  const canColonizeWater = (p: HistoryPlayer | null | undefined): boolean =>
    getBonuses(p, 'colonizeWater').length > 0

  /** The terrain the player's capital starts on (Boreal: snow), if any. */
  const getStartTerrain = (
    p: HistoryPlayer | null | undefined
  ): HistoryTerrainType | undefined => {
    const [bonus] = getBonuses(p, 'startTerrain')

    return bonus?.type === 'startTerrain' ? bonus.terrain : undefined
  }

  /**
   * What each of the player's hexes of `type` yields by its nation (Boreal:
   * snow gives 1 food and 2 production), if the nation changes it.
   */
  const getTerrainYield = (
    p: HistoryPlayer | null | undefined,
    type: HistoryTerrainType
  ): { food: number; production: number } | undefined => {
    const bonus = getBonuses(p, 'terrainYield').find(
      (b) => b.type === 'terrainYield' && b.terrain === type
    )

    return bonus?.type === 'terrainYield'
      ? { food: bonus.food, production: bonus.production }
      : undefined
  }

  /** The hex's resources as the player sees them (its nation's terrain yield). */
  const getTerrainResources = (
    p: HistoryPlayer | null | undefined,
    terrain: HistoryTerrain
  ): HistoryResources => {
    const own = getTerrainYield(p, terrain.type)

    // a river adds its food to the nation's own yield too
    return own
      ? {
          ...terrain.resources,
          ...own,
          food: own.food + (terrain.river ? RIVER_FOOD_BONUS : 0),
        }
      : terrain.resources
  }

  /** Gives `p` the nation and the bonuses that change its stats. */
  const applyNation = (p: HistoryPlayer, id: HistoryNationId) => {
    const nation = getNation(id)

    if (!nation) return

    p.nation = id

    applyStats(p, nation.bonuses)
  }

  /** Gives `p` the leader and the bonuses that change its stats. */
  const applyLeader = (p: HistoryPlayer, id?: HistoryLeaderId) => {
    const leader = getLeader(id)

    if (!leader) return

    p.leader = leader.id

    applyStats(p, leader.bonuses)
  }

  const applyStats = (p: HistoryPlayer, bonuses: HistoryNationBonus[]) => {
    bonuses.forEach((bonus) => {
      switch (bonus.type) {
        case 'multiplier':
          p.resources.multipliers[bonus.resource] += bonus.value
          break
        case 'influenceBase':
          p.influenceBase += bonus.value
          break
        case 'militaryCapability':
          p.militaryCapability += bonus.value
          break
        case 'cityLimit':
          p.cityLimit += bonus.value
          break
        case 'startTechnology':
          bonus.technologies.forEach((id) => useTechnology().grant(p, id))
          break
      }
    })
  }

  return {
    getNations,
    getNation,
    getRandomNationId,
    getBonus,
    getLeaders,
    getLeader,
    getRandomLeaderId,
    applyLeader,
    applyStats,
    getCultureBonuses,
    getStartTerrain,
    canColonizeWater,
    getTerrainYield,
    getTerrainResources,
    applyNation,
  }
}

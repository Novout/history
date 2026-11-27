import NATIONS_DEFINE from '../defines/nations.json'
import {
  HistoryNation,
  HistoryNationBonus,
  HistoryNationBonusType,
  HistoryNationId,
} from '../types/nation'
import { HistoryPlayer } from '../types/player'

const NATIONS = NATIONS_DEFINE as HistoryNation[]

/** Bonus types multiplied together; the rest are added up. */
const MULTIPLIED: HistoryNationBonusType[] = [
  'annexCost',
  'structureCost',
  'attack',
  'defense',
]

/**
 * Nation types: each gives the player three bonuses, chosen on the new game
 * screen (the IAs get a random one).
 */
export const useNation = () => {
  const getNations = (): HistoryNation[] => NATIONS

  const getNation = (id?: HistoryNationId): HistoryNation | undefined =>
    NATIONS.find((n) => n.id === id)

  const getRandomNationId = (): HistoryNationId =>
    NATIONS[Math.floor(Math.random() * NATIONS.length)].id

  const getBonuses = (
    p: HistoryPlayer | null | undefined,
    type: HistoryNationBonusType
  ): HistoryNationBonus[] =>
    getNation(p?.nation)?.bonuses.filter((b) => b.type === type) ?? []

  /**
   * The player's bonus of a type: a factor for multiplied types (1 without a
   * bonus), a sum for the others (0 without a bonus).
   */
  const getBonus = (
    p: HistoryPlayer | null | undefined,
    type: HistoryNationBonusType
  ): number => {
    const bonuses = getBonuses(p, type)

    return MULTIPLIED.includes(type)
      ? bonuses.reduce((factor, b) => factor * b.value, 1)
      : bonuses.reduce((sum, b) => sum + b.value, 0)
  }

  /** Gives `p` the nation and the bonuses that change its stats. */
  const applyNation = (p: HistoryPlayer, id: HistoryNationId) => {
    const nation = getNation(id)

    if (!nation) return

    p.nation = id

    nation.bonuses.forEach((bonus) => {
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
      }
    })
  }

  return {
    getNations,
    getNation,
    getRandomNationId,
    getBonus,
    applyNation,
  }
}

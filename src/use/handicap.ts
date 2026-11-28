import RESOURCE_LEVELS from '../defines/factors/resourceLevels.json'
import { useOptionsState } from '../store/options'
import { HistoryPlayer } from '../types/player'

/** Difficulty levels of the new game screen: how much the IAs earn. */
export type HistoryResourceLevel = 1 | 2 | 3 | 4 | 5

export const RESOURCE_LEVELS_LIST: HistoryResourceLevel[] = [1, 2, 3, 4, 5]

/** The default: the IAs earn as much as the human. */
export const DEFAULT_RESOURCE_LEVEL: HistoryResourceLevel = 2

/** What the IA empires earn at a level, as a share of the human's (level 2 = 1). */
export const getLevelFactor = (level: HistoryResourceLevel): number =>
  (RESOURCE_LEVELS as Record<string, number>)[String(level)] ?? 1

/**
 * Difficulty (1 to 5): the IA empires earn more resources the higher it is.
 * Only their gains grow (income per round and the starting stock); costs
 * and upkeep stay the same for everyone. Barbarians and the human are not
 * touched.
 */
export const useHandicap = () => {
  const OPTIONS = useOptionsState()

  const getLevel = (): HistoryResourceLevel =>
    OPTIONS.game.resourceLevel ?? DEFAULT_RESOURCE_LEVEL

  /** The factor on what a player earns: 1 unless it is an IA empire. */
  const getResourceFactor = (p: HistoryPlayer | null | undefined): number =>
    p && p.isIA && !p.isBarbarian ? getLevelFactor(getLevel()) : 1

  /** A gain scaled for the player; a loss (negative income) is left alone. */
  const scaleGain = (p: HistoryPlayer | null | undefined, value: number) =>
    value > 0 ? value * getResourceFactor(p) : value

  return { getLevel, getResourceFactor, scaleGain }
}

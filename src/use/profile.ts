import LEVELS_DEFINE from '../defines/levels.json'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useOptionsState } from '../store/options'
import { useProfileStore } from '../store/profile'
import { HistoryIADifficulty } from '../types/ia'
import {
  HistoryLevelReward,
  HistoryXpAward,
  HistoryXpItem,
} from '../types/profile'
import { usePlayer } from './player'

export { LEVELS_DEFINE }

const REWARDS = LEVELS_DEFINE.rewards as HistoryLevelReward[]

/** XP to go from `level` to the next one: it grows every level. */
export const getLevelXp = (level: number): number =>
  LEVELS_DEFINE.firstLevelXp + (level - 1) * LEVELS_DEFINE.levelXpStep

/** The level of a total of XP, and the progress inside that level. */
export const getLevel = (xp: number) => {
  let level = 1
  let left = Math.max(0, xp)

  while (left >= getLevelXp(level)) {
    left -= getLevelXp(level)
    level++
  }

  return { level, xpInLevel: left, xpForNext: getLevelXp(level) }
}

/**
 * Player levels: XP for every game ended or left, kept between games
 * (`useProfileStore`). Levels will unlock exclusive nation powers and new
 * biomes (`rewards` in `src/defines/levels.json`).
 */
export const useProfile = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const OPTIONS = useOptionsState()
  const PROFILE = useProfileStore()
  const player = usePlayer()

  const getProgress = () => getLevel(PROFILE.xp)

  /** Rewards unlocked at the player's level, optionally of one kind. */
  const getUnlockedRewards = (kind?: HistoryLevelReward['kind']) =>
    REWARDS.filter(
      (r) => r.level <= getProgress().level && (!kind || r.kind === kind)
    )

  /** Whether a reward (a nation or a biome) is open at the player's level. */
  const isRewardUnlocked = (kind: HistoryLevelReward['kind'], id: string) => {
    const reward = REWARDS.find((r) => r.kind === kind && r.id === id)

    return !reward || reward.level <= getProgress().level
  }

  /** The next rewards to earn, the closest level first. */
  const getNextRewards = () =>
    REWARDS.filter((r) => r.level > getProgress().level).sort(
      (a, b) => a.level - b.level
    )

  /**
   * The XP a game is worth now. Rounds count from the last award (a saved
   * game carried on later never pays the same rounds twice); a game that
   * ended adds its outcome, the human's cities and the empires defeated.
   * The IA difficulty multiplies it all.
   */
  const getMatchXp = (reason: HistoryXpAward['reason']) => {
    const difficulty: HistoryIADifficulty = OPTIONS.game.difficulty ?? 'medium'
    const factor = LEVELS_DEFINE.difficulty[difficulty] ?? 1
    const rounds = Math.max(0, CYCLE.round - CYCLE.xpRound)
    const items: HistoryXpItem[] = []

    if (rounds > 0)
      items.push({
        label: `${rounds} ${rounds === 1 ? 'rodada' : 'rodadas'}`,
        xp: rounds * LEVELS_DEFINE.xpPerRound,
      })

    if (reason === 'end' && CYCLE.result) {
      const victory = CYCLE.result.outcome === 'victory'
      items.push({
        label: victory ? 'Vitória' : 'Participação',
        xp: LEVELS_DEFINE.outcome[victory ? 'victory' : 'defeat'],
      })

      const cities = player.getCityTerritories(APP.player).length
      if (cities > 0)
        items.push({
          label: `${cities} ${cities === 1 ? 'cidade' : 'cidades'}`,
          xp: cities * LEVELS_DEFINE.perCity,
        })

      const defeated = APP.IA.filter((p) => !p.isAlive).length
      if (defeated > 0)
        items.push({
          label: `${defeated} ${defeated === 1 ? 'império derrotado' : 'impérios derrotados'}`,
          xp: defeated * LEVELS_DEFINE.perEmpireDefeated,
        })
    }

    const total = Math.round(
      items.reduce((sum, item) => sum + item.xp, 0) * factor
    )

    return { items, total, difficulty }
  }

  /**
   * Gives the XP of the game so far and remembers the round, so the same
   * rounds are not paid again. Returns the award, or null when there is
   * nothing new to pay (no game, or no new round and no ending).
   */
  const awardMatch = (
    reason: HistoryXpAward['reason']
  ): HistoryXpAward | null => {
    if (!CYCLE.started || !APP.player) return null

    const { items, total, difficulty } = getMatchXp(reason)

    if (total <= 0) return null

    const levelBefore = getProgress().level
    PROFILE.addXp(total)
    CYCLE.xpRound = CYCLE.round

    const award: HistoryXpAward = {
      reason,
      items,
      total,
      difficulty,
      levelBefore,
      levelAfter: getProgress().level,
    }

    PROFILE.lastAward = award

    return award
  }

  return {
    getProgress,
    getUnlockedRewards,
    isRewardUnlocked,
    getNextRewards,
    getMatchXp,
    awardMatch,
  }
}

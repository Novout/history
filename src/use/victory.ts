import { useToast } from 'vue-toastification'
import VICTORY_DEFINE from '../defines/victory.json'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryVictoryType } from '../types/game'
import { HistoryPlayer } from '../types/player'
import { HistoryTechnologyId } from '../types/technology'
import { useEvents } from './events'
import { useNation } from './nation'
import { useTechnology } from './technology'

export const VICTORY = VICTORY_DEFINE
const FINAL = VICTORY_DEFINE.science

/**
 * Ways to win besides being the last empire standing: **economy**, holding
 * `goldGoal` gold, and **science**, researching the final technology
 * (Ascensão) `levels` times, once a round at most.
 */
export const useVictory = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const isContender = (p: HistoryPlayer | null | undefined) =>
    !!p && p.isAlive && !p.isBarbarian

  /**
   * What Ascensão needs: every final technology of the tree, the ones no
   * other technology requires (so in practice the whole tree).
   */
  const getFinalRequires = (): HistoryTechnologyId[] => {
    const all = useTechnology().getTechnologies()
    const needed = new Set(all.flatMap((t) => t.requires))

    return all.filter((t) => !needed.has(t.id)).map((t) => t.id)
  }

  /** The final technologies the player still lacks. */
  const getMissing = (p: HistoryPlayer | null | undefined) =>
    getFinalRequires().filter((id) => !useTechnology().hasTechnology(p, id))

  const getLevel = (p: HistoryPlayer | null | undefined) =>
    p?.finalResearch ?? 0

  /** Science the next level costs: it rises with each one. */
  const getFinalCost = (p: HistoryPlayer | null | undefined) =>
    Math.max(
      1,
      Math.round(
        (FINAL.cost + FINAL.costStep * getLevel(p)) *
          useNation().getBonus(p, 'researchCost')
      )
    )

  /** Why the player cannot research the next level now, or undefined. */
  const getFinalBlocker = (
    p: HistoryPlayer | null | undefined
  ): string | undefined => {
    if (!p || !isContender(p)) return 'Jogador inválido'

    const missing = getMissing(p)

    if (missing.length > 0)
      return missing.length === 1
        ? `Requer ${useTechnology().getTechnology(missing[0])?.name}`
        : `Faltam ${missing.length} tecnologias finais`
    if (getLevel(p) >= FINAL.levels) return 'Já concluída'
    if (p.lastFinalRound === CYCLE.round) return 'Só um nível por rodada'
    if (p.resources.science < getFinalCost(p)) return 'Ciência insuficiente'

    return undefined
  }

  /** Ends the game for the empire that reached a victory goal. */
  const declare = (p: HistoryPlayer, type: HistoryVictoryType) => {
    if (!CYCLE.exists || CYCLE.result) return

    useEvents().endGame(
      p.name === APP.player?.name ? 'victory' : 'defeat',
      p.name,
      type
    )
  }

  /** Researches the next level of the final technology. */
  const researchFinal = (p: HistoryPlayer | null | undefined): boolean => {
    if (!p || getFinalBlocker(p)) return false

    p.resources.science -= getFinalCost(p)
    p.finalResearch = getLevel(p) + 1
    p.lastFinalRound = CYCLE.round

    if (p.name !== APP.player?.name && p.finalResearch >= FINAL.levels / 2)
      useToast().warning(
        `${p.name} está em ${p.finalResearch}/${FINAL.levels} da ${FINAL.name}!`
      )

    if (p.finalResearch >= FINAL.levels) declare(p, 'science')

    return true
  }

  /** Whether the player holds enough gold to win. */
  const hasEconomy = (p: HistoryPlayer) =>
    isContender(p) && (p.gold ?? 0) >= VICTORY.goldGoal

  /** At the end of a round: has anyone reached a goal? The human first. */
  const checkVictories = () => {
    const players = [APP.player, ...APP.IA].filter(
      (p): p is HistoryPlayer => !!p && isContender(p)
    )

    const rich = players.find(hasEconomy)

    if (rich) declare(rich, 'economy')
  }

  return {
    getFinalRequires,
    getMissing,
    getLevel,
    getFinalCost,
    getFinalBlocker,
    researchFinal,
    hasEconomy,
    checkVictories,
    declare,
  }
}

import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { HistoryResourcesType, HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { useUtils } from './utils'
import REWARDS from '../defines/barbarianRewards.json'

/** One of the prizes a barbarian camp may hold (`defines/barbarianRewards.json`). */
export type HistoryBarbarianReward = {
  id: string
  label: string
  value: number
} & (
  | { kind: 'gold' }
  | { kind: 'resource'; resource: HistoryResourcesType }
  | { kind: 'units'; unit: 'spearman' | 'archer' }
)

export const BARBARIAN_REWARDS = REWARDS as HistoryBarbarianReward[]

/**
 * Barbarian camps: whoever takes one (wins the battle on it, or marches into
 * it undefended) gets one prize at random from `BARBARIAN_REWARDS`: gold, a
 * resource, or units that join the squad standing on the camp.
 */
export const useBarbarians = () => {
  const APP = useApplicationStore()

  /** Whether a hex is a barbarian camp (a barbarian tribe's city). */
  const isCamp = (terrain: HistoryTerrain, owner?: HistoryPlayer | false) =>
    !!terrain.city && !!owner && owner.isBarbarian

  /** Gives `reward` to `winner`; units join its squad on `terrain`. */
  const applyReward = (
    winner: HistoryPlayer,
    reward: HistoryBarbarianReward,
    terrain: HistoryTerrain
  ) => {
    switch (reward.kind) {
      case 'gold':
        winner.gold = (winner.gold ?? 0) + reward.value
        break
      case 'resource':
        winner.resources[reward.resource] += reward.value
        break
      case 'units': {
        const squad = APP.terrain[terrain.id].units

        // no squad of the winner there (it could not move in): resources
        // instead of men, so the prize is never lost
        if (!squad || squad.owner !== winner.name) {
          winner.resources.food += reward.value * 5
          break
        }

        squad[reward.unit].count += reward.value
        APP.setSquadSprite(APP.terrain[terrain.id])
        break
      }
    }
  }

  /**
   * Pays the prize for the camp on `terrain`, taken by `winner`. Barbarians
   * never reward each other. Returns the prize given.
   */
  const rewardCampTaken = (
    winner: HistoryPlayer | false | null | undefined,
    terrain: HistoryTerrain
  ): HistoryBarbarianReward | undefined => {
    if (!winner || winner.isBarbarian) return undefined

    const reward: HistoryBarbarianReward =
      useUtils().getRandomInArray(BARBARIAN_REWARDS)

    applyReward(winner, reward, terrain)

    if (winner === APP.player)
      useToast().success(`Acampamento bárbaro destruído! ${reward.label}`)

    return reward
  }

  return { isCamp, applyReward, rewardCampTaken }
}

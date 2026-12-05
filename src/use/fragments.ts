import { useToast } from 'vue-toastification'
import FRAGMENTS_DEFINE from '../defines/fragments.json'
import { useApplicationStore } from '../store/application'
import { HistoryContainer } from '../types/sprite'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryBarbarianReward, useBarbarians } from './barbarians'
import { useUtils } from './utils'

const REWARDS = FRAGMENTS_DEFINE.rewards as HistoryBarbarianReward[]

/**
 * Fragments: shards scattered over free land when a new game starts
 * (`terrain.fragment`, kept in saves). The first player whose squad steps on
 * one, or who annexes (or conquers) its hex, gets one prize at random (gold,
 * a resource or units; `src/defines/fragments.json`) and the fragment is gone.
 */
export const useFragments = () => {
  const APP = useApplicationStore()

  /** Free land a fragment may lie on: walkable, not water, nothing on it. */
  const canHoldFragment = (t: HistoryTerrain) =>
    t.type !== 'water' &&
    t.isAccessible &&
    t.isAttachable &&
    !t.owner &&
    !t.city &&
    !t.structure &&
    !t.wonder &&
    !t.fragment

  /** How many fragments a map with `land` free hexes gets. */
  const getCount = (land: number) =>
    Math.min(
      land,
      Math.max(FRAGMENTS_DEFINE.min, Math.round(land * FRAGMENTS_DEFINE.share))
    )

  /**
   * Scatters fragments on random free land of `terrain`. Returns the hexes
   * that got one.
   */
  const placeFragments = (terrain: HistoryTerrain[]): HistoryTerrain[] => {
    const land = terrain.filter(canHoldFragment)
    const picked = [...land]
      .sort(() => Math.random() - 0.5)
      .slice(0, getCount(land.length))

    picked.forEach((t) => (t.fragment = true))

    return picked
  }

  /** The fragment's sprite on a hex, if drawn. */
  const removeSprite = (id: number) => {
    const container = APP.terrainContainer?.children[id] as
      HistoryContainer | undefined
    const sprite = container?.children.find(
      (c) => (c as HistoryContainer).type === 'fragment'
    )

    if (sprite) {
      container!.removeChild(sprite)
      sprite.destroy({ children: true })
    }
  }

  /** Takes the fragment off a hex without a prize (a city founded on it). */
  const clear = (terrain: HistoryTerrain) => {
    if (!terrain.fragment) return

    APP.terrain[terrain.id].fragment = undefined
    removeSprite(terrain.id)
  }

  /**
   * `player` reached the hex (a squad came in, or the land was annexed or
   * taken): the fragment goes and pays one prize. Barbarians neither take nor
   * waste it. Returns the prize, if any.
   */
  const collect = (
    player: HistoryPlayer | null | undefined,
    hex: HistoryTerrain
  ): HistoryBarbarianReward | undefined => {
    const terrain = APP.terrain[hex.id]

    if (!terrain?.fragment || !player || player.isBarbarian) return undefined

    clear(terrain)

    // units join a squad of the player on the hex; without one, another prize
    const hasSquad = terrain.units?.owner === player.name
    const pool = REWARDS.filter((r) => hasSquad || r.kind !== 'units')
    const reward: HistoryBarbarianReward = useUtils().getRandomInArray(pool)

    useBarbarians().applyReward(player, reward, terrain)

    if (player === APP.player)
      useToast().success(`Fragmento encontrado! ${reward.label}`)

    return reward
  }

  return {
    canHoldFragment,
    getCount,
    placeFragments,
    clear,
    collect,
    removeSprite,
  }
}

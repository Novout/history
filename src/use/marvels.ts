import { useToast } from 'vue-toastification'
import MARVELS_DEFINE from '../defines/marvels.json'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain } from '../types/map'
import {
  HistoryMarvel,
  HistoryMarvelId,
  HistoryMarvelResource,
} from '../types/marvel'
import { HistoryPlayer } from '../types/player'
import { useTechnology } from './technology'

const MARVELS = MARVELS_DEFINE.marvels as HistoryMarvel[]

/** Share of the cost given back to a builder that lost the race. */
export const MARVEL_REFUND_SHARE = MARVELS_DEFINE.refundShare

/**
 * Marvels: unique buildings. Each one can stand only once in the whole game,
 * for one nation, so they are a race: several players may build the same
 * marvel at the same time, and the first to finish keeps it while everyone
 * else's work on it is taken off production (and part of its cost given
 * back). A marvel needs its technology (`unlocks.marvels` in
 * technologies.json), a terrain type and, for most, a nation
 * (marvels.json). Built, it stays on the hex (`terrain.marvel`) and pays its
 * bonus to whoever owns the hex, so conquering the land takes it.
 */
export const useMarvels = () => {
  const APP = useApplicationStore()

  const getMarvels = (): HistoryMarvel[] => MARVELS

  const getMarvel = (id?: string): HistoryMarvel | undefined =>
    id ? MARVELS.find((m) => m.id === id) : undefined

  const findPlayer = (name?: string): HistoryPlayer | undefined =>
    name
      ? ([APP.player, ...APP.IA] as (HistoryPlayer | null)[]).find(
          (p) => p?.name === name
        ) || undefined
      : undefined

  /** The hex a marvel stands on, if it was built. */
  const getBuilt = (id: HistoryMarvelId): HistoryTerrain | undefined =>
    APP.terrain.find((t) => t.marvel === id)

  /** A marvel already built is gone for everyone else. */
  const isTaken = (id: HistoryMarvelId) => !!getBuilt(id)

  /** Hexes where the marvel is being built, by anyone. */
  const getBuilders = (id: HistoryMarvelId): HistoryTerrain[] =>
    APP.terrain.filter((t) => t.construction?.marvel === id)

  /** The hex where this player builds the marvel, if it does. */
  const getOwnBuild = (
    p: HistoryPlayer | null | undefined,
    id: HistoryMarvelId
  ): HistoryTerrain | undefined =>
    p ? getBuilders(id).find((t) => t.owner === p.name) : undefined

  /** The marvels the player owns (their hexes are its land). */
  const getOwned = (p: HistoryPlayer | null | undefined): HistoryTerrain[] =>
    p ? APP.terrain.filter((t) => t.marvel && t.owner === p.name) : []

  /** Whether the nation may build it (an empty list is any nation). */
  const isNationAllowed = (
    p: HistoryPlayer | null | undefined,
    marvel: HistoryMarvel
  ) =>
    !!p &&
    !p.isBarbarian &&
    (marvel.nations.length === 0 ||
      (!!p.nation && marvel.nations.includes(p.nation)))

  /** Whether its technology is researched. */
  const isUnlocked = (
    p: HistoryPlayer | null | undefined,
    id: HistoryMarvelId
  ) => useTechnology().isUnlocked(p, { kind: 'marvel', id })

  /**
   * Why the player cannot build the marvel on this hex, in Portuguese, or
   * undefined when it can. Without a hex, only what does not depend on it.
   */
  const getBlocker = (
    p: HistoryPlayer | null | undefined,
    id: HistoryMarvelId,
    terrain?: HistoryTerrain
  ): string | undefined => {
    const marvel = getMarvel(id)

    if (!p || !marvel) return 'Maravilha desconhecida'

    const built = getBuilt(id)

    if (built)
      return built.owner
        ? `Já construída por ${built.owner}`
        : 'Já foi construída por outro império'
    if (!isNationAllowed(p, marvel))
      return 'Sua nação não pode construir esta maravilha'
    if (!isUnlocked(p, id)) {
      const tech = useTechnology().getRequiredTechnology({
        kind: 'marvel',
        id,
      })

      return `Requer a tecnologia ${tech?.name ?? ''}`.trim()
    }
    if (getOwnBuild(p, id)) return 'Você já está construindo esta maravilha'

    if (terrain) {
      if (!marvel.terrain.includes(terrain.type))
        return 'Este terreno não serve para esta maravilha'
      if (
        terrain.owner !== p.name ||
        terrain.city ||
        terrain.wonder ||
        terrain.marvel ||
        terrain.structure ||
        terrain.construction
      )
        return 'Precisa de um terreno seu, livre de construções'
    }

    return undefined
  }

  const canBuild = (
    p: HistoryPlayer | null | undefined,
    id: HistoryMarvelId,
    terrain: HistoryTerrain
  ): p is HistoryPlayer => !getBlocker(p, id, terrain)

  /** Whether the player has the food and production to start it. */
  const canAfford = (p: HistoryPlayer, id: HistoryMarvelId) => {
    const marvel = getMarvel(id)

    return (
      !!marvel &&
      p.resources.food >= marvel.cost.food &&
      p.resources.production >= marvel.cost.production
    )
  }

  /**
   * Starts a marvel on the hex: its cost is paid now and the work goes on
   * over the next rounds (`useConstruction.runConstructions`). Returns
   * whether it started.
   */
  const build = (
    p: HistoryPlayer | null | undefined,
    id: HistoryMarvelId,
    hex: HistoryTerrain
  ): boolean => {
    const terrain = APP.terrain[hex.id]
    const marvel = getMarvel(id)

    if (!marvel || !canBuild(p, id, terrain)) return false

    if (!canAfford(p, id)) {
      if (!p.isIA) useToast().error('Comida ou produção insuficiente!')

      return false
    }

    p.resources.food -= marvel.cost.food
    p.resources.production -= marvel.cost.production

    terrain.construction = {
      type: 'marvel',
      marvel: id,
      progress: 0,
      required: Math.max(1, marvel.cost.production),
    }
    APP.setStructureSprite(terrain.id, terrain)

    return true
  }

  /** Work a marvel needs. */
  const getRequired = (id: HistoryMarvelId) =>
    Math.max(1, getMarvel(id)?.cost.production ?? 1)

  /**
   * The marvel is done on this hex: it stands, and every other work on it,
   * by any player, is taken off production with part of its cost given
   * back. The land stops being colonizable (no city on a marvel).
   */
  const complete = (terrain: HistoryTerrain) => {
    const id = terrain.construction?.marvel
    const marvel = getMarvel(id)

    if (!id || !marvel) return

    const toast = useToast()
    const winner = findPlayer(terrain.owner)

    terrain.marvel = id
    terrain.construction = undefined
    terrain.isColonizable = false
    APP.setStructureSprite(terrain.id, terrain)

    if (winner && winner === APP.player)
      toast.success(`Maravilha concluída: ${marvel.name}!`)
    else if (winner)
      toast.info(`${winner.name} concluiu a maravilha ${marvel.name}!`)

    getBuilders(id).forEach((rival) => cancel(rival, winner?.name))
  }

  /** Takes a marvel under way off production and refunds part of its cost. */
  const cancel = (terrain: HistoryTerrain, winnerName?: string) => {
    const id = terrain.construction?.marvel
    const marvel = getMarvel(id)

    if (!id || !marvel) return

    const owner = findPlayer(terrain.owner)

    terrain.construction = undefined
    APP.setStructureSprite(terrain.id, terrain)

    if (!owner) return

    owner.resources.food += Math.floor(marvel.cost.food * MARVEL_REFUND_SHARE)
    owner.resources.production += Math.floor(
      marvel.cost.production * MARVEL_REFUND_SHARE
    )

    if (owner === APP.player)
      useToast().warning(
        `${winnerName ?? 'Outro império'} terminou ${marvel.name} antes de você: a obra foi cancelada e parte do custo devolvida.`
      )
  }

  /** What the player's built marvels add to one resource every round. */
  const getMarvelBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryMarvelResource
  ): number =>
    getOwned(p).reduce(
      (sum, t) =>
        sum +
        (getMarvel(t.marvel)?.bonuses ?? [])
          .filter((b) => b.resource === resource)
          .reduce((s, b) => s + b.value, 0),
      0
    )

  return {
    getMarvels,
    getMarvel,
    getBuilt,
    isTaken,
    getBuilders,
    getOwnBuild,
    getOwned,
    isNationAllowed,
    isUnlocked,
    getBlocker,
    canBuild,
    canAfford,
    build,
    getRequired,
    complete,
    cancel,
    getMarvelBonus,
  }
}

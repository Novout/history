import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { HistoryTerrain, HistoryTerrainStructure } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { usePlayer } from './player'
import CONSTRUCTION_DEFINE from '../defines/construction.json'
import { useMarvels } from './marvels'
import { useNation } from './nation'
import { HistoryMarvelId } from '../types/marvel'

export { CONSTRUCTION_DEFINE }

/** Names of the buildings, for messages. */
export const STRUCTURE_NAMES: Record<
  HistoryTerrainStructure | 'marvel',
  string
> = {
  marvel: 'Maravilha',
  farm: 'Fazenda',
  lumber: 'Madeireira',
  fishery: 'Pesqueiro',
  academy: 'Academia',
  altar: 'Altar',
  market: 'Mercado',
  military_center: 'Centro Militar',
  military_academy: 'Academia Militar',
  quarry: 'Pedreira',
  theater: 'Teatro',
}

/**
 * Buildings take time. Placing one (`APP.setStructure`) pays its cost and
 * leaves a construction on the hex (`terrain.construction`) that needs as
 * much work as the building's production cost. Every round each construction
 * gets `basePerRound` plus `empireShare` of the owner's production per round,
 * split among the owner's constructions: the more production, the faster it
 * is built. When done, the building stands on the hex.
 */
export const useConstruction = () => {
  const APP = useApplicationStore()
  const player = usePlayer()

  /** Hexes where `owner` is building something. */
  const getPlayerConstructions = (owner: HistoryPlayer | null | undefined) =>
    owner
      ? APP.terrain.filter((t) => t.construction && t.owner === owner.name)
      : []

  /** Work a building needs: its production cost, nation discount included. */
  const getRequired = (
    type: HistoryTerrainStructure,
    owner: HistoryPlayer | null | undefined
  ) => Math.max(1, player.getStructureCost(type, owner ?? null).production)

  /**
   * Work a construction of `owner` gets each round. With `planning` (the
   * estimate before building) the new one counts among its constructions.
   */
  const getRate = (
    owner: HistoryPlayer | null | undefined,
    { planning = false }: { planning?: boolean } = {}
  ): number => {
    if (!owner) return CONSTRUCTION_DEFINE.basePerRound

    const count = getPlayerConstructions(owner).length + (planning ? 1 : 0)
    const empire = Math.max(0, player.getProduction(owner))

    // the Forjadora nation builds faster
    const speed = 1 + useNation().getBonus(owner, 'constructionSpeed')

    return (
      (CONSTRUCTION_DEFINE.basePerRound +
        (empire * CONSTRUCTION_DEFINE.empireShare) / Math.max(1, count)) *
      speed
    )
  }

  const getOwner = (terrain: HistoryTerrain) =>
    terrain.owner ? player.getPlayer(terrain.owner) || null : null

  /** Rounds a construction still needs (at least 1 while it stands). */
  const getRoundsLeft = (terrain: HistoryTerrain): number => {
    const c = terrain.construction

    if (!c) return 0

    return Math.max(
      1,
      Math.ceil((c.required - c.progress) / getRate(getOwner(terrain)))
    )
  }

  /** What a construction is called: the building's name or the marvel's. */
  const getConstructionName = (terrain: HistoryTerrain): string => {
    const c = terrain.construction

    if (!c) return ''

    return c.marvel
      ? (useMarvels().getMarvel(c.marvel)?.name ?? STRUCTURE_NAMES.marvel)
      : STRUCTURE_NAMES[c.type]
  }

  /** Rounds a new marvel would take for `owner`. */
  const getMarvelRounds = (
    id: HistoryMarvelId,
    owner: HistoryPlayer | null | undefined
  ) =>
    Math.max(
      1,
      Math.ceil(
        useMarvels().getRequired(id) / getRate(owner, { planning: true })
      )
    )

  /** Rounds a new building would take for `owner`. */
  const getBuildRounds = (
    type: HistoryTerrainStructure,
    owner: HistoryPlayer | null | undefined
  ) =>
    Math.max(
      1,
      Math.ceil(getRequired(type, owner) / getRate(owner, { planning: true }))
    )

  /** Share of the work done, 0 to 1. */
  const getProgress = (terrain: HistoryTerrain) =>
    terrain.construction
      ? Math.min(
          1,
          terrain.construction.progress / terrain.construction.required
        )
      : 0

  /** Starts a building on the hex (its cost already paid). */
  const start = (
    terrain: HistoryTerrain,
    type: HistoryTerrainStructure,
    owner: HistoryPlayer
  ) => {
    terrain.construction = {
      type,
      progress: 0,
      required: getRequired(type, owner),
    }
  }

  /** Finishes the construction now: the building stands on the hex. */
  const finish = (terrain: HistoryTerrain) => {
    const c = terrain.construction

    if (!c) return

    // a marvel is unique: finishing it takes it from every other builder
    if (c.marvel) {
      useMarvels().complete(terrain)

      return
    }

    terrain.structure = c.type as HistoryTerrainStructure
    terrain.construction = undefined
    APP.setStructureSprite(terrain.id, terrain)

    if (terrain.owner && terrain.owner === APP.player?.name)
      useToast().success(`Construção concluída: ${STRUCTURE_NAMES[c.type]}`)
  }

  /** Each round: every construction gets its work; finished ones stand. */
  const runConstructions = () => {
    const rates = new Map<string, number>()

    APP.terrain
      .filter((t) => t.construction)
      .forEach((t) => {
        const owner = getOwner(t)

        // the land changed hands or its owner fell: the work is lost
        if (!owner || !owner.isAlive) {
          t.construction = undefined
          APP.setStructureSprite(t.id, t)

          return
        }

        if (!rates.has(owner.name)) rates.set(owner.name, getRate(owner))

        t.construction!.progress += rates.get(owner.name)!
      })

    const done = APP.terrain.filter(
      (t) =>
        t.construction && t.construction.progress >= t.construction.required
    )

    // buildings first; then the marvels, the one furthest past its goal
    // first (the race: the first to finish wins and the others are cancelled)
    done.filter((t) => !t.construction?.marvel).forEach(finish)
    done
      .filter((t) => t.construction?.marvel)
      .sort(
        (a, b) =>
          b.construction!.progress -
          b.construction!.required -
          (a.construction!.progress - a.construction!.required)
      )
      // a cancelled rival is no longer under construction when its turn comes
      .forEach((t) => {
        if (t.construction?.marvel) finish(t)
      })
  }

  return {
    getPlayerConstructions,
    getRequired,
    getRate,
    getRoundsLeft,
    getBuildRounds,
    getMarvelRounds,
    getConstructionName,
    getProgress,
    start,
    finish,
    runConstructions,
  }
}

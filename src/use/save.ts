import { toRaw } from 'vue'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useOptionsState } from '../store/options'
import { HistoryBattle } from '../types/battle'
import { HistoryGameOptions } from '../types/game'
import { HistoryMapCreateOptions, HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryRecruitOrder } from '../types/recruit'
import { HistoryTradeRoute } from '../types/trade'
import { HistoryReligion } from '../types/religion'

export const SAVE_KEY = 'history:autosave'
/** Bump when the saved shape changes: older saves are then ignored. */
export const SAVE_VERSION = 1

/** Everything needed to rebuild a game; Pixi objects are drawn again. */
export interface HistorySave {
  version: number
  /** Date.now() of the save */
  savedAt: number
  round: number
  /** Round the player's XP was last given for (older saves: the round) */
  xpRound?: number
  options: {
    map: HistoryMapCreateOptions
    game: HistoryGameOptions
  }
  application: {
    terrain: HistoryTerrain[]
    player: HistoryPlayer
    IA: HistoryPlayer[]
    barbarians: HistoryPlayer[]
    tradeRoutes: HistoryTradeRoute[]
    /** Absent in saves made before religions */
    religions?: HistoryReligion[]
    explored: number[]
    recruitQueue: HistoryRecruitOrder[]
  }
  battles: HistoryBattle[]
}

export interface HistorySaveSummary {
  empire: string
  round: number
  size: HistoryMapCreateOptions['size']
  type: HistoryMapCreateOptions['type']
  difficulty: HistoryGameOptions['difficulty']
  resourceLevel: HistoryGameOptions['resourceLevel']
  savedAt: number
}

/** A deep, plain copy of reactive state (no proxies, no shared objects). */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(toRaw(value)))

/**
 * Auto-save: the game is kept in localStorage so a closed or reloaded page
 * can carry on. Only in production builds (`import.meta.env.PROD`); in
 * development every reload starts over. `options` lets tests turn it on and
 * give their own storage.
 */
export const useSave = (
  options: { enabled?: boolean; storage?: Storage } = {}
) => {
  const enabled = options.enabled ?? import.meta.env.PROD
  const storage =
    options.storage ??
    (typeof localStorage !== 'undefined' ? localStorage : undefined)

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const OPTIONS = useOptionsState()
  const BATTLE = useBattleStore()

  /** The game as it stands, ready to store. */
  const serialize = (): HistorySave => ({
    version: SAVE_VERSION,
    savedAt: Date.now(),
    round: CYCLE.round,
    xpRound: CYCLE.xpRound,
    options: plain({ map: OPTIONS.map, game: OPTIONS.game }),
    application: plain({
      terrain: APP.terrain,
      player: APP.player!,
      IA: APP.IA,
      barbarians: APP.barbarians,
      tradeRoutes: APP.tradeRoutes,
      religions: APP.religions,
      explored: APP.explored,
      recruitQueue: APP.recruitQueue,
    }),
    battles: plain(BATTLE.battles),
  })

  const clear = () => storage?.removeItem(SAVE_KEY)

  /**
   * Saves the running game. A finished game (a winner, or the human
   * defeated) is not worth continuing: its save is removed instead.
   * Returns whether the game was saved.
   */
  const save = (): boolean => {
    if (!enabled || !storage || !CYCLE.started || !APP.player) return false

    if (!CYCLE.exists || !APP.player.isAlive) {
      clear()

      return false
    }

    try {
      storage.setItem(SAVE_KEY, JSON.stringify(serialize()))

      return true
    } catch {
      // storage full or blocked: the game goes on without saving
      return false
    }
  }

  /** The stored game, or null when there is none or it cannot be used. */
  const read = (): HistorySave | null => {
    if (!enabled || !storage) return null

    try {
      const raw = storage.getItem(SAVE_KEY)

      if (!raw) return null

      const save = JSON.parse(raw) as HistorySave

      if (
        save?.version !== SAVE_VERSION ||
        !Array.isArray(save.application?.terrain) ||
        save.application.terrain.length === 0 ||
        !save.application.player
      )
        return null

      // the Centro Acadêmico was merged into the Academia
      save.application.terrain.forEach((t) => {
        if ((t.structure as string) === 'academic_center')
          t.structure = 'academy'
      })

      return save
    } catch {
      return null
    }
  }

  const getSummary = (save: HistorySave): HistorySaveSummary => ({
    empire: save.application.player.name,
    round: save.round,
    size: save.options.map.size,
    type: save.options.map.type,
    difficulty: save.options.game.difficulty ?? 'medium',
    resourceLevel: save.options.game.resourceLevel ?? 2,
    savedAt: save.savedAt,
  })

  /**
   * Puts a save back in the stores, after the map was rebuilt from its
   * terrain (`APP.terrain` already holds it). Battles point at the terrain
   * of the store again, as they do in a running game.
   */
  const apply = (save: HistorySave) => {
    const data = plain(save)

    CYCLE.round = data.round
    // an older save gave no XP yet: pay only from now on
    CYCLE.xpRound = data.xpRound ?? data.round
    CYCLE.exists = true

    APP.player = data.application.player
    APP.IA = data.application.IA
    APP.barbarians = data.application.barbarians
    APP.tradeRoutes = data.application.tradeRoutes
    APP.religions = data.application.religions ?? []
    APP.explored = data.application.explored
    APP.recruitQueue = data.application.recruitQueue

    BATTLE.battles = data.battles.map((battle) => ({
      ...battle,
      attacker: APP.terrain[battle.attacker.id],
      defender: APP.terrain[battle.defender.id],
    }))
  }

  return {
    isEnabled: enabled,
    serialize,
    save,
    read,
    clear,
    apply,
    getSummary,
  }
}

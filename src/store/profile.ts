import { acceptHMRUpdate, defineStore } from 'pinia'
import { HistoryXpAward } from '../types/profile'

/** Separate keys, so playing in dev never touches the real profile. */
export const PROFILE_KEY = import.meta.env.PROD
  ? 'history:profile'
  : 'history:profile:dev'

const storage = () =>
  typeof localStorage !== 'undefined' ? localStorage : undefined

const readXp = (): number => {
  try {
    const raw = storage()?.getItem(PROFILE_KEY)
    const xp = raw ? Number(JSON.parse(raw).xp) : 0

    return Number.isFinite(xp) && xp > 0 ? xp : 0
  } catch {
    return 0
  }
}

/**
 * The player's level progress, kept between games in localStorage (not
 * reset with a game). `lastAward` is the XP of the game just ended or left.
 */
export const useProfileStore = defineStore('profile', {
  state: () => ({
    xp: readXp(),
    lastAward: null as HistoryXpAward | null,
  }),
  actions: {
    addXp(xp: number) {
      this.xp = Math.max(0, this.xp + Math.round(xp))

      try {
        storage()?.setItem(PROFILE_KEY, JSON.stringify({ xp: this.xp }))
      } catch {
        // storage full or blocked: the XP stays for this session
      }
    },
  },
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useProfileStore, import.meta.hot))

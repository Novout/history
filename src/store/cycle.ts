import { acceptHMRUpdate, defineStore } from 'pinia'
import { CycleState } from '../types/stores'

export const useCycleState = defineStore('cycle', {
  state: (): CycleState => ({
    exists: true,
    started: false,
    round: 1,
    result: null,
    xpRound: 1,
  }),
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useCycleState, import.meta.hot))

import { acceptHMRUpdate, defineStore } from 'pinia'
import { GlobalState } from '../types/stores'
import { useBattleStore } from './battle'
import { useCycleState } from './cycle'
import { useOptionsState } from './options'
import { useApplicationStore } from './application'

export const useGlobalStore = defineStore('global', {
  state: (): GlobalState => ({}),
  actions: {
    reset() {
      useCycleState().$reset()
      useBattleStore().$reset()
      useOptionsState().$reset()
      useApplicationStore().$reset()
    },
  },
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useGlobalStore, import.meta.hot))

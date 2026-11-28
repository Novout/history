import { acceptHMRUpdate, defineStore } from 'pinia'
import { OptionsState } from '../types/stores'
import { useDefines } from '../use/defines'
import { useUtils } from '../use/utils'

export const useOptionsState = defineStore('options', {
  state: (): OptionsState => ({
    map: {
      size: 'medium',
      type: 'pangea',
      radius: 100,
    },
    game: {
      playersCount: 3,
      player: {
        name: 'Player 1',
        color: useUtils().getRandomColor(),
        capital: useDefines().getRandomCityName(),
        nation: 'agrarian',
      },
      barbarians: 1,
      difficulty: 'medium',
    },
    debug: import.meta.env.DEV,
  }),
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useOptionsState, import.meta.hot))

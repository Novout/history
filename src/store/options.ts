import { acceptHMRUpdate, defineStore } from 'pinia'
import { OptionsState } from '../types/stores'
import { useDefines } from '../use/defines'
import { BARBARIAN_COLOR, getDistinctColor } from '../use/colors'
import SIZES_DEFINE from '../defines/terrain/sizes.json'
import { HistoryMapCreateOptions } from '../types/map'

type HistoryMapSize = HistoryMapCreateOptions['size']

/**
 * Every map size: hexes across and down, and the empires (the human
 * included) and barbarian tribes a new game gets by default on it.
 */
export const MAP_SIZES = SIZES_DEFINE as Record<
  HistoryMapSize,
  {
    width: number
    height: number
    empires: number
    barbarians: number
    /** Wonders a new map gets */
    wonders: number
  }
>

export const useOptionsState = defineStore('options', {
  state: (): OptionsState => ({
    map: {
      size: 'medium',
      type: 'pangea',
      radius: 100,
      wrap: true,
      terrain: 'normal',
      wonders: 'normal',
    },
    game: {
      playersCount: MAP_SIZES.medium.empires,
      player: {
        name: 'Player 1',
        // a bright colour, apart from the barbarians' and the terrain's
        color: getDistinctColor([BARBARIAN_COLOR]),
        capital: useDefines().getRandomCityName(),
        nation: 'agrarian',
        leader: 'caesar',
      },
      barbarians: MAP_SIZES.medium.barbarians,
      difficulty: 'medium',
      // the IAs earn as much as the human
      resourceLevel: 2,
      // every quantity at 100% (src/use/rates.ts)
      rates: {
        food: 1,
        production: 1,
        influence: 1,
        science: 1,
        gold: 1,
        militaryCapacity: 1,
        tradeRoutes: 1,
      },
    },
    debug: import.meta.env.DEV,
  }),
  actions: {
    /**
     * Picks the biome. The Mapa-Mundi is Earth drawn on one fixed grid (the
     * Gigante one), so it also sets that size and its numbers of empires and
     * barbarians.
     */
    setMapType(type: HistoryMapCreateOptions['type']) {
      this.map.type = type

      if (type === 'world') this.setMapSize('giant')
    },
    /**
     * Picks a map size and fills in its default numbers of empires and
     * barbarians; the player may still change them afterwards.
     */
    setMapSize(size: HistoryMapSize) {
      this.map.size = size
      this.game.playersCount = MAP_SIZES[size].empires
      this.game.barbarians = MAP_SIZES[size].barbarians
    },
  },
})

// a store edit (dev) updates the live store instead of reloading the game
if (import.meta.hot)
  import.meta.hot.accept(acceptHMRUpdate(useOptionsState, import.meta.hot))

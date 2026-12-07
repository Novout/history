<template>
  <div
    v-if="sites.length > 0"
    data-hud="constructions"
    class="bg-blur text-white rounded-lg p-2 md:p-3 select-none flex flex-col gap-2 w-52 md:w-64 max-h-40 md:max-h-60 text-sm md:text-base"
  >
    <div
      class="flex items-center justify-between gap-2 cursor-pointer"
      :title="open ? 'Esconder' : 'Mostrar'"
      @click="open = !open"
    >
      <div class="flex items-center gap-2">
        <IconProduction class="w-6 h-6" />
        <p class="font-bold">Construções</p>
      </div>
      <p class="text-sm opacity-80">
        {{ sites.length }} {{ sites.length === 1 ? 'obra' : 'obras' }}
        {{ open ? '▾' : '▸' }}
      </p>
    </div>

    <div v-if="open" class="flex flex-col gap-3 overflow-y-auto">
      <div
        v-for="site in sites"
        :key="site.id"
        :data-construction-site="site.id"
        class="flex flex-col gap-1 cursor-pointer"
        title="Abrir terreno"
        @click="onOpen(site.id)"
      >
        <div class="flex items-center gap-2">
          <img
            v-if="site.construction!.marvel"
            :src="`/icons/marvels/${site.construction!.marvel}.svg`"
            alt=""
            class="w-4 h-4 flex-shrink-0"
          />
          <component
            v-else
            :is="ICONS[site.construction!.type as HistoryTerrainStructure]"
            class="w-4 h-4 flex-shrink-0"
          />
          <p class="text-sm font-bold truncate">
            {{ construction.getConstructionName(site) }}
          </p>
        </div>
        <div class="w-full h-1.5 rounded-full bg-dark-800 overflow-hidden">
          <div
            class="h-full rounded-full bg-amber-400 transition-all"
            :style="{
              width: `${Math.round(construction.getProgress(site) * 100)}%`,
            }"
          />
        </div>
        <div class="flex items-center justify-between gap-2 text-xs">
          <p class="flex-shrink-0">{{ roundsText(site) }}</p>
          <p v-if="nearCity(site)" class="opacity-70 truncate">
            {{ nearCity(site) }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useCycleState } from '../../store/cycle'
  import { useConstruction } from '../../use/construction'
  import { usePlayer } from '../../use/player'
  import { useUtils } from '../../use/utils'
  import { HistoryTerrain, HistoryTerrainStructure } from '../../types/map'
  import IconFarm from '../icons/IconFarm.vue'
  import IconLumber from '../icons/IconLumber.vue'
  import IconFishery from '../icons/IconFishery.vue'
  import IconAcademy from '../icons/IconAcademy.vue'
  import IconAltar from '../icons/IconAltar.vue'
  import IconMarket from '../icons/IconMarket.vue'
  import IconMilitaryCenter from '../icons/IconMilitaryCenter.vue'
  import IconMilitaryAcademy from '../icons/IconMilitaryAcademy.vue'
  import IconQuarry from '../icons/IconQuarry.vue'
  import IconTheater from '../icons/IconTheater.vue'

  const ICONS: Record<HistoryTerrainStructure, unknown> = {
    farm: IconFarm,
    lumber: IconLumber,
    fishery: IconFishery,
    academy: IconAcademy,
    altar: IconAltar,
    market: IconMarket,
    military_center: IconMilitaryCenter,
    military_academy: IconMilitaryAcademy,
    quarry: IconQuarry,
    theater: IconTheater,
  }

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const construction = useConstruction()
  const player = usePlayer()
  const utils = useUtils()

  const open = ref(true)

  /** The human's buildings under way, the one closest to done first. */
  const sites = computed(() => {
    // the rate changes with the round's production
    void CYCLE.round

    return [...construction.getPlayerConstructions(APP.player)].sort(
      (a, b) => construction.getRoundsLeft(a) - construction.getRoundsLeft(b)
    )
  })

  /** The human's city closest to the hex, to tell the sites apart. */
  const nearCity = (site: HistoryTerrain) => {
    const [city] = player
      .getCityTerritories(APP.player)
      .sort(
        (a, b) => utils.getHexDistance(a, site) - utils.getHexDistance(b, site)
      )

    return city?.city?.name
  }

  const roundsText = (site: HistoryTerrain) => {
    const rounds = construction.getRoundsLeft(site)

    return rounds === 1
      ? 'Pronto na próxima rodada'
      : `Faltam ${rounds} rodadas`
  }

  const onOpen = async (id: number) => {
    APP.actives.terrain = id
    APP.absolute.battleWindow = false
    APP.absolute.technologies = false

    await nextTick

    APP.absolute.terrainInfo = true
  }
</script>

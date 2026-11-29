<template>
  <div
    v-if="orders.length > 0"
    data-hud="recruits"
    class="bg-blur text-white rounded-lg p-2 md:p-3 select-none flex flex-col gap-2 w-52 md:w-64 max-h-40 md:max-h-80 text-sm md:text-base"
  >
    <div
      class="flex items-center justify-between gap-2 cursor-pointer"
      :title="open ? 'Esconder' : 'Mostrar'"
      @click="open = !open"
    >
      <div class="flex items-center gap-2">
        <IconMilitar class="w-6 h-6" />
        <p class="font-bold">Recrutamento</p>
      </div>
      <p class="text-sm opacity-80">
        {{ total }} {{ total === 1 ? 'tropa' : 'tropas' }}
        {{ open ? '▾' : '▸' }}
      </p>
    </div>

    <div v-if="open" class="flex flex-col gap-3 overflow-y-auto">
      <div
        v-for="order in orders"
        :key="order.terrainId"
        :data-recruit-order="order.terrainId"
        class="flex flex-col gap-1 cursor-pointer"
        title="Abrir cidade"
        @click="onOpenCity(order.terrainId)"
      >
        <div class="flex items-center gap-2">
          <IconCity class="w-4 h-4 flex-shrink-0" />
          <p class="text-sm font-bold truncate">{{ cityName(order) }}</p>
        </div>
        <div class="flex flex-wrap gap-3 text-sm">
          <span
            v-for="unit in units(order)"
            :key="unit.type"
            class="flex items-center gap-1"
            :title="unit.name"
          >
            <component :is="unit.icon" class="w-4 h-4" />{{ unit.count }}
          </span>
        </div>
        <GameRecruitProgress :order="order" compact />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useRecruit } from '../../use/recruit'
  import { HistoryRecruitOrder } from '../../types/recruit'
  import IconUnitSpear from '../icons/IconUnitSpear.vue'
  import IconUnitArcher from '../icons/IconUnitArcher.vue'
  import IconUnitCatapult from '../icons/IconUnitCatapult.vue'
  import IconUnitDragon from '../icons/IconUnitDragon.vue'

  const UNITS = [
    { type: 'spearman', name: 'Lanceiro', icon: IconUnitSpear },
    { type: 'archer', name: 'Arqueiro', icon: IconUnitArcher },
    { type: 'catapult', name: 'Catapulta', icon: IconUnitCatapult },
    { type: 'dragon', name: 'Dragão', icon: IconUnitDragon },
  ] as const

  const APP = useApplicationStore()
  const recruit = useRecruit()

  const open = ref(true)

  /** The human's orders, the one closest to done first. */
  const orders = computed(() =>
    [...recruit.getPlayerOrders(APP.player)].sort(
      (a, b) => recruit.getRoundsLeft(a) - recruit.getRoundsLeft(b)
    )
  )

  const total = computed(() => recruit.getQueuedUnits(APP.player).count)

  const cityName = (order: HistoryRecruitOrder) =>
    APP.terrain[order.terrainId]?.city?.name ?? `Território ${order.terrainId}`

  const units = (order: HistoryRecruitOrder) =>
    UNITS.filter((u) => order.units[u.type] > 0).map((u) => ({
      ...u,
      count: order.units[u.type],
    }))

  const onOpenCity = async (id: number) => {
    APP.actives.terrain = id
    APP.absolute.battleWindow = false
    APP.absolute.technologies = false

    await nextTick

    APP.absolute.terrainInfo = true
  }
</script>

<template>
  <div class="flex flex-col gap-1 w-full" :data-recruit="order.terrainId">
    <div v-if="!compact" class="flex flex-wrap gap-3 text-sm">
      <span v-if="order.units.spearman" class="flex items-center gap-1">
        <IconUnitSpear class="w-4 h-4" />{{ order.units.spearman }}
      </span>
      <span v-if="order.units.archer" class="flex items-center gap-1">
        <IconUnitArcher class="w-4 h-4" />{{ order.units.archer }}
      </span>
      <span v-if="order.units.catapult" class="flex items-center gap-1">
        <IconUnitCatapult class="w-4 h-4" />{{ order.units.catapult }}
      </span>
      <span v-if="order.units.dragon" class="flex items-center gap-1">
        <IconUnitDragon class="w-4 h-4" />{{ order.units.dragon }}
      </span>
    </div>
    <div
      class="w-full rounded-full bg-dark-800 overflow-hidden"
      :class="compact ? 'h-1.5' : 'h-3'"
    >
      <div
        class="h-full rounded-full bg-amber-400 transition-all"
        :style="{ width: `${Math.round(recruit.getProgress(order) * 100)}%` }"
      />
    </div>
    <p :class="compact ? 'text-xs' : 'text-sm'">
      {{ roundsText }}
      <span v-if="!compact" class="opacity-70">
        ({{ Math.round(order.progress) }}/{{ order.required }} de produção)
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRecruit } from '../use/recruit'
  import { HistoryRecruitOrder } from '../types/recruit'

  const props = defineProps<{
    order: HistoryRecruitOrder
    compact?: boolean
  }>()

  const recruit = useRecruit()

  const roundsText = computed(() => {
    const rounds = recruit.getRoundsLeft(props.order)

    return rounds === 1
      ? 'Pronto na próxima rodada'
      : `Faltam ${rounds} rodadas`
  })
</script>

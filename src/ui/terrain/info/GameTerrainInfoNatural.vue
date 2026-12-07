<template>
  <div
    v-if="natural"
    data-terrain="natural"
    class="box-border flex flex-col gap-2 w-full p-3 rounded-lg border-2 border-solid border-lime-300 border-opacity-60 bg-lime-900 bg-opacity-20"
  >
    <div class="flex items-center gap-2">
      <img :src="`/icons/naturals/${natural.id}.svg`" alt="" class="w-9 h-9" />
      <div class="flex flex-col">
        <p class="text-xs uppercase tracking-wide text-lime-300">
          Recurso natural
        </p>
        <p class="text-lg font-bold">{{ natural.name }}</p>
      </div>
    </div>
    <p class="text-sm opacity-80">{{ natural.description }}</p>
    <div class="flex flex-wrap items-center gap-3">
      <span class="text-sm">Por rodada:</span>
      <GameTerrainInfoMarvelBonuses :bonuses="natural.bonuses" />
    </div>
    <p
      class="text-xs"
      :class="extracted ? 'text-green-400' : 'opacity-80'"
      data-natural="status"
    >
      {{ status }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { HistoryTerrain } from '../../../types/map'
  import { STRUCTURE_NAMES } from '../../../use/construction'
  import { useNaturals } from '../../../use/naturals'

  const props = defineProps<{ terrain: HistoryTerrain }>()

  const naturals = useNaturals()

  const natural = computed(() => naturals.getNatural(props.terrain.natural))
  const extracted = computed(() => naturals.isExtracted(props.terrain))

  const status = computed(() => {
    if (!natural.value) return ''
    if (props.terrain.city)
      return 'Há uma cidade aqui: não é possível extrair o recurso.'
    if (extracted.value)
      return props.terrain.owner
        ? `Extraído por ${props.terrain.owner}.`
        : 'Extraído.'

    const buildings = natural.value.structures
      .map((s) => STRUCTURE_NAMES[s])
      .join(' ou ')

    return `Anexe e construa ${buildings} para extrair.`
  })
</script>

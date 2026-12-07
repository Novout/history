<template>
  <div
    class="bg-blur text-white rounded-lg p-2 md:p-3 cursor-pointer select-none flex flex-col gap-1 text-sm md:text-base"
    title="Abrir culturas"
    data-hud="culture"
    @click="open"
  >
    <div class="flex items-center gap-2">
      <IconCulture class="w-6 h-6" />
      <p class="font-bold">Cultura</p>
    </div>
    <p class="text-sm opacity-80">
      {{ adopted }}/{{ total }} pesquisadas
      <span v-if="available > 0" class="text-green-400 font-bold">
        · {{ available }} {{ available === 1 ? 'disponível' : 'disponíveis' }}
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useCulture } from '../../use/culture'

  const APP = useApplicationStore()
  const culture = useCulture()

  const total = culture.getCultures().length
  const adopted = computed(() => APP.player?.cultures?.length ?? 0)
  const available = computed(
    () =>
      culture.getCultures().filter((c) => culture.canAdopt(APP.player, c.id))
        .length
  )

  const open = () => {
    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = false
    APP.absolute.religion = false
    APP.absolute.victory = false
    APP.absolute.culture = true
  }
</script>

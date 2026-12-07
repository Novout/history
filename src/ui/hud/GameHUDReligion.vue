<template>
  <div
    class="bg-blur text-white rounded-lg p-2 md:p-3 cursor-pointer select-none flex flex-col gap-1 text-sm md:text-base"
    title="Abrir religião"
    data-hud="religion"
    @click="open"
  >
    <div class="flex items-center gap-2">
      <img src="/icons/religion.svg" alt="" class="w-6 h-6" />
      <p class="font-bold">Religião</p>
    </div>
    <p class="text-sm opacity-80">{{ summary }}</p>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useReligion } from '../../use/religion'

  const APP = useApplicationStore()
  const religion = useReligion()

  const summary = computed(() => {
    const own = religion.getFounded(APP.player)

    if (own) {
      const count = religion.getFollowers(own.id).length

      return `${own.name} · ${count} ${count === 1 ? 'cidade' : 'cidades'}`
    }

    return religion.hasTheology(APP.player)
      ? 'Fundar uma religião'
      : 'Requer Teologia'
  })

  const open = () => {
    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = false
    APP.absolute.victory = false
    APP.absolute.culture = false
    APP.absolute.religion = true
  }
</script>

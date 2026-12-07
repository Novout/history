<template>
  <div
    class="bg-blur text-white rounded-lg p-2 md:p-3 cursor-pointer select-none flex items-center gap-2 text-sm md:text-base"
    title="Abrir vitórias"
    data-hud="victory"
    @click="open"
  >
    <IconVictory class="w-6 h-6" />
    <p class="font-bold">Vitórias</p>
  </div>
</template>

<script setup lang="ts">
  import { useApplicationStore } from '../../store/application'

  const APP = useApplicationStore()

  const open = () => {
    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.absolute.diplomacy = false
    APP.absolute.technologies = false
    APP.absolute.religion = false
    APP.absolute.culture = false
    APP.absolute.victory = true
  }
</script>

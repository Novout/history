<template>
  <GameHUD />
  <GameTerrainInfo v-if="APP.absolute.terrainInfo" />
  <GameTerrainBattle v-else-if="APP.absolute.battleWindow" />
  <GameDiplomacy v-else-if="APP.absolute.diplomacy" />
  <GameTechnologies v-else-if="APP.absolute.technologies" />
  <GameReligion v-else-if="APP.absolute.religion" />
  <GameVictories v-else-if="APP.absolute.victory" />
  <GameCultures v-else-if="APP.absolute.culture" />
  <!-- last, so it sits above the HUD -->
  <GameOver />
</template>

<script setup lang="ts">
  import { watch } from 'vue'
  import { useApplicationStore } from '../store/application'

  const APP = useApplicationStore()

  // another window opening closes the religion one, so it does not come back
  // when that window closes
  watch(
    () =>
      APP.absolute.terrainInfo ||
      APP.absolute.battleWindow ||
      APP.absolute.diplomacy ||
      APP.absolute.technologies,
    (open) => {
      if (!open) return

      APP.absolute.religion = false
      APP.absolute.victory = false
      APP.absolute.culture = false
    }
  )
</script>

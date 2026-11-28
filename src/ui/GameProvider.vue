<template>
  <GameHUD />
  <GameTerrainInfo v-if="APP.absolute.terrainInfo" />
  <GameTerrainBattle v-else-if="APP.absolute.battleWindow" />
  <GameDiplomacy v-else-if="APP.absolute.diplomacy" />
  <GameTechnologies v-else-if="APP.absolute.technologies" />
  <!-- last, so it sits above the HUD -->
  <GameOver />
</template>

<script setup lang="ts">
  import { useApplicationStore } from '../store/application'

  const APP = useApplicationStore()
</script>

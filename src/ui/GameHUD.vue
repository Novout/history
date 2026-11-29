<template>
  <GameHUDHeaderPlayers />
  <GameHUDHeaderData />
  <GameHUDRound />
  <GameHUDCities />
  <GameHUDBattles />
  <!-- bottom left: recruitment and constructions above the technologies,
       the minimap beside -->
  <div class="fixed bottom-5 left-5 z-max flex items-end gap-3">
    <div class="flex flex-col items-start gap-3">
      <GameHUDRecruits />
      <GameHUDConstructions />
      <GameHUDResearchNotice />
      <GameHUDTechnology />
    </div>
    <GameHUDMinimap />
  </div>
</template>

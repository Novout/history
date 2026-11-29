<template>
  <!-- top: the player cards and the resource bar share one row; when the
       window is too narrow for both, the resource bar drops to a second row
       instead of covering the cards -->
  <div
    class="fixed top-0 left-15 right-10 z-max flex flex-wrap items-start justify-between gap-x-5 gap-y-2 pointer-events-none"
    data-hud="top"
  >
    <GameHUDHeaderPlayers class="pointer-events-auto" />
    <GameHUDHeaderData class="pointer-events-auto" />
  </div>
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

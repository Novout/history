<template>
  <!-- top: the player cards and the resource bar share one row; when the
       window is too narrow for both, the resource bar drops to a second row
       instead of covering the cards -->
  <div
    class="fixed top-0 left-2 right-2 md:left-15 md:right-10 z-max flex flex-wrap items-start justify-between gap-x-5 gap-y-1 md:gap-y-2 pointer-events-none"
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
  <!-- on phones the minimap goes on top of the column, clear of the round
       button on the right -->
  <div
    class="fixed bottom-2 left-2 md:bottom-5 md:left-5 z-max flex flex-col md:flex-row items-start md:items-end gap-2 md:gap-3"
  >
    <div class="flex flex-col items-start gap-2 md:gap-3">
      <GameHUDRecruits />
      <GameHUDConstructions />
      <GameHUDEventNotice />
      <GameHUDResearchNotice />
      <GameHUDTechnology />
      <GameHUDCulture />
      <GameHUDReligion />
      <GameHUDVictory />
    </div>
    <GameHUDMinimap class="order-first md:order-none" />
  </div>
</template>

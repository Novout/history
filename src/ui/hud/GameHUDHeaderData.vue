<template>
  <header
    class="p-1.5 md:p-2 select-none gap-x-3 gap-y-1 md:gap-2 xl:gap-4 2xl:gap-8 text-white flex flex-wrap bg-blur items-center text-sm md:text-xl rounded-b-md"
  >
    <!-- each number explains itself on hover (GameHUDStat) -->
    <GameHUDStat stat="influence">
      <Influence
        >{{ APP.player?.resources.influence.toFixed(0)
        }}<Counter
          :value="computed(() => player.getInfluence(APP.player)).value"
      /></Influence>
    </GameHUDStat>
    <GameHUDStat stat="city">
      <City
        >{{ player.getCityTerritories(APP.player).length }}/{{
          APP.player?.cityLimit
        }}</City
      >
    </GameHUDStat>
    <GameHUDStat stat="trade">
      <Trade
        >{{ trade.getOpenedRoutes(APP.player).length }}/{{
          trade.getRouteLimit(APP.player)
        }}</Trade
      >
    </GameHUDStat>
    <GameHUDStat stat="military">
      <Militar
        >{{ computed(() => player.getAllUnitsCount(APP.player)) }}/{{
          computed(() => player.getMilitaryCapacity(APP.player))
        }}</Militar
      >
    </GameHUDStat>
    <GameHUDStat stat="science">
      <Science
        >{{ APP.player?.resources.science.toFixed(0)
        }}<Counter :value="computed(() => player.getScience(APP.player)).value"
      /></Science>
    </GameHUDStat>
    <GameHUDStat stat="culture">
      <Culture data-hud="culture-stock"
        >{{ culture.getStock(APP.player).toFixed(0)
        }}<Counter :value="computed(() => culture.getIncome(APP.player)).value"
      /></Culture>
    </GameHUDStat>
    <GameHUDStat stat="food">
      <Food
        >{{ APP.player?.resources.food.toFixed(0)
        }}<Counter :value="computed(() => player.getFood(APP.player)).value"
      /></Food>
    </GameHUDStat>
    <GameHUDStat stat="production">
      <Production
        >{{ APP.player?.resources.production.toFixed(0)
        }}<Counter
          :value="computed(() => player.getProduction(APP.player)).value"
      /></Production>
    </GameHUDStat>
    <GameHUDStat stat="gold">
      <Gold data-hud="gold"
        >{{ gold.getGold(APP.player).toFixed(0)
        }}<Counter
          :value="computed(() => gold.getGoldIncome(APP.player)).value"
      /></Gold>
    </GameHUDStat>
  </header>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { usePlayer } from '../../use/player'
  import { useTrade } from '../../use/trade'
  import { useGold } from '../../use/gold'
  import { useCulture } from '../../use/culture'

  const player = usePlayer()
  const trade = useTrade()
  const gold = useGold()
  const culture = useCulture()

  const APP = useApplicationStore()
</script>

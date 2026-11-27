<template>
  <header
    class="gap-5 cursor-pointer fixed text-white top-0 left-15 flex z-max items-start text-xl select-none"
  >
    <div
      :style="{ borderColor: APP.player?.color }"
      class="p-2 border-b-10 rounded-b-md shadow-lg bg-blur mr-10 w-18"
    >
      <p class="text-base font-bold select-none truncate">
        {{ APP.player?.name }}
      </p>
      <p
        class="text-xs opacity-80 truncate"
        :title="nationTitle(APP.player?.nation)"
      >
        {{ nation.getNation(APP.player?.nation)?.name }}
      </p>
      <div class="flex items-center justify-between">
        <IconEconomic class="w-6 h-6" />
        <p>{{ player.getEconomicPower(APP.player) }}</p>
      </div>
      <div class="flex items-center justify-between">
        <IconMilitaryPower class="w-6 h-6" />
        <p>{{ player.getMilitaryPower(APP.player) }}</p>
      </div>
    </div>
    <div
      v-for="(ia, index) in APP.IA"
      :key="index"
      :class="[APP.player?.players.known.includes(ia.name) ? 'p-2' : '']"
    >
      <div
        class="shadow-lg bg-blur border-b-5 rounded-b-md w-18"
        :style="{ borderColor: ia.color }"
        v-if="ia.isAlive"
        @click="openDiplomacy(ia.name)"
      >
        <p
          v-if="APP.player?.players.known.includes(ia.name)"
          class="text-base font-bold select-none truncate"
        >
          {{ ia.name }}
        </p>
        <p
          v-if="APP.player?.players.known.includes(ia.name)"
          class="text-xs opacity-80 truncate"
          :title="nationTitle(ia.nation)"
        >
          {{ nation.getNation(ia.nation)?.name }}
        </p>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-base items-center justify-between"
        >
          <IconEconomic class="w-5 h-5" />
          <p>{{ player.getEconomicPower(ia) }}</p>
        </div>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-base items-center justify-between"
        >
          <IconMilitaryPower class="w-5 h-5" />
          <p>{{ player.getMilitaryPower(ia) }}</p>
        </div>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-sm items-center justify-between gap-1"
          :title="`Opinião de ${ia.name} sobre você`"
        >
          <span
            class="w-3 h-3 rounded-full"
            :class="RELATION_DOT[diplomacy.getRelation(APP.player!, ia.name)]"
          />
          <p>{{ signed(diplomacy.getOpinion(ia, APP.player!.name)) }}</p>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
  import { useApplicationStore } from '../../store/application'
  import { usePlayer } from '../../use/player'
  import { useDiplomacy } from '../../use/diplomacy'
  import { useNation } from '../../use/nation'
  import { HistoryNationId } from '../../types/nation'
  import { HistoryRelation } from '../../types/player'

  const RELATION_DOT: Record<HistoryRelation, string> = {
    neutral: 'bg-gray-400',
    ally: 'bg-green-500',
    enemy: 'bg-red-500',
  }

  const APP = useApplicationStore()

  const player = usePlayer()
  const diplomacy = useDiplomacy()
  const nation = useNation()

  const nationTitle = (id?: HistoryNationId) =>
    nation
      .getNation(id)
      ?.bonuses.map((b) => b.label)
      .join('\n')

  const signed = (value: number) => {
    const rounded = Math.round(value)

    return rounded > 0 ? `+${rounded}` : `${rounded}`
  }

  const openDiplomacy = (name: string) => {
    if (!APP.player?.players.known.includes(name)) return

    APP.absolute.terrainInfo = false
    APP.absolute.battleWindow = false
    APP.actives.diplomacy = name
    APP.absolute.diplomacy = true
  }
</script>

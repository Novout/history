<template>
  <header
    class="gap-2 md:gap-5 cursor-pointer text-white flex flex-nowrap md:flex-wrap items-start text-xs md:text-xl select-none max-w-full overflow-x-auto md:overflow-visible"
  >
    <div
      :style="cardStyle(APP.player?.color)"
      class="p-1.5 md:p-2 border-b-6 md:border-b-10 rounded-b-md shadow-lg bg-blur mr-2 md:mr-10 w-14 md:w-18 flex-shrink-0"
    >
      <p class="text-xs md:text-base font-bold select-none truncate">
        {{ APP.player?.name }}
      </p>
      <p
        class="hidden md:block text-xs opacity-80 truncate"
        :title="nationTitle(APP.player?.nation)"
      >
        {{ nation.getNation(APP.player?.nation)?.name }}
      </p>
      <p
        v-if="nation.getLeader(APP.player?.leader)"
        class="hidden md:block text-xs opacity-80 truncate"
        :title="leaderTitle(APP.player?.leader)"
        data-leader
      >
        {{ nation.getLeader(APP.player?.leader)?.name }}
      </p>
      <div class="flex items-center justify-between">
        <IconEconomic class="w-4 h-4 md:w-6 md:h-6" />
        <p>{{ player.getEconomicPower(APP.player) }}</p>
      </div>
      <div class="flex items-center justify-between">
        <IconMilitaryPower class="w-4 h-4 md:w-6 md:h-6" />
        <p>{{ player.getMilitaryPower(APP.player) }}</p>
      </div>
    </div>
    <div v-for="(ia, index) in APP.IA" :key="index" class="flex-shrink-0">
      <!-- the same padding as the human's card, inside the card -->
      <div
        class="shadow-lg bg-blur border-b-5 rounded-b-md w-14 md:w-18 flex-shrink-0"
        :class="{ 'p-1.5 md:p-2': APP.player?.players.known.includes(ia.name) }"
        :style="cardStyle(ia.color)"
        v-if="ia.isAlive"
        @click="openDiplomacy(ia.name)"
      >
        <p
          v-if="APP.player?.players.known.includes(ia.name)"
          class="text-xs md:text-base font-bold select-none truncate"
        >
          {{ ia.name }}
        </p>
        <p
          v-if="APP.player?.players.known.includes(ia.name)"
          class="hidden md:block text-xs opacity-80 truncate"
          :title="nationTitle(ia.nation)"
        >
          {{ nation.getNation(ia.nation)?.name }}
        </p>
        <p
          v-if="
            APP.player?.players.known.includes(ia.name) &&
            nation.getLeader(ia.leader)
          "
          class="hidden md:block text-xs opacity-80 truncate"
          :title="leaderTitle(ia.leader)"
        >
          {{ nation.getLeader(ia.leader)?.name }}
        </p>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-xs md:text-base items-center justify-between"
        >
          <IconEconomic class="w-4 h-4 md:w-5 md:h-5" />
          <p>{{ player.getEconomicPower(ia) }}</p>
        </div>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-xs md:text-base items-center justify-between"
        >
          <IconMilitaryPower class="w-4 h-4 md:w-5 md:h-5" />
          <p>{{ player.getMilitaryPower(ia) }}</p>
        </div>
        <div
          v-if="APP.player?.players.known.includes(ia.name)"
          class="flex text-xs md:text-sm items-center justify-between gap-1"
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
  import { Color } from 'pixi.js'
  import { useApplicationStore } from '../../store/application'
  import { usePlayer } from '../../use/player'
  import { useDiplomacy } from '../../use/diplomacy'
  import { useNation } from '../../use/nation'
  import { HistoryNationId } from '../../types/nation'
  import { HistoryLeaderId } from '../../types/leader'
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

  const leaderTitle = (id?: HistoryLeaderId) =>
    nation
      .getLeader(id)
      ?.bonuses.map((b) => b.label)
      .join(' · ') ?? ''

  const nationTitle = (id?: HistoryNationId) =>
    nation
      .getNation(id)
      ?.bonuses.map((b) => b.label)
      .join('\n')

  /** Share of the player's colour in its card's background. */
  const TINT_ALPHA = 0.3

  /**
   * A player's card: its colour on the bottom border and, see-through, over
   * the dark blurred background, so the text stays readable.
   */
  const cardStyle = (color?: string) => {
    if (!color) return {}

    const { r, g, b } = new Color(color).toRgba()
    const [red, green, blue] = [r, g, b].map((v) => Math.round(v * 255))
    const tint = `rgba(${red}, ${green}, ${blue}, ${TINT_ALPHA})`

    return {
      borderColor: color,
      backgroundImage: `linear-gradient(${tint}, ${tint})`,
    }
  }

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

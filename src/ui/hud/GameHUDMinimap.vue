<template>
  <div
    data-hud="minimap"
    class="bg-blur text-white rounded-lg p-2 select-none flex flex-col gap-1"
  >
    <div class="flex items-center justify-between gap-2 px-1">
      <p class="text-sm font-bold">Mapa</p>
      <div class="flex items-center gap-1">
        <button
          data-minimap="zoom-out"
          class="minimap-button"
          title="Afastar"
          :disabled="zoom <= MIN_ZOOM"
          @click="setZoom(zoom / ZOOM_STEP)"
        >
          −
        </button>
        <span class="text-xs w-9 text-center opacity-80"
          >{{ Math.round(zoom * 100) }}%</span
        >
        <button
          data-minimap="zoom-in"
          class="minimap-button"
          title="Aproximar"
          :disabled="zoom >= MAX_ZOOM"
          @click="setZoom(zoom * ZOOM_STEP)"
        >
          +
        </button>
        <button
          data-minimap="reset"
          class="minimap-button"
          title="Mapa inteiro"
          @click="reset"
        >
          ⤢
        </button>
      </div>
    </div>
    <canvas
      ref="canvas"
      class="rounded cursor-pointer touch-none"
      :style="{ width: `${W}px`, height: `${H}px` }"
      title="Clique para mover a câmera; role para dar zoom; arraste para mover o mapa"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointerleave="dragging = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
  import { useApplicationStore } from '../../store/application'
  import { useCycleState } from '../../store/cycle'
  import { useOptionsState } from '../../store/options'
  import { useMap } from '../../use/map'
  import { useMinimap } from '../../use/minimap'
  import { useScreen } from '../../use/screen'
  import { BARBARIAN_MARK } from '../../use/colors'
  import { useWrap } from '../../use/wrap'

  const MIN_ZOOM = 1
  const MAX_ZOOM = 6
  const ZOOM_STEP = 1.5
  /** Pointer travel (px) below which a press is a click, not a drag */
  const CLICK_SLOP = 4

  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const OPTIONS = useOptionsState()
  const map = useMap()
  const minimap = useMinimap()
  const wrap = useWrap()

  const canvas = ref<HTMLCanvasElement | null>(null)
  // smaller on phones, where the HUD is compact
  const { isMobile } = useScreen()
  const W = computed(() => (isMobile.value ? 150 : 260))
  const H = computed(() => (isMobile.value ? 98 : 170))
  const zoom = ref(1)
  const center = ref({ x: 0, y: 0 })
  const dragging = ref<{
    x: number
    y: number
    center: { x: number; y: number }
    moved: number
  } | null>(null)

  let positions: { x: number; y: number }[] = []

  const radius = () => OPTIONS.map.radius
  const bounds = () => minimap.getBounds(positions, radius())

  // recomputed when the terrain, the explored hexes or the round change
  const visibility = computed(() => {
    void CYCLE.round
    void APP.explored.length

    return map.getVisibility()
  })

  const transform = () =>
    minimap.getTransform(bounds(), W.value, H.value, zoom.value, center.value)

  const toMap = (px: number, py: number) => {
    const { scale, offsetX, offsetY } = transform()

    return { x: (px - offsetX) / scale, y: (py - offsetY) / scale }
  }

  /** A flat-top hexagon, like the map tiles. */
  const hexPath = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number
  ) => {
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i
      const px = x + r * Math.cos(angle)
      const py = y + r * Math.sin(angle)
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
    }
    ctx.closePath()
  }

  const draw = () => {
    const ctx = canvas.value?.getContext('2d')

    if (!ctx || positions.length === 0) return

    const ratio = window.devicePixelRatio || 1
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, W.value, H.value)
    ctx.fillStyle = '#050505'
    ctx.fillRect(0, 0, W.value, H.value)

    const { scale, offsetX, offsetY } = transform()
    // a hair bigger than the tile, so neighbours meet without seams
    const r = radius() * scale * 1.02
    const sx = (x: number) => offsetX + x * scale
    const sy = (y: number) => offsetY + y * scale

    APP.terrain.forEach((terrain) => {
      const hex = minimap.getHex(
        terrain,
        visibility.value[terrain.id] ?? 'black',
        positions[terrain.id]
      )
      const x = sx(hex.x)
      const y = sy(hex.y)

      hexPath(ctx, x, y, r)
      ctx.fillStyle = hex.fill
      ctx.fill()

      if (hex.owner) {
        ctx.globalAlpha = 0.75
        ctx.fillStyle = hex.owner
        ctx.fill()
        ctx.globalAlpha = 1
      }

      if (hex.fog) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
        ctx.fill()
      }

      if (hex.wonder) {
        // a gold diamond
        const s = Math.max(3, r * 0.5)
        ctx.beginPath()
        ctx.moveTo(x, y - s)
        ctx.lineTo(x + s, y)
        ctx.lineTo(x, y + s)
        ctx.lineTo(x - s, y)
        ctx.closePath()
        ctx.fillStyle = '#ffd23f'
        ctx.fill()
        ctx.strokeStyle = '#5c3d00'
        ctx.lineWidth = 1
        ctx.stroke()
      }

      if (hex.marvel) {
        // a violet triangle with a gold outline
        const s = Math.max(3.5, r * 0.6)
        ctx.beginPath()
        ctx.moveTo(x, y - s)
        ctx.lineTo(x + s, y + s * 0.8)
        ctx.lineTo(x - s, y + s * 0.8)
        ctx.closePath()
        ctx.fillStyle = '#8b5cf6'
        ctx.fill()
        ctx.strokeStyle = '#ffd23f'
        ctx.lineWidth = 1.2
        ctx.stroke()
      }

      if (hex.city && hex.barbarian) {
        // a barbarian camp: a red cross, never the white square of a city
        const s = Math.max(2.5, r * 0.4)
        ctx.strokeStyle = BARBARIAN_MARK
        ctx.lineWidth = Math.max(1.5, r * 0.18)
        ctx.beginPath()
        ctx.moveTo(x - s, y - s)
        ctx.lineTo(x + s, y + s)
        ctx.moveTo(x + s, y - s)
        ctx.lineTo(x - s, y + s)
        ctx.stroke()
      } else if (hex.city) {
        const s = Math.max(2.5, r * 0.45)
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#111111'
        ctx.lineWidth = 1
        ctx.fillRect(x - s / 2, y - s / 2, s, s)
        ctx.strokeRect(x - s / 2, y - s / 2, s, s)
      }

      if (hex.squad) {
        const s = Math.max(1.8, r * 0.3)
        ctx.beginPath()
        ctx.arc(x + r * 0.45, y + r * 0.35, s, 0, Math.PI * 2)
        ctx.fillStyle = hex.squad
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    })

    // what the game camera shows now
    const viewport = APP.viewport

    if (viewport) {
      ctx.strokeStyle = '#ffd23f'
      ctx.lineWidth = 1.5
      // a wrapping map: the box also shows on the other side of the edge
      const period = APP.wrapWidth ? wrap.getPeriod() : 0
      const shifts = period ? [-period, 0, period] : [0]

      shifts.forEach((shift) =>
        ctx.strokeRect(
          sx(viewport.left + shift),
          sy(viewport.top),
          viewport.worldScreenWidth * scale,
          viewport.worldScreenHeight * scale
        )
      )
    }
  }

  let frame = 0
  const scheduleDraw = () => {
    if (frame) return

    frame = requestAnimationFrame(() => {
      frame = 0
      draw()
    })
  }

  /**
   * Redraws when the game camera moved. Checked every frame: code that moves
   * the camera (moveCenter, focusOn) does not emit the viewport's 'moved'.
   */
  let camera = ''
  const followCamera = () => {
    const v = APP.viewport

    if (!v) return

    const now = `${v.left},${v.top},${v.worldScreenWidth}`

    if (now !== camera) {
      camera = now
      scheduleDraw()
    }
  }

  const setZoom = (value: number, around?: { x: number; y: number }) => {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))

    if (around) {
      // keep the map point under the cursor in place
      const { scale } = transform()
      const point = toMap(around.x, around.y)
      const nextScale = (scale / zoom.value) * next

      center.value = {
        x: point.x - (around.x - W.value / 2) / nextScale,
        y: point.y - (around.y - H.value / 2) / nextScale,
      }
    }

    zoom.value = next
    center.value = minimap.clampCenter(center.value, bounds(), next)
  }

  const reset = () => {
    const b = bounds()

    zoom.value = 1
    center.value = { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }
  }

  const local = (e: PointerEvent | WheelEvent) => {
    const rect = canvas.value!.getBoundingClientRect()

    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onWheel = (e: WheelEvent) => {
    setZoom(e.deltaY < 0 ? zoom.value * 1.25 : zoom.value / 1.25, local(e))
  }

  const onPointerDown = (e: PointerEvent) => {
    const p = local(e)

    dragging.value = { ...p, center: { ...center.value }, moved: 0 }
    canvas.value?.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging.value) return

    const p = local(e)
    const dx = p.x - dragging.value.x
    const dy = p.y - dragging.value.y

    dragging.value.moved = Math.max(dragging.value.moved, Math.hypot(dx, dy))

    if (zoom.value > 1 && dragging.value.moved >= CLICK_SLOP) {
      const { scale } = transform()

      center.value = minimap.clampCenter(
        {
          x: dragging.value.center.x - dx / scale,
          y: dragging.value.center.y - dy / scale,
        },
        bounds(),
        zoom.value
      )
    }
  }

  /** A click (no drag) moves the game camera to that spot of the map. */
  const onPointerUp = (e: PointerEvent) => {
    const press = dragging.value
    dragging.value = null

    if (!press || press.moved >= CLICK_SLOP) return

    const p = local(e)
    const hex = minimap.getClosestHex(positions, toMap(p.x, p.y))

    if (hex) APP.viewport?.moveCenter(hex.x, hex.y)
  }

  /** Sizes the canvas buffer to its box (sharp on high-density screens). */
  const fitCanvas = () => {
    const el = canvas.value

    if (!el) return

    const ratio = window.devicePixelRatio || 1
    el.width = W.value * ratio
    el.height = H.value * ratio
  }

  // turning the phone or resizing the window across the phone width
  watch([W, H], () => {
    fitCanvas()
    reset()
    scheduleDraw()
  })

  onMounted(() => {
    fitCanvas()

    positions = minimap.getPositions()
    reset()
    scheduleDraw()

    APP.context?.ticker.add(followCamera)
  })

  onUnmounted(() => {
    APP.context?.ticker.remove(followCamera)
    if (frame) cancelAnimationFrame(frame)
  })

  watch([visibility, zoom, center], scheduleDraw)
  watch(() => APP.terrain, scheduleDraw, { deep: true })
</script>

<style scoped>
  .minimap-button {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 0.375rem;
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    border: none;
  }

  .minimap-button:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>

import { useRef, useEffect } from 'react'
import './App.css'

// ═══════════════════════════════════════════════════════════════
//  ✏️  EDIT THIS SECTION to change your composition
// ═══════════════════════════════════════════════════════════════

/* ── Background ────────────────────────────────────────────────
 *  src   : path to the image inside /public  (or a full URL)
 *  fit   : 'cover' | 'contain' | 'stretch'
 */
const BACKGROUND = {
  src: '/background.png',
  fit: 'cover',
}

/* ── Random generator config ───────────────────────────────────
 *  SEED         — change this number to get a new random layout
 *
 *  CLOUD_COUNT  — how many clouds to place  (max 10)
 *  CLOUD_SRCS   — image variants to pick from
 *  CLOUD_X      — [min, max] horizontal range in pixels
 *  CLOUD_Y      — [min, max] vertical   range in pixels
 *  CLOUD_SCALE  — [min, max] scale range
 *  CLOUD_HUE    — [min, max] hue-rotation range (degrees)
 *
 *  FLOWER_COUNT — how many flowers to place (max 1000)
 *  FLOWER_SRCS  — image variants to pick from
 *  FLOWER_X     — [min, max] horizontal range
 *  FLOWER_Y     — [min, max] vertical   range
 *  FLOWER_SCALE — [min, max] scale range
 *  FLOWER_HUE   — [min, max] hue-rotation range
 */
const SEED = 42

const CLOUD_COUNT  = 10
const CLOUD_SRCS   = ['/Cloud1.png', '/Cloud2.png', '/Cloud3.png', '/Cloud4.png']
const CLOUD_X      = [-200, 1500]
const CLOUD_Y      = [-100, 100]
const CLOUD_SCALE  = [0.4, 1.0]
const CLOUD_HUE    = [0, 0]          // 0 = no colour shift

const FLOWER_COUNT = 100
const FLOWER_SRCS  = ['/Flower1.png', '/Flower2.png', '/Flower3.png']
const FLOWER_X     = [-100, 1500]
const FLOWER_Y     = [350, 900]
const FLOWER_SCALE = [0.2, 0.5]
const FLOWER_HUE   = [0, 0]        // random hue across all flowers

/* ── Pixel-art filter ──────────────────────────────────────────
 *  1  = no filter (off)
 *  4  = light pixelation
 *  16 = heavy / retro pixelation
 */
const PIXEL_SIZE = 1

// ═══════════════════════════════════════════════════════════════
//  🚫 Don't touch below unless you know what you're doing
// ═══════════════════════════════════════════════════════════════

/* ── Seeded pseudo-random number generator (mulberry32) ──────── */
function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s += 0x6d2b79f5
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randRange(rng, min, max) {
  return min + rng() * (max - min)
}

function randItem(rng, arr) {
  return arr[Math.floor(rng() * arr.length)]
}

/* ── Build the overlay list from the config ──────────────────── */
function buildOverlays() {
  const rng = makeRng(SEED)
  const list = []

  const cloudCount  = Math.min(CLOUD_COUNT,  10)
  const flowerCount = Math.min(FLOWER_COUNT, 1000)

  for (let i = 0; i < cloudCount; i++) {
    list.push({
      src:     randItem(rng, CLOUD_SRCS),
      x:       Math.round(randRange(rng, CLOUD_X[0],  CLOUD_X[1])),
      y:       Math.round(randRange(rng, CLOUD_Y[0],  CLOUD_Y[1])),
      scale:   +randRange(rng, CLOUD_SCALE[0], CLOUD_SCALE[1]).toFixed(3),
      hue:     Math.round(randRange(rng, CLOUD_HUE[0],  CLOUD_HUE[1])),
      opacity: 1,
    })
  }

  for (let i = 0; i < flowerCount; i++) {
    const y = Math.round(randRange(rng, FLOWER_Y[0], FLOWER_Y[1]))

    // Scale grows linearly with Y: top of range → FLOWER_SCALE[0], bottom → FLOWER_SCALE[1]
    const t     = (y - FLOWER_Y[0]) / (FLOWER_Y[1] - FLOWER_Y[0])  // 0 at top, 1 at bottom
    const scale = +(FLOWER_SCALE[0] + t * (FLOWER_SCALE[1] - FLOWER_SCALE[0])).toFixed(3)

    list.push({
      src:     randItem(rng, FLOWER_SRCS),
      x:       Math.round(randRange(rng, FLOWER_X[0], FLOWER_X[1])),
      y,
      scale,
      hue:     Math.round(randRange(rng, FLOWER_HUE[0], FLOWER_HUE[1])),
      opacity: 1,
    })
  }

  return list
}

const OVERLAYS = buildOverlays()

/* ─── canvas helpers ─────────────────────────────────────────── */
function loadImg(src) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => res(img)
    img.onerror = rej
    img.src = src
  })
}

function applyPixelate(ctx, w, h, px) {
  if (px <= 1) return
  const src = ctx.getImageData(0, 0, w, h)
  const out = ctx.createImageData(w, h)
  const s = src.data, d = out.data
  for (let y = 0; y < h; y += px) {
    for (let x = 0; x < w; x += px) {
      const i = (y * w + x) * 4
      const r = s[i], g = s[i+1], b = s[i+2], a = s[i+3]
      for (let dy = 0; dy < px && y+dy < h; dy++) {
        for (let dx = 0; dx < px && x+dx < w; dx++) {
          const oi = ((y+dy)*w + (x+dx)) * 4
          d[oi]=r; d[oi+1]=g; d[oi+2]=b; d[oi+3]=a
        }
      }
    }
  }
  ctx.putImageData(out, 0, 0)
}

function drawBackground(ctx, img, w, h, fit) {
  if (!img) return
  if (fit === 'stretch') { ctx.drawImage(img, 0, 0, w, h); return }
  const ratio = fit === 'cover'
    ? Math.max(w / img.width, h / img.height)
    : Math.min(w / img.width, h / img.height)
  const sw = img.width  * ratio
  const sh = img.height * ratio
  ctx.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh)
}

/* ─── image cache (avoids re-fetching same src repeatedly) ──── */
const imgCache = new Map()
function cachedImg(src) {
  if (!imgCache.has(src)) imgCache.set(src, loadImg(src))
  return imgCache.get(src)
}

/* ─── main component ─────────────────────────────────────────── */
export default function App() {
  const canvasRef = useRef(null)

  useEffect(() => {
    let cancelled = false

    async function render() {
      const canvas = canvasRef.current
      if (!canvas) return

      const w = window.innerWidth
      const h = window.innerHeight
      canvas.width  = w
      canvas.height = h

      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, w, h)

      // ── background ──────────────────────────────────────────
      ctx.fillStyle = '#0d0d1a'
      ctx.fillRect(0, 0, w, h)

      if (BACKGROUND.src) {
        try {
          const bgImg = await cachedImg(BACKGROUND.src)
          if (cancelled) return
          drawBackground(ctx, bgImg, w, h, BACKGROUND.fit ?? 'cover')
        } catch { /* image missing — keep dark fill */ }
      }

      // ── overlays ─────────────────────────────────────────────
      // Pre-load all unique sources in parallel, then draw in order
      const uniqueSrcs = [...new Set(OVERLAYS.map(o => o.src))]
      await Promise.allSettled(uniqueSrcs.map(s => cachedImg(s)))
      if (cancelled) return

      for (const ov of OVERLAYS) {
        let img
        try { img = await cachedImg(ov.src) } catch { continue }

        const tw = Math.round(img.width  * (ov.scale ?? 1))
        const th = Math.round(img.height * (ov.scale ?? 1))

        const tmp = document.createElement('canvas')
        tmp.width  = tw
        tmp.height = th
        const tc = tmp.getContext('2d')
        if (ov.hue) tc.filter = `hue-rotate(${ov.hue}deg)`
        tc.drawImage(img, 0, 0, tw, th)

        ctx.globalAlpha = ov.opacity ?? 1
        ctx.drawImage(tmp, ov.x ?? 0, ov.y ?? 0)
        ctx.globalAlpha = 1
      }

      // ── pixel-art filter ─────────────────────────────────────
      if (PIXEL_SIZE > 1) applyPixelate(ctx, w, h, Math.round(PIXEL_SIZE))
    }

    render()
    return () => { cancelled = true }
  }, [])

  return <canvas ref={canvasRef} className="main-canvas" />
}

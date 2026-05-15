import { useRef, useEffect, useState } from 'react'
import './App.css'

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
/* ─── parse URL path into initial text ───────────────────────────
   /Te_amo_con_todo_mi_corazón  →  "Te amo con todo mi corazón"
   Underscores become spaces; URI-encoded chars (e.g. %C3%B3) are decoded.
──────────────────────────────────────────────────────────────── */
function pathToText(pathname) {
  // strip leading slash, decode percent-encoding, replace _ with space
  const raw = pathname.replace(/^\//, '')
  try {
    return decodeURIComponent(raw).replace(/_/g, ' ')
  } catch {
    return raw.replace(/_/g, ' ')
  }
}

export default function App() {
  const [inputText, setInputText] = useState(() => pathToText(window.location.pathname))
  const [configs, setConfigs] = useState([])
  const canvasRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    async function loadConfigs() {
      const promises = []
      // Check folders 1 to 20 for landscapeConfigs
      for (let i = 1; i <= 20; i++) {
        promises.push(
          fetch(`/landscapes/${i}/landscapeConfig.json`)
            .then(res => res.ok ? res.json() : null)
            .catch(() => null)
        )
      }
      const results = await Promise.all(promises)
      const validConfigs = results.filter(Boolean)
      if (!cancelled && validConfigs.length > 0) {
        setConfigs(validConfigs)
      }
    }
    loadConfigs()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false

    // ── Decode input bytes ──────────────────────────────────────
    const bytes = inputText.split('').map(ch => ch.charCodeAt(0))
    const hasText = bytes.length > 0

    const sceneOverlays = []
    let sceneHue = 0
    let bgConfig = null
    let pixelSize = 1

    if (hasText && configs.length > 0) {
      // Byte 0 -> Select landscape config
      const landscapeIndex = bytes[0] % configs.length
      const activeConfig = configs[landscapeIndex]
      const { BACKGROUND, SEED, GLOBAL_HUE, PIXEL_SIZE, ELEMENTS } = activeConfig

      bgConfig = BACKGROUND
      pixelSize = PIXEL_SIZE || 1

      // The rest of the bytes are processed for what was done before
      const remainingBytes = bytes.slice(1)
      const hasRemaining = remainingBytes.length > 0

      // Byte 0 (of remaining) → small global hue variation (-10° to +10°)
      sceneHue = hasRemaining
        ? GLOBAL_HUE + ((remainingBytes[0] * 47) % 21) - 10
        : GLOBAL_HUE

      let byteIndex = 1
      
      // Process configured elements
      ELEMENTS.forEach((el, index) => {
        if (!el.is_masive) {
          const minCount = el.no_range[0]
          const maxCount = el.no_range[1]
          const countRange = maxCount - minCount + 1
          
          let count = 0;
          let assignedByte = 0;
          
          if (remainingBytes.length > byteIndex) {
            assignedByte = remainingBytes[byteIndex]
            const prime = [17, 23, 31, 37, 41, 43, 47][index % 7]
            count = minCount + ((assignedByte * prime) % countRange)
          }
          
          byteIndex++
          
          for (let i = 0; i < count; i++) {
            let x, y, scale;
            const rng = makeRng(SEED + i * 555 + assignedByte + index * 111)
            
            if (el.name === 'cloud') {
              const frac = count > 1 ? i / (count - 1) : 0.5
              x = Math.round(el.x_range[0] + frac * (el.x_range[1] - el.x_range[0]))
              y = Math.round(el.y_range[0] + ((i % 3) / 2) * (el.y_range[1] - el.y_range[0]))
              scale = +(el.scale[0] + frac * (el.scale[1] - el.scale[0])).toFixed(3)
            } else {
              x = Math.round(randRange(rng, el.x_range[0], el.x_range[1]))
              y = Math.round(randRange(rng, el.y_range[0], el.y_range[1]))
              scale = +(el.scale[0] + rng() * (el.scale[1] - el.scale[0])).toFixed(3)
            }
            
            sceneOverlays.push({ src: el.sources[i % el.sources.length], x, y, scale, hue: 0, opacity: 1 })
          }
        } else {
          // Massive element (flowers)
          const remainingForMassive = remainingBytes.slice(byteIndex)
          const bits = remainingForMassive.flatMap(b =>
            Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1)
          )
          
          bits.forEach((bit, idx) => {
            if (bit === 0) return
            const rng = makeRng(SEED + idx * 1337 + index * 111)
            const x = Math.round(randRange(rng, el.x_range[0], el.x_range[1]))
            const y = Math.round(randRange(rng, el.y_range[0], el.y_range[1]))
            
            const t = (y - el.y_range[0]) / (el.y_range[1] - el.y_range[0])
            const scale = +(el.scale[0] + t * (el.scale[1] - el.scale[0])).toFixed(3)
            
            sceneOverlays.push({ src: el.sources[idx % el.sources.length], x, y, scale, hue: 0, opacity: 1 })
          })
        }
      })
    }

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

      if (configs.length === 0) {
        ctx.fillStyle = '#444444'
        ctx.font = '40px VT323, monospace'
        ctx.textAlign = 'center'
        ctx.fillText('Cargando paisajes...', w / 2, h / 2)
        canvas.style.filter = 'none'
        return
      }

      // If no text, show a placeholder screen and skip the rest
      if (!hasText) {
        ctx.fillStyle = '#444444'
        ctx.font = '40px VT323, monospace'
        ctx.textAlign = 'center'
        ctx.fillText('Esperando texto...', w / 2, h / 2 - 20)
        ctx.font = '24px VT323, monospace'
        ctx.fillStyle = '#333333'
        ctx.fillText('Cada letra añade magia al lienzo.', w / 2, h / 2 + 20)
        canvas.style.filter = 'none'
        return
      }

      if (bgConfig && bgConfig.src) {
        try {
          const bgImg = await cachedImg(bgConfig.src)
          if (cancelled) return
          drawBackground(ctx, bgImg, w, h, bgConfig.fit ?? 'cover')
        } catch { /* image missing — keep dark fill */ }
      }

      // ── overlays ─────────────────────────────────────────────
      const uniqueSrcs = [...new Set(sceneOverlays.map(o => o.src))]
      await Promise.allSettled(uniqueSrcs.map(s => cachedImg(s)))
      if (cancelled) return

      for (const ov of sceneOverlays) {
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
      if (pixelSize > 1) applyPixelate(ctx, w, h, Math.round(pixelSize))

      // ── global hue via CSS filter on the canvas element ───────
      canvas.style.filter = sceneHue !== 0 ? `hue-rotate(${sceneHue}deg)` : 'none'
    }

    render()
    return () => {
      cancelled = true
      // clear stale hue when effect is torn down
      if (canvasRef.current) canvasRef.current.style.filter = 'none'
    }
  }, [inputText, configs])

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=VT323&display=swap');
        
        .mc-input {
          font-family: 'VT323', monospace;
          font-size: 2.5rem;
          color: #2b2112;
          background: #fdf6e3;
          border: 8px solid #d4c4a8;
          border-top-color: #e8dbb9;
          border-left-color: #e8dbb9;
          border-bottom-color: #b5a283;
          border-right-color: #b5a283;
          border-radius: 0;
          outline: none;
          padding: 30px;
          transition: all 0.2s;
          box-shadow: 10px 10px 0px rgba(0,0,0,0.3);
          line-height: 1.2;
        }
        
        .mc-input:focus {
          background: #fffdf5;
          border-color: #e8dbb9;
          border-bottom-color: #c4b08d;
          border-right-color: #c4b08d;
          box-shadow: 15px 15px 0px rgba(0,0,0,0.4);
        }
        
        .mc-input::placeholder {
          color: #bfae91;
        }
      `}</style>

      <canvas ref={canvasRef} className="main-canvas" />

      {/* ── input ── */}
      <textarea
        className="mc-input"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '80%',
          maxWidth: '700px',
          height: '60%',
          maxHeight: '500px',
          zIndex: 10,
          resize: 'none',
        }}
        placeholder="Escribe tu carta aquí..."
        value={inputText}
        onChange={(e) => {
          const val = e.target.value
          setInputText(val)
          // keep URL in sync so the page stays shareable
          const encoded = val.replace(/ /g, '_')
          window.history.replaceState(null, '', '/' + encodeURIComponent(encoded).replace(/%5F/g, '_'))
        }}
      />
    </>
  )
}

// Selector de color plano: campo de saturación y brillo, tono, HEX, RGB y HSB.
import { useRef, useState } from 'react'
import { hexARgb, hsbARgb, leerHex, rgbAHex, rgbAHsb, type Hsb } from '../nucleo/color.ts'
import { CampoNumero } from './CampoNumero.tsx'

const hexDe = (c: Hsb) => rgbAHex(...hsbARgb(c))

export function CampoColor({ color, alCambiar }: { color: string; alCambiar: (hex: string) => void }) {
  // Se guarda en HSB para no perder el tono en los grises y el negro.
  const [propio, setPropio] = useState<{ hex: string; hsb: Hsb }>(() => ({ hex: color, hsb: rgbAHsb(...hexARgb(color)) }))
  const [hex, setHex] = useState<string | null>(null)
  const campo = useRef<HTMLDivElement>(null)
  const hsb = propio.hex === color ? propio.hsb : rgbAHsb(...hexARgb(color))
  const rgb = hexARgb(color)

  const fijar = (n: Hsb) => {
    const nuevo = hexDe(n)
    setPropio({ hex: nuevo, hsb: n })
    alCambiar(nuevo)
  }
  const puntero = (e: React.PointerEvent) => {
    const r = campo.current!.getBoundingClientRect()
    const limitar = (v: number) => Math.min(100, Math.max(0, v * 100))
    fijar({ h: hsb.h, s: limitar((e.clientX - r.left) / r.width), b: 100 - limitar((e.clientY - r.top) / r.height) })
  }
  function teclado(e: React.KeyboardEvent) {
    const paso = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] }[e.key]
    if (!d) return
    e.preventDefault()
    fijar({ h: hsb.h, s: Math.min(100, Math.max(0, hsb.s + d[0])), b: Math.min(100, Math.max(0, hsb.b + d[1])) })
  }
  const numero = (letra: string, nombre: string, valor: number, max: number, cambiar: (n: number) => void) => (
    <label key={nombre}>
      <span aria-hidden="true">{letra}</span>
      <CampoNumero valor={valor} min={0} max={max} etiqueta={nombre} alCambiar={cambiar} />
    </label>
  )

  return (
    <div className="campo-color">
      <div
        ref={campo} className="campo-sb" tabIndex={0} role="slider" aria-label="Saturación y brillo (flechas)"
        aria-valuenow={Math.round(hsb.s)} aria-valuetext={`Saturación ${Math.round(hsb.s)} %, brillo ${Math.round(hsb.b)} %`}
        style={{ backgroundColor: `hsl(${hsb.h} 100% 50%)` }}
        onKeyDown={teclado}
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture(e.pointerId)
          puntero(e)
        }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) puntero(e) }}
      >
        <span style={{ left: `${hsb.s}%`, top: `${100 - hsb.b}%` }} />
      </div>
      <input type="range" className="tono" min={0} max={359} value={Math.round(hsb.h) % 360} aria-label="Tono" onChange={(e) => fijar({ ...hsb, h: Number(e.target.value) })} />
      <div className="cifras-color">
        {numero('H', 'Tono en grados', hsb.h, 360, (h) => fijar({ ...hsb, h }))}
        {numero('S', 'Saturación HSB', hsb.s, 100, (s) => fijar({ ...hsb, s }))}
        {numero('B', 'Brillo HSB', hsb.b, 100, (b) => fijar({ ...hsb, b }))}
        {['R', 'G', 'B'].map((letra, i) => numero(letra, ['Rojo', 'Verde', 'Azul'][i], rgb[i], 255, (n) => {
          const nuevo = [...rgb] as [number, number, number]
          nuevo[i] = n
          alCambiar(rgbAHex(...nuevo))
        }))}
      </div>
      <label className="hex">
        HEX
        <input
          value={hex ?? color} maxLength={7} spellCheck={false}
          onChange={(e) => {
            setHex(e.target.value)
            const n = leerHex(e.target.value)
            if (n && e.target.value.replace('#', '').length === 6) alCambiar(n)
          }}
          onBlur={() => {
            const n = hex === null ? null : leerHex(hex)
            if (n) alCambiar(n)
            setHex(null)
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        />
      </label>
    </div>
  )
}

/** Muestra que despliega el selector debajo; para usar dentro de diálogos. */
export function BotonColor({ color, etiqueta, alCambiar }: { color: string; etiqueta: string; alCambiar: (hex: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="boton-color">
      <button
        type="button" className="boton" aria-label={`${etiqueta}: ${color}`} aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
      >
        <span className="muestra-info" style={{ background: color }} /> {etiqueta}
      </button>
      {abierto && <CampoColor color={color} alCambiar={alCambiar} />}
    </div>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { crearPunta, PREAJUSTES, type Preajuste } from '../pincel/puntas.ts'
import { CampoNumero } from './CampoNumero.tsx'

const LADO = 36

function Muestra({ punta }: { punta: Preajuste }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const datos = useMemo(() => crearPunta(LADO - 8, punta), [punta])
  useEffect(() => {
    const g = lienzo.current!.getContext('2d')!
    const imagen = g.createImageData(datos.ancho, datos.alto)
    for (let i = 0; i < datos.alfa.length; i++) imagen.data.set([217, 226, 238, datos.alfa[i]], i * 4)
    g.clearRect(0, 0, LADO, LADO)
    g.putImageData(imagen, Math.floor((LADO - datos.ancho) / 2), Math.floor((LADO - datos.alto) / 2))
  }, [datos])
  return <canvas ref={lienzo} width={LADO} height={LADO} aria-hidden="true" />
}

const AJUSTES = [
  ['tamano', 'Tamaño', 1, 500], ['dureza', 'Dureza', 0, 100], ['espaciado', 'Espaciado', 1, 200],
  ['angulo', 'Ángulo', -180, 180], ['redondez', 'Redondez', 5, 100], ['dispersion', 'Dispersión', 0, 500],
] as const

/** Preajustes de punta y sus ajustes, junto al cursor. */
export function SelectorPunta({ editor }: { editor: Editor }) {
  const sitio = editor.selectorPunta!
  const caja = useRef<HTMLDivElement>(null)
  const [posicion, setPosicion] = useState({ left: sitio.x, top: sitio.y })
  const opciones = editor.opciones[editor.herramientaId]

  useLayoutEffect(() => {
    const r = caja.current!.getBoundingClientRect()
    setPosicion({
      left: Math.max(4, Math.min(sitio.x, window.innerWidth - r.width - 4)),
      top: Math.max(4, Math.min(sitio.y, window.innerHeight - r.height - 4)),
    })
  }, [sitio])

  useEffect(() => {
    caja.current!.querySelector<HTMLButtonElement>('[aria-checked="true"], button')?.focus()
    const fuera = (e: PointerEvent) => {
      const el = e.target as Element
      // El lienzo y el botón que lo abre lo cierran por su cuenta.
      if (!caja.current?.contains(el) && !(el instanceof HTMLCanvasElement) && !el.closest('.boton-punta')) editor.abrirSelectorPunta(null)
    }
    window.addEventListener('pointerdown', fuera, true)
    return () => window.removeEventListener('pointerdown', fuera, true)
  }, [editor])

  function teclado(e: React.KeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      return editor.abrirSelectorPunta(null)
    }
    const celdas = [...caja.current!.querySelectorAll<HTMLButtonElement>('.puntas button')]
    const i = celdas.indexOf(e.target as HTMLButtonElement)
    const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key]
    if (i < 0 || !salto) return
    // Las flechas recorren la rejilla sin mover la capa.
    e.preventDefault()
    const destino = celdas[(i + salto + celdas.length) % celdas.length]
    destino.focus()
    destino.click()
  }

  return (
    <div ref={caja} className="selector-punta" role="dialog" aria-label="Punta del pincel" style={posicion} onKeyDown={teclado}>
      <div className="puntas" role="radiogroup" aria-label="Preajustes de punta">
        {PREAJUSTES.map((p) => (
          <button
            key={p.id} role="radio" aria-checked={opciones.punta === p.id} aria-label={p.nombre} title={p.nombre}
            tabIndex={opciones.punta === p.id ? 0 : -1} onClick={() => editor.elegirPunta(p.id)}
          >
            <Muestra punta={p} />
          </button>
        ))}
      </div>
      {AJUSTES.filter(([clave]) => clave in opciones).map(([clave, etiqueta, min, max]) => (
        <div className="opcion" key={clave}>
          <span>{etiqueta}</span>
          <input type="range" min={min} max={max} value={opciones[clave] as number} aria-label={etiqueta} onChange={(e) => editor.fijarOpcion(clave, Number(e.target.value))} />
          <CampoNumero valor={opciones[clave] as number} min={min} max={max} etiqueta={`${etiqueta}, valor`} alCambiar={(n) => editor.fijarOpcion(clave, n)} />
        </div>
      ))}
    </div>
  )
}

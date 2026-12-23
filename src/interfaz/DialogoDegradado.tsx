// Editor de degradados: preajustes y paradas de color y de opacidad.
import { useRef, useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import {
  anadirParada, cambiarParada, colorReal, PREAJUSTES_DEGRADADO, quitarParada, type Degradado,
} from '../nucleo/degradado.ts'
import { CampoColor } from './CampoColor.tsx'
import { CampoNumero } from './CampoNumero.tsx'
import { fondoDegradado, rgbDe } from './muestraDegradado.ts'
import { Ventana } from './Ventana.tsx'

type Lista = 'colores' | 'opacidades'
interface Elegida { lista: Lista; indice: number }

export default function DialogoDegradado({ editor }: { editor: Editor }) {
  const [antes] = useState(editor.degradado)
  const [elegida, setElegida] = useState<Elegida>({ lista: 'colores', indice: 0 })
  const barra = useRef<HTMLDivElement>(null)
  const d = editor.degradado
  const { primario, secundario } = editor
  const fijar = (n: Degradado) => editor.fijarDegradado({ ...n, nombre: 'Personalizado' })
  const cerrar = (aceptar: boolean) => {
    if (!aceptar) editor.fijarDegradado(antes)
    editor.abrirDialogo(null)
  }

  const posicionDe = (x: number) => {
    const r = barra.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (x - r.left) / r.width))
  }
  const anadir = (lista: Lista, pos: number) => {
    const n = anadirParada(editor.degradado, lista, pos, primario, secundario)
    if (n.indice < 0) return
    fijar(n.degradado)
    setElegida({ lista, indice: n.indice })
  }
  const quitar = (lista: Lista, indice: number) => {
    fijar(quitarParada(editor.degradado, lista, indice))
    setElegida({ lista, indice: 0 })
  }

  const fila = (lista: Lista) => (
    <div
      className={`paradas de-${lista}`} role="group" aria-label={lista === 'colores' ? 'Paradas de color' : 'Paradas de opacidad'}
      onPointerDown={(e) => { if (e.target === e.currentTarget) anadir(lista, posicionDe(e.clientX)) }}
    >
      {d[lista].map((p, i) => (
        <button
          key={i} type="button" role="slider" className="parada"
          aria-pressed={elegida.lista === lista && elegida.indice === i}
          aria-label={`Parada de ${lista === 'colores' ? 'color' : 'opacidad'} ${i + 1}. Flechas la mueven; Supr la quita.`}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.pos * 100)}
          style={{
            left: `${p.pos * 100}%`,
            background: 'color' in p ? rgbDe(p.color, primario, secundario) : `rgb(${[0, 0, 0].map(() => Math.round((1 - p.alfa) * 255)).join(',')})`,
          }}
          onFocus={() => setElegida({ lista, indice: i })}
          onPointerDown={(e) => {
            e.preventDefault()
            e.currentTarget.focus()
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) fijar(cambiarParada(editor.degradado, lista, i, { pos: posicionDe(e.clientX) }))
          }}
          onKeyDown={(e) => {
            const paso = (e.shiftKey ? 10 : 1) / 100
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              fijar(cambiarParada(d, lista, i, { pos: p.pos + (e.key === 'ArrowLeft' ? -paso : paso) }))
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
              e.preventDefault()
              quitar(lista, i)
            }
          }}
        />
      ))}
    </div>
  )

  const parada = d[elegida.lista][elegida.indice] ?? d[elegida.lista][0]
  const indice = d[elegida.lista][elegida.indice] ? elegida.indice : 0

  return (
    <Ventana titulo="Editor de degradados" alCerrar={() => cerrar(false)}>
      <div className="editor-degradado">
        <div className="preajustes" role="group" aria-label="Preajustes">
          {PREAJUSTES_DEGRADADO.map((p) => (
            <button
              key={p.nombre} type="button" aria-label={p.nombre} title={p.nombre} aria-pressed={d.nombre === p.nombre}
              style={{ background: fondoDegradado(p, primario, secundario) }}
              onClick={() => { editor.fijarDegradado(p); setElegida({ lista: 'colores', indice: 0 }) }}
            />
          ))}
        </div>
        <div className="edicion-paradas">
          {fila('opacidades')}
          <div ref={barra} className="barra-degradado" style={{ background: fondoDegradado(d, primario, secundario) }} />
          {fila('colores')}
        </div>
        <p className="nota">Haz clic encima o debajo de la barra para añadir una parada.</p>
        <div className="opcion">
          <span>Posición</span>
          <CampoNumero valor={parada.pos * 100} min={0} max={100} etiqueta="Posición de la parada en porcentaje" alCambiar={(n) => fijar(cambiarParada(d, elegida.lista, indice, { pos: n / 100 }))} />
          <span className="sufijo">%</span>
          {'alfa' in parada && (
            <>
              <span>Opacidad</span>
              <CampoNumero valor={parada.alfa * 100} min={0} max={100} etiqueta="Opacidad de la parada" alCambiar={(n) => fijar(cambiarParada(d, 'opacidades', indice, { alfa: n / 100 }))} />
              <span className="sufijo">%</span>
            </>
          )}
          <button type="button" className="boton" disabled={d[elegida.lista].length <= 2} onClick={() => quitar(elegida.lista, indice)}>Quitar parada</button>
        </div>
        {'color' in parada && (
          <>
            <div className="opcion botones-opcion" role="group" aria-label="Color de la parada">
              {(['frontal', 'fondo'] as const).map((c) => (
                <button key={c} type="button" className="boton" aria-pressed={parada.color === c} onClick={() => fijar(cambiarParada(d, 'colores', indice, { color: c }))}>
                  {c === 'frontal' ? 'Color frontal' : 'Color de fondo'}
                </button>
              ))}
            </div>
            <CampoColor color={colorReal(parada.color, primario, secundario)} alCambiar={(color) => fijar(cambiarParada(editor.degradado, 'colores', indice, { color }))} />
          </>
        )}
      </div>
      <div className="botones">
        <button className="boton" onClick={() => cerrar(false)}>Cancelar</button>
        <button className="boton-principal" autoFocus onClick={() => cerrar(true)}>Aceptar</button>
      </div>
    </Ventana>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { IconoHistoria } from '../herramientas/iconos.ts'
import { CabeceraPanel } from './CabeceraPanel.tsx'

export function PanelHistorial({ editor }: { editor: Editor }) {
  const { pasos, indice } = editor.historial
  const lista = useRef<HTMLOListElement>(null)
  const [plegado, setPlegado] = useState(false)

  useEffect(() => {
    // Desplaza solo la lista, sin mover el resto de la página.
    const el = lista.current
    const actual = el?.children[indice] as HTMLElement | undefined
    if (!el || !actual) return
    const arriba = actual.offsetTop - el.offsetTop
    if (arriba < el.scrollTop) el.scrollTop = arriba
    else if (arriba + actual.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = arriba + actual.offsetHeight - el.clientHeight
  }, [indice, pasos.length, plegado])

  return (
    <section className={`panel-historial${plegado ? ' plegado' : ''}`} aria-label="Historial">
      <CabeceraPanel titulo="Historial" plegado={plegado} alPulsar={() => setPlegado(!plegado)} />
      <ol ref={lista} hidden={plegado}>
        {pasos.map((paso, i) => (
          <li key={paso.id}>
            <button
              className="origen-historia"
              aria-pressed={editor.fuenteHistoria.id === paso.id}
              aria-label={`Usar «${paso.etiqueta}» como origen del pincel de historia`}
              title="Origen del pincel de historia"
              onClick={() => editor.fijarOrigenHistoria(i)}
            >
              {editor.fuenteHistoria.id === paso.id && <IconoHistoria size={12} />}
            </button>
            <button
              className={i > indice ? 'futuro' : undefined}
              aria-current={i === indice ? 'step' : undefined}
              onClick={() => editor.irAPaso(i)}
            >
              {paso.etiqueta}
            </button>
          </li>
        ))}
      </ol>
      {!plegado && !pasos.some((p) => p.id === editor.fuenteHistoria.id) && (
        <p className="nota-origen">Origen del pincel de historia fijado: «{editor.fuenteHistoria.etiqueta}» (ya fuera de la lista).</p>
      )}
    </section>
  )
}

import { useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { CabeceraPanel } from './CabeceraPanel.tsx'
import { CampoNumero } from './CampoNumero.tsx'

const NUMEROS = [
  ['interlineado', 'Interlineado (px, 0 auto)', 0, 1000], ['espaciado', 'Espaciado (milésimas)', -200, 1000], ['escalaH', 'Escala horizontal (%)', 10, 500],
] as const

/** Carácter y párrafo: solo aparece con una herramienta de texto. */
export function PanelTexto({ editor }: { editor: Editor }) {
  const [plegado, setPlegado] = useState(true)
  if (editor.herramienta.opcionesDe !== 'texto') return null
  const valor = (clave: string) => editor.opcion<number>(clave, 'texto')
  const marcado = (clave: string) => editor.opcion<boolean>(clave, 'texto')
  return (
    <section className={`panel-texto${plegado ? ' plegado' : ''}`} aria-label="Carácter y párrafo">
      <CabeceraPanel titulo="Carácter y párrafo" plegado={plegado} alPulsar={() => setPlegado(!plegado)} />
      {!plegado && (
        <div className="cuerpo-texto">
          {NUMEROS.map(([clave, etiqueta, min, max]) => (
            <div className="opcion" key={clave}>
              <span>{etiqueta}</span>
              <CampoNumero valor={valor(clave)} min={min} max={max} etiqueta={etiqueta} alCambiar={(n) => editor.fijarOpcion(clave, n, 'texto')} />
            </div>
          ))}
          {([['subrayado', 'Subrayado'], ['tachado', 'Tachado']] as const).map(([clave, etiqueta]) => (
            <label className="opcion" key={clave} style={{ justifyContent: 'flex-start' }}>
              <input type="checkbox" checked={marcado(clave)} onChange={(e) => editor.fijarOpcion(clave, e.target.checked, 'texto')} />
              {etiqueta}
            </label>
          ))}
          {'queryLocalFonts' in window && !editor.fuentesSistema.length && (
            <button className="boton" onClick={() => void editor.cargarFuentesDelSistema()}>Usar fuentes del sistema</button>
          )}
        </div>
      )}
    </section>
  )
}

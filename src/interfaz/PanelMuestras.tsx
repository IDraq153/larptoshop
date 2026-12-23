import { useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { CabeceraPanel } from './CabeceraPanel.tsx'

const BASICAS = [
  '#000000', '#404040', '#808080', '#bfbfbf', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00897b',
  '#00acc1', '#1e88e5', '#3949ab', '#8e24aa', '#d81b60', '#6d4c41', '#ffccbc', '#d7a98c', '#8d5a3b', '#0b1f3a',
]

export function PanelMuestras({ editor }: { editor: Editor }) {
  const [plegado, setPlegado] = useState(true)

  const muestra = (c: string, propia: boolean) => (
    <button
      key={`${propia}${c}`}
      style={{ background: c }}
      aria-label={`Muestra ${c}${propia ? ' (añadida; Supr la quita)' : ''}`}
      title={`${c}. Clic: frontal; Alt o Ctrl + clic: fondo`}
      onClick={(e) => editor.fijarColor(e.altKey || e.ctrlKey || e.metaKey ? 'secundario' : 'primario', c)}
      onKeyDown={(e) => {
        if (!propia || (e.key !== 'Delete' && e.key !== 'Backspace')) return
        e.preventDefault()
        editor.fijarMuestrasColor(editor.muestrasColor.filter((x) => x !== c))
      }}
    />
  )

  return (
    <section className={`panel-muestras${plegado ? ' plegado' : ''}`} aria-label="Muestras">
      <CabeceraPanel titulo="Muestras" plegado={plegado} alPulsar={() => setPlegado(!plegado)} />
      {!plegado && (
        <div className="cuerpo-muestras">
          <div className="rejilla-muestras">
            {BASICAS.map((c) => muestra(c, false))}
            {editor.muestrasColor.map((c) => muestra(c, true))}
          </div>
          {editor.recientes.length > 0 && (
            <div className="rejilla-muestras" role="group" aria-label="Recientes">{editor.recientes.map((c) => muestra(c, false))}</div>
          )}
          <button className="boton" onClick={() => editor.fijarMuestrasColor([...editor.muestrasColor.filter((c) => c !== editor.primario), editor.primario])}>
            Añadir color frontal
          </button>
        </div>
      )}
    </section>
  )
}

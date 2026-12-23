import { useSyncExternalStore } from 'react'
import { Grid3x3, Minus, Plus } from 'lucide-react'
import type { Editor } from '../nucleo/editor.ts'
import { conTecla } from '../comandos/configuracion.ts'
import { CampoNumero } from './CampoNumero.tsx'

function Coordenadas({ editor }: { editor: Editor }) {
  const cursor = useSyncExternalStore(editor.suscribirCursor, () => editor.cursor)
  return <span className="coordenadas">{cursor ? `x ${Math.floor(cursor.x)}, y ${Math.floor(cursor.y)}` : 'x –, y –'}</span>
}

export function BarraEstado({ editor }: { editor: Editor }) {
  const { escala } = editor.vista
  return (
    <footer className="barra-estado">
      <div className="grupo">
        <button className="boton-icono" aria-label="Alejar" title={conTecla('Alejar', 'ver.alejar')} onClick={() => editor.zoom(escala / 1.25)}><Minus size={16} /></button>
        <button className="boton-texto zoom" title={conTecla('Tamaño real', 'ver.real')} aria-label="Zoom actual, pulsa para tamaño real" onClick={() => editor.zoom(1)}>
          {Math.round(escala * 100)} %
        </button>
        <button className="boton-icono" aria-label="Acercar" title={conTecla('Acercar', 'ver.acercar')} onClick={() => editor.zoom(escala * 1.25)}><Plus size={16} /></button>
        <button className="boton-texto" title={conTecla('Ajustar a la ventana', 'ver.ajustar')} onClick={() => editor.ajustarAVentana()}>Ajustar</button>
      </div>
      <div className="grupo">
        <button className="boton-texto" aria-pressed={editor.cuadricula} title={conTecla('Cuadrícula', 'ver.cuadricula')} onClick={() => editor.alternarCuadricula()}>
          <Grid3x3 size={16} /> Cuadrícula
        </button>
        <CampoNumero valor={editor.pasoCuadricula} min={2} max={1024} etiqueta="Tamaño de la cuadrícula en píxeles" alCambiar={(n) => editor.fijarPasoCuadricula(n)} />
        <span>px</span>
      </div>
      <span>{editor.documento.ancho} × {editor.documento.alto} px</span>
      <Coordenadas editor={editor} />
      <span className="guardado">{editor.hayCambios ? 'Cambios sin guardar' : ''}</span>
    </footer>
  )
}

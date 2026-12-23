// Panel Trazados: el trazado en uso, los guardados y el de la capa activa.
import { useState } from 'react'
import { BoxSelect, Brush, Copy, Eraser, PaintBucket, Pencil, Plus, Spline, Trash2, VectorSquare } from 'lucide-react'
import { CabeceraPanel } from './CabeceraPanel.tsx'
import * as acciones from '../trazado/acciones.ts'
import { modoDeTeclas } from '../seleccion/mascara.ts'
import { conTecla } from '../comandos/configuracion.ts'
import type { Editor } from '../nucleo/editor.ts'

export function PanelTrazados({ editor }: { editor: Editor }) {
  const [plegado, setPlegado] = useState(true)
  const [renombrando, setRenombrando] = useState<{ id: string; nombre: string } | null>(null)
  const doc = editor.documento
  const capa = editor.capaActiva
  const lista = [...(doc.trazados ?? [])]
  const deCapa = [
    ...(capa.forma ? [{ id: null, nombre: `Forma de «${capa.nombre}»` }] : []),
    ...(capa.mascaraVectorial ? [{ id: `mascara:${capa.id}`, nombre: `Máscara vectorial de «${capa.nombre}»` }] : []),
  ]
  const activo = doc.trazadoActivo ?? null

  const terminar = (guardar: boolean) => {
    if (!renombrando) return
    setRenombrando(null)
    if (guardar) acciones.renombrarTrazado(editor, renombrando.id, renombrando.nombre)
  }
  const boton = (etiqueta: string, icono: React.ReactNode, alPulsar: (e: React.MouseEvent) => void, titulo = etiqueta) => (
    <button className="boton-icono" aria-label={etiqueta} title={titulo} onClick={alPulsar}>{icono}</button>
  )

  return (
    <section className={`panel-trazados${plegado ? ' plegado' : ''}`} aria-label="Trazados">
      <CabeceraPanel titulo="Trazados" plegado={plegado} alPulsar={() => setPlegado(!plegado)} />
      <div className="cuerpo-panel" hidden={plegado}>
        <ul className="lista-trazados" aria-label="Lista de trazados">
          {lista.length + deCapa.length === 0 && <li className="vacio">No hay trazados. Dibuja con la Pluma (P).</li>}
          {lista.map((t) => (
            <li key={t.id}>
              {renombrando?.id === t.id ? (
                <input
                  aria-label="Nombre del trazado" autoFocus value={renombrando.nombre}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setRenombrando({ id: t.id, nombre: e.target.value })}
                  onBlur={() => terminar(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') terminar(true)
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      terminar(false)
                    }
                  }}
                />
              ) : (
                <button
                  aria-pressed={activo === t.id} className={t.enUso ? 'en-uso' : ''}
                  title={t.enUso ? 'Temporal: doble clic o F2 para guardarlo' : 'Doble clic o F2 para cambiar el nombre'}
                  onClick={() => editor.elegirTrazado(activo === t.id ? null : t.id)}
                  onDoubleClick={() => setRenombrando({ id: t.id, nombre: t.enUso ? '' : t.nombre })}
                  onKeyDown={(e) => { if (e.key === 'F2') setRenombrando({ id: t.id, nombre: t.enUso ? '' : t.nombre }) }}
                >
                  {t.nombre}
                </button>
              )}
            </li>
          ))}
          {deCapa.map((t) => (
            <li key={t.id ?? 'forma'}>
              <button aria-pressed={activo === t.id} className="en-uso" onClick={() => editor.elegirTrazado(t.id)}>{t.nombre}</button>
            </li>
          ))}
        </ul>
        <div className="acciones-capas" role="toolbar" aria-label="Acciones de trazado">
          {boton('Rellenar trazado', <PaintBucket size={15} />, () => acciones.rellenarTrazado(editor), 'Rellenar con el color frontal')}
          {boton('Contornear con el pincel', <Brush size={15} />, () => acciones.contornearTrazado(editor, 'pincel'))}
          {boton('Contornear con el lápiz', <Pencil size={15} />, () => acciones.contornearTrazado(editor, 'lapiz'))}
          {boton('Contornear con el borrador', <Eraser size={15} />, () => acciones.contornearTrazado(editor, 'borrador'))}
          {boton('Cargar como selección', <BoxSelect size={15} />,
            (e) => acciones.trazadoASeleccion(editor, modoDeTeclas('reemplazar', e.shiftKey, e.altKey)),
            `${conTecla('Cargar como selección', 'trazado.seleccionar')}. Mayús suma, Alt resta.`)}
          {boton('Crear trazado desde la selección', <Spline size={15} />, () => editor.abrirDialogo({ tipo: 'trazadoDeSeleccion' }))}
          {boton('Máscara vectorial desde el trazado', <VectorSquare size={15} />, () => acciones.anadirMascaraVectorial(editor))}
          {boton('Nuevo trazado', <Plus size={15} />, () => acciones.nuevoTrazado(editor))}
          {boton('Duplicar trazado', <Copy size={15} />, () => acciones.duplicarTrazado(editor))}
          {boton('Eliminar trazado', <Trash2 size={15} />, () => acciones.eliminarTrazado(editor))}
        </div>
      </div>
    </section>
  )
}

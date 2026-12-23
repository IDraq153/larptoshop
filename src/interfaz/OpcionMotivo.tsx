import { useEffect, useRef } from 'react'
import { extender } from '../nucleo/motivos.ts'
import type { Editor } from '../nucleo/editor.ts'

/** Lista de motivos con una vista del elegido. */
export function OpcionMotivo({ editor, etiqueta, valor, alCambiar }: { editor: Editor; etiqueta: string; valor: string; alCambiar: (id: string) => void }) {
  const vista = useRef<HTMLCanvasElement>(null)
  const motivo = editor.motivo(valor)
  useEffect(() => {
    const g = vista.current!.getContext('2d')!
    g.clearRect(0, 0, 24, 24)
    g.drawImage(extender(motivo.lienzo, 24, 24), 0, 0)
  }, [motivo])
  return (
    <label className="opcion">
      {etiqueta}
      <canvas ref={vista} className="vista-motivo" width={24} height={24} aria-hidden="true" />
      <select value={motivo.id} onChange={(e) => alCambiar(e.target.value)}>
        {editor.motivos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </select>
    </label>
  )
}

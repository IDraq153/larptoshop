import { useEffect } from 'react'
import { X } from 'lucide-react'
import type { Editor } from '../nucleo/editor.ts'

export function Avisos({ editor }: { editor: Editor }) {
  const aviso = editor.aviso

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => editor.cerrarAviso(), 7000)
    return () => clearTimeout(t)
  }, [aviso, editor])

  return (
    <div className="avisos" role="status" aria-live="polite">
      {editor.progreso && <div className="aviso progreso"><span>{editor.progreso}</span></div>}
      {aviso && (
        <div className="aviso" key={aviso.id}>
          <span>{aviso.texto}</span>
          <button className="boton-icono" aria-label="Cerrar aviso" onClick={() => editor.cerrarAviso()}><X size={16} /></button>
        </div>
      )}
    </div>
  )
}

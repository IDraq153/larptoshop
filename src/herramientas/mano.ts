import { Hand } from 'lucide-react'
import type { Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

let ultimo: Punto | null = null

export const mano: Herramienta = {
  id: 'mano',
  nombre: 'Mano',
  tecla: 'H',
  icono: Hand,
  cursor: 'grab',
  ayuda: 'Arrastra para desplazar la vista. También con Espacio o el botón central.',
  opciones: [],
  alBajar(_, e) { ultimo = { x: e.sx, y: e.sy } },
  alMover(editor, e) {
    if (!ultimo) return
    editor.desplazar(e.sx - ultimo.x, e.sy - ultimo.y)
    ultimo = { x: e.sx, y: e.sy }
  },
  alSubir() { ultimo = null },
  alCancelar() { ultimo = null },
}

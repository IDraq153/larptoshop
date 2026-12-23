// Dedo: arrastra la pintura en la dirección del trazo.
import { dureza, opcionesPresion, opcionesPunta, porcentaje, casilla, suavizado, tamano } from '../pincel/opciones.ts'
import { grisDeColor } from '../capas/mascara.ts'
import { hexARgb } from '../nucleo/color.ts'
import { arrastrarDedo, cargarDedo, type Pre } from '../retoque/arrastre.ts'
import { IconoDedo } from './iconos.ts'
import { memoriaDe } from './pixeles.ts'
import { herramientaDePincel } from './trazo.ts'

export const dedo = herramientaDePincel(
  { id: 'dedo', nombre: 'Dedo', tecla: '', icono: IconoDedo, ayuda: 'Arrastra para emborronar en la dirección del trazo.' },
  {
    opciones: [
      tamano(30), dureza(0), ...opcionesPunta, porcentaje('intensidad', 'Intensidad', 50),
      casilla('pintar', 'Pintar con los dedos'), suavizado, ...opcionesPresion.slice(0, 1),
    ],
    lectura: true,
    preparar(editor, t) {
      const m = memoriaDe(t)
      const intensidad = editor.opcion<number>('intensidad', 'dedo') / 100
      const gris = grisDeColor(editor.primario)
      const inicio: Pre | null = !editor.opcion<boolean>('pintar', 'dedo') ? null
        : t.enMascara ? [gris, gris, gris, 1] : [...hexARgb(editor.primario), 1]
      let carga: Float32Array | null = null
      return {
        estampa(s) {
          // La presión puede cambiar el tamaño: entonces se vuelve a cargar.
          if (!carga || carga.length !== s.punta.ancho * s.punta.alto * 4) {
            carga = cargarDedo(m.lamina, s.punta, s.x0, s.y0, s.primero ? inicio : null)
            if (!(s.primero && inicio)) return
          }
          arrastrarDedo(m.lamina, s.punta, s.x0, s.y0, carga, intensidad)
        },
        mezclar: (g, _, r) => m.volcar(g, r),
      }
    },
  },
)

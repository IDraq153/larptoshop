import { Brush, Pencil } from 'lucide-react'
import {
  casilla, dureza, flujo, lista, opacidad, opcionModoPincel, opcionesPresion, opcionesPunta, porcentaje, suavizado, tamano,
} from '../pincel/opciones.ts'
import { hexARgb, rgbAHex } from '../nucleo/color.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { sellarMezcla } from '../retoque/arrastre.ts'
import { marcarZona, sustituir, type Limites, type ModoColor, type Rgb } from '../retoque/sustitucion.ts'
import { IconoMezclador, IconoSustitucion } from './iconos.ts'
import { memoriaDe } from './pixeles.ts'
import { herramientaDePincel, pintura } from './trazo.ts'

const EXTRA: [string, string][] = [['destination-over', 'Detrás'], ['destination-out', 'Borrar']]

export const pincel = herramientaDePincel(
  { id: 'pincel', nombre: 'Pincel', tecla: 'B', icono: Brush, altToma: true, ayuda: 'Arrastra para pintar. Alt toma un color; Mayús+clic traza una recta. Clic derecho: puntas.' },
  {
    opciones: [tamano(), dureza(), ...opcionesPunta, opcionModoPincel(EXTRA), opacidad, flujo, suavizado, ...opcionesPresion],
    preparar: (editor, t) => pintura(t, 'pintar', editor.primario, editor.opcion<string>('modo', 'pincel') as GlobalCompositeOperation),
  },
)

export const lapiz = herramientaDePincel(
  { id: 'lapiz', nombre: 'Lápiz', tecla: 'B', icono: Pencil, altToma: true, ayuda: 'Trazo de borde duro, sin suavizado. «Borrado automático» pinta con el secundario si empiezas sobre el primario.' },
  {
    opciones: [tamano(1), ...opcionesPunta, opcionModoPincel(EXTRA), opacidad, suavizado, ...opcionesPresion, casilla('borradoAuto', 'Borrado automático')],
    binaria: () => true,
    lectura: true,
    preparar(editor, t, e) {
      let color = editor.primario
      if (editor.opcion<boolean>('borradoAuto', 'lapiz') && !t.enMascara) {
        const x = Math.floor(e.x - t.destino.x), y = Math.floor(e.y - t.destino.y)
        if (x >= 0 && y >= 0 && x < t.original.width && y < t.original.height) {
          const [r, g, b, a] = contexto(t.original, true).getImageData(x, y, 1, 1).data
          if (a === 255 && rgbAHex(r, g, b) === color.toLowerCase()) color = editor.secundario
        }
      }
      return pintura(t, 'pintar', color, editor.opcion<string>('modo', 'lapiz') as GlobalCompositeOperation)
    },
  },
)

export const sustitucionColor = herramientaDePincel(
  { id: 'sustitucion-color', nombre: 'Sustitución de color', tecla: 'B', icono: IconoSustitucion, altToma: true, ayuda: 'Pinta para cambiar el color de lo parecido a la muestra, conservando la textura.' },
  {
    opciones: [
      tamano(40), dureza(100), ...opcionesPunta,
      lista('cambia', 'Modo', 'color', [['tono', 'Tono'], ['saturacion', 'Saturación'], ['color', 'Color'], ['luminosidad', 'Luminosidad']]),
      lista('muestreo', 'Muestreo', 'continuo', [['continuo', 'Continuo'], ['una', 'Una vez'], ['fondo', 'Muestra de fondo']]),
      lista('limites', 'Límites', 'contiguo', [['contiguo', 'Contiguo'], ['no-contiguo', 'No contiguo'], ['bordes', 'Hallar bordes']]),
      porcentaje('tolerancia', 'Tolerancia', 30),
      opacidad, suavizado, ...opcionesPresion.slice(0, 1),
    ],
    lectura: true,
    preparar(editor, t) {
      if (t.enMascara) {
        editor.avisar('Sustitución de color trabaja sobre la imagen. Elige la miniatura de la capa.')
        return null
      }
      const o = <T extends string | number>(clave: string) => editor.opcion<T>(clave, 'sustitucion-color')
      const muestreo = o<string>('muestreo')
      const m = memoriaDe(t)
      const { ancho, alto, datos, seleccion } = m.lamina
      const fuerza = new Uint8Array(ancho * alto)
      const color = hexARgb(editor.primario)
      let muestra: Rgb | null = muestreo === 'fondo' ? hexARgb(editor.secundario) : null
      return {
        estampa(s) {
          const x = Math.floor(s.cx), y = Math.floor(s.cy)
          let actual = muestra
          if (!actual || muestreo === 'continuo') {
            if (x < 0 || y < 0 || x >= ancho || y >= alto) return
            const i = (y * ancho + x) * 4
            if (!m.original[i + 3]) return
            actual = [m.original[i], m.original[i + 1], m.original[i + 2]]
            muestra = actual
          }
          marcarZona(m.original, ancho, alto, fuerza, s.punta, s.x0, s.y0, { muestra: actual, tolerancia: o<number>('tolerancia'), limites: o<Limites>('limites') })
          sustituir(
            m.original, datos, ancho, fuerza, color, o<ModoColor>('cambia'), t.opacidad, seleccion,
            Math.max(0, s.x0), Math.max(0, s.y0), Math.min(ancho, s.x0 + s.punta.ancho), Math.min(alto, s.y0 + s.punta.alto),
          )
        },
        mezclar: (g, _, r) => m.volcar(g, r),
      }
    },
  },
)

/** El depósito del pincel mezclador; sin «Limpiar» pasa de un trazo al siguiente. */
let sucio: [number, number, number] | null = null

export const mezclador = herramientaDePincel(
  { id: 'mezclador', nombre: 'Pincel mezclador', tecla: 'B', icono: IconoMezclador, altToma: true, ayuda: 'Mezcla el color frontal con el del lienzo, como pintura húmeda.' },
  {
    opciones: [
      tamano(40), dureza(0), ...opcionesPunta,
      porcentaje('humedad', 'Humedad', 50, 0), porcentaje('carga', 'Carga', 50), porcentaje('mezcla', 'Mezcla', 50, 0), flujo,
      casilla('limpiar', 'Limpiar tras cada trazo', true), suavizado, ...opcionesPresion.slice(0, 1),
    ],
    lectura: true,
    preparar(editor, t) {
      if (t.enMascara) {
        editor.avisar('El pincel mezclador trabaja sobre la imagen. Elige la miniatura de la capa.')
        return null
      }
      const o = (clave: string) => editor.opcion<number>(clave, 'mezclador') / 100
      const ajustes = { humedad: o('humedad'), carga: o('carga'), mezcla: o('mezcla'), flujo: o('flujo') }
      const limpiar = editor.opcion<boolean>('limpiar', 'mezclador')
      const m = memoriaDe(t)
      const pintura = { deposito: limpiar || !sucio ? hexARgb(editor.primario) : sucio, restante: 1 }
      return {
        estampa(s) {
          sellarMezcla(m.lamina, s.punta, s.x0, s.y0, pintura, ajustes, s.avance / s.punta.ancho)
          sucio = limpiar ? null : pintura.deposito
        },
        mezclar: (g, _, r) => m.volcar(g, r),
      }
    },
  },
)

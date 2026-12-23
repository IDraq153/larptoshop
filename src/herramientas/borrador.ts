// Borrador, borrador de fondos y borrador mágico.
import { Eraser } from 'lucide-react'
import { aplanar, aplanarCapa, copiaEditable } from '../capas/composicion.ts'
import { conDestino } from '../capas/operaciones.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { hexARgb } from '../nucleo/color.ts'
import { coberturaSuave, regionSimilar } from '../nucleo/relleno.ts'
import {
  casilla, dureza, flujo, lista, opacidad, opcionesPresion, opcionesPunta, porcentaje, suavizado, tamano,
} from '../pincel/opciones.ts'
import { borrarCobertura } from '../retoque/borradorMagico.ts'
import { borrarFondo, marcarZona, type Limites, type Rgb } from '../retoque/sustitucion.ts'
import type { Editor } from '../nucleo/editor.ts'
import { IconoBorradorFondos, IconoBorradorMagico } from './iconos.ts'
import { memoriaDe } from './pixeles.ts'
import { herramientaDePincel, pintura } from './trazo.ts'
import type { DefOpcion, Herramienta } from './tipos.ts'

/** Lado del bloque en píxeles de pantalla, como en Photoshop. */
const BLOQUE = 16

const esBloque = (editor: Editor) => editor.opcion<string>('como', 'borrador') === 'bloque'
const conPincel = (d: DefOpcion): DefOpcion => ({ ...d, visible: (o) => o.como !== 'bloque' })

export const borrador = herramientaDePincel(
  { id: 'borrador', nombre: 'Borrador', tecla: 'E', icono: Eraser, ayuda: 'Arrastra para borrar píxeles de la capa activa. En una máscara pinta negro.' },
  {
    opciones: [
      lista('como', 'Modo', 'pincel', [['pincel', 'Pincel'], ['lapiz', 'Lápiz'], ['bloque', 'Bloque']]),
      conPincel(tamano()), conPincel(dureza()), ...opcionesPunta, conPincel(opacidad),
      { ...flujo, visible: (o) => o.como === 'pincel' },
      suavizado, ...opcionesPresion.map(conPincel),
    ],
    binaria: (editor) => editor.opcion<string>('como', 'borrador') === 'lapiz',
    puntaFija: (editor) => (esBloque(editor) ? { tamano: Math.max(1, Math.round(BLOQUE / editor.vista.escala)), forma: 'cuadrada' } : null),
    preparar(editor, t) {
      if (esBloque(editor)) t.opacidad = 1
      return pintura(t, 'borrar', editor.primario)
    },
  },
)

export const borradorFondos = herramientaDePincel(
  { id: 'borrador-fondos', nombre: 'Borrador de fondos', tecla: 'E', icono: IconoBorradorFondos, ayuda: 'Borra lo parecido al color que hay bajo el centro del pincel.' },
  {
    opciones: [
      tamano(60), dureza(100), ...opcionesPunta,
      lista('muestreo', 'Muestreo', 'continuo', [['continuo', 'Continuo'], ['una', 'Una vez'], ['fondo', 'Muestra de fondo']]),
      lista('limites', 'Límites', 'contiguo', [['contiguo', 'Contiguo'], ['no-contiguo', 'No contiguo'], ['bordes', 'Hallar bordes']]),
      porcentaje('tolerancia', 'Tolerancia', 30),
      casilla('proteger', 'Proteger color frontal'), suavizado, ...opcionesPresion.slice(0, 1),
    ],
    lectura: true,
    preparar(editor, t) {
      if (t.enMascara) {
        editor.avisar('El borrador de fondos trabaja sobre la imagen. Elige la miniatura de la capa.')
        return null
      }
      const o = <T extends string | number | boolean>(clave: string) => editor.opcion<T>(clave, 'borrador-fondos')
      const muestreo = o<string>('muestreo')
      const protegido = o<boolean>('proteger') ? hexARgb(editor.primario) : null
      const m = memoriaDe(t)
      const { ancho, alto, datos, seleccion } = m.lamina
      const fuerza = new Uint8Array(ancho * alto)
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
          marcarZona(m.original, ancho, alto, fuerza, s.punta, s.x0, s.y0, { muestra: actual, tolerancia: o<number>('tolerancia'), limites: o<Limites>('limites'), protegido })
          borrarFondo(
            m.original, datos, ancho, fuerza, seleccion,
            Math.max(0, s.x0), Math.max(0, s.y0), Math.min(ancho, s.x0 + s.punta.ancho), Math.min(alto, s.y0 + s.punta.alto),
          )
        },
        mezclar: (g, _, r) => m.volcar(g, r),
      }
    },
  },
)

export const borradorMagico: Herramienta = {
  id: 'borrador-magico',
  nombre: 'Borrador mágico',
  tecla: 'E',
  icono: IconoBorradorMagico,
  cursor: 'crosshair',
  ayuda: 'Haz clic para borrar la zona de color parecido.',
  opciones: [
    { tipo: 'numero', clave: 'tolerancia', etiqueta: 'Tolerancia', min: 0, max: 255, porDefecto: 32 },
    casilla('suavizar', 'Suavizar', true), casilla('contiguo', 'Contiguo', true), casilla('todas', 'Muestrear todas las capas'),
    opacidad,
  ],
  alBajar(editor, e) {
    if (e.boton !== 0 || !editor.puedeEditarActiva()) return
    if (editor.mascaraObjetivo) return editor.avisar('El borrador mágico trabaja sobre la imagen. Elige la miniatura de la capa.')
    const doc = editor.documento
    const x = Math.floor(e.x), y = Math.floor(e.y)
    if (x < 0 || y < 0 || x >= doc.ancho || y >= doc.alto) return
    if (doc.seleccion && !doc.seleccion.datos[y * doc.ancho + x]) return
    const capa = editor.capaActiva
    const destino = copiaEditable(capa, doc)
    if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo. Acércala con la herramienta Mover.')
    const o = <T extends number | boolean>(clave: string) => editor.opcion<T>(clave, 'borrador-magico')
    const imagen = contexto(o<boolean>('todas') ? aplanar(doc) : aplanarCapa(doc, capa), true).getImageData(0, 0, doc.ancho, doc.alto)
    const region = regionSimilar(imagen, x, y, o<number>('tolerancia'), o<boolean>('contiguo'))
    const cobertura = o<boolean>('suavizar') ? coberturaSuave(imagen, region, x, y) : region.map((v) => v * 255)
    const g = contexto(destino.lienzo, true)
    const pixeles = g.getImageData(-destino.x, -destino.y, doc.ancho, doc.alto)
    if (!borrarCobertura(pixeles.data, cobertura, o<number>('opacidad') / 100, doc.seleccion?.datos)) return
    g.putImageData(pixeles, -destino.x, -destino.y)
    editor.confirmar('Borrador mágico', conDestino(doc, capa, destino, false))
    if (capa.texto) editor.avisar(avisoTextoPixeles())
  },
  alMover() {},
  alSubir() {},
  alCancelar() {},
}

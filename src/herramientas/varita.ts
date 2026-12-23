import { Wand } from 'lucide-react'
import { regionSimilar } from '../nucleo/relleno.ts'
import { crearSeleccion, modoDeTeclas, type ModoSeleccion } from '../seleccion/mascara.ts'
import { aplicarSeleccion, arrastreDeContorno, dentroDeSeleccion, muestraDeImagen, opcionCalado, opcionModo, opcionSuavizado } from './comunSeleccion.ts'
import type { Herramienta } from './tipos.ts'

let contorno: ReturnType<typeof arrastreDeContorno> | null = null

export const varita: Herramienta = {
  id: 'varita',
  nombre: 'Varita mágica',
  tecla: 'W',
  icono: Wand,
  cursor: 'crosshair',
  ayuda: 'Clic selecciona colores parecidos. Mayús suma, Alt resta, ambas intersecan.',
  opciones: [
    opcionModo,
    { tipo: 'numero', clave: 'tolerancia', etiqueta: 'Tolerancia', min: 0, max: 255, porDefecto: 32 },
    opcionSuavizado, opcionCalado,
    { tipo: 'casilla', clave: 'contiguo', etiqueta: 'Solo píxeles contiguos', porDefecto: true },
    { tipo: 'casilla', clave: 'todas', etiqueta: 'Muestrear todas las capas', porDefecto: false },
  ],
  alBajar(editor, e) {
    contorno = null
    if (e.boton !== 0) return
    const doc = editor.documento
    const modo = modoDeTeclas(editor.opcion<string>('modo', 'varita') as ModoSeleccion, e.mayus, e.alt)
    // Dentro de la selección, en modo nueva, se puede arrastrar el contorno.
    if (modo === 'reemplazar' && dentroDeSeleccion(doc, e)) {
      contorno = arrastreDeContorno(editor, e)
      return
    }
    elegir(editor, e, modo)
  },
  alMover(_, e) { contorno?.mover(e) },
  alSubir(editor) {
    const c = contorno
    contorno = null
    if (!c) return
    if (c.movido) c.soltar()
    else {
      c.cancelar()
      editor.deseleccionar()
    }
  },
  alCancelar() {
    contorno?.cancelar()
    contorno = null
  },
}

function elegir(editor: Parameters<Herramienta['alBajar']>[0], e: { x: number; y: number }, modo: ModoSeleccion): void {
  const doc = editor.documento
  if (e.x < 0 || e.y < 0 || e.x >= doc.ancho || e.y >= doc.alto) {
    if (modo === 'reemplazar') editor.deseleccionar()
    return
  }
  const todas = editor.opcion<boolean>('todas', 'varita')
  if (!todas && editor.capaActiva.tipo === 'ajuste') {
    return editor.avisar('Una capa de ajuste no tiene píxeles. Activa «Muestrear todas las capas» o elige otra capa.')
  }
  const imagen = muestraDeImagen(doc, todas).completa()
  const datos = regionSimilar(imagen, e.x, e.y, editor.opcion<number>('tolerancia', 'varita'), editor.opcion<boolean>('contiguo', 'varita'))
  for (let i = 0; i < datos.length; i++) if (datos[i]) datos[i] = 255
  aplicarSeleccion(editor, 'varita', crearSeleccion(doc.ancho, doc.alto, datos), modo, 'Varita mágica')
}

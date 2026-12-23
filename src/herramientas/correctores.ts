// Corrector puntual, parche y ojos rojos. El corrector con origen está en clonar.ts.
import { conDestino } from '../capas/operaciones.ts'
import { copiaEditable, type LienzoEditable } from '../capas/composicion.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { dureza, lista, opcionesPresion, opcionesPunta, suavizado, tamano } from '../pincel/opciones.ts'
import { buscarZona, desplazarDatos } from '../retoque/puntual.ts'
import { corregir } from '../retoque/corregir.ts'
import { corregirOjo, radioDeOjo } from '../retoque/ojosRojos.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { seleccionPoligono } from '../seleccion/formas.ts'
import { desplazar, limites, type Seleccion } from '../seleccion/mascara.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Capa, Documento, Punto, Rect } from '../nucleo/tipos.ts'
import { IconoOjosRojos, IconoParche, IconoPuntual } from './iconos.ts'
import { herramientaDePincel } from './trazo.ts'
import type { Herramienta } from './tipos.ts'

const datosImagen = (d: Uint8ClampedArray, ancho: number, alto: number) => new ImageData(d as Uint8ClampedArray<ArrayBuffer>, ancho, alto)

export const correctorPuntual = herramientaDePincel(
  { id: 'corrector-puntual', nombre: 'Corrector puntual', tecla: 'J', icono: IconoPuntual, ayuda: 'Pinta sobre la mancha: al soltar se rellena con una zona vecina parecida.' },
  {
    opciones: [tamano(30), dureza(100), ...opcionesPunta, suavizado, ...opcionesPresion.slice(0, 1)],
    lectura: true,
    preparar(editor, t) {
      if (t.enMascara) {
        editor.avisar('El corrector trabaja sobre la imagen. Elige la miniatura de la capa.')
        return null
      }
      return {
        color: '#000000',
        // Mientras se arrastra, un velo oscuro marca lo que se va a corregir.
        mezclar(g, cobertura) {
          g.globalAlpha = 0.45
          g.drawImage(cobertura, 0, 0)
        },
        alSoltar(cobertura) {
          const z = t.zona!
          const { width, height } = t.original
          const margen = Math.ceil(Math.max(z.ancho, z.alto) * 4) + 8
          const x = Math.max(0, z.x - margen), y = Math.max(0, z.y - margen)
          const ancho = Math.min(width, z.x + z.ancho + margen) - x, alto = Math.min(height, z.y + z.alto + margen) - y
          if (ancho <= 0 || alto <= 0) return null
          const copia = crearLienzo(ancho, alto)
          const gc = contexto(copia, true)
          gc.drawImage(cobertura, -x, -y)
          const alfa = gc.getImageData(0, 0, ancho, alto).data
          const forma = new Uint8Array(ancho * alto)
          for (let i = 0; i < forma.length; i++) forma[i] = alfa[i * 4 + 3]
          const antes = contexto(t.original, true).getImageData(x, y, ancho, alto).data
          const desfase = buscarZona(antes, ancho, alto, forma)
          const salida = desfase ? corregir(antes, desplazarDatos(antes, ancho, alto, desfase), forma, ancho, alto) : antes
          if (!desfase) editor.avisar('No hay una zona vecina de la que copiar. Prueba con un pincel más pequeño.')
          contexto(t.destino.lienzo).putImageData(datosImagen(salida, ancho, alto), x, y)
          return { x, y, ancho, alto }
        },
      }
    },
  },
)

// ---- Parche ----

interface Arrastre {
  doc: Documento
  capa: Capa
  destino: LienzoEditable
  original: HTMLCanvasElement
  seleccion: Seleccion
  inicio: Punto
  d: Punto
}

let contorno: Punto[] | null = null
let arrastre: Arrastre | null = null

/** La selección como forma en el rectángulo `r` del documento, desplazada `d`. */
function formaEn(s: Seleccion, r: Rect, d: Punto): Uint8Array {
  const forma = new Uint8Array(r.ancho * r.alto)
  for (let y = 0; y < r.alto; y++) {
    const sy = y + r.y - d.y
    if (sy < 0 || sy >= s.alto) continue
    for (let x = 0; x < r.ancho; x++) {
      const sx = x + r.x - d.x
      if (sx >= 0 && sx < s.ancho) forma[y * r.ancho + x] = s.datos[sy * s.ancho + sx]
    }
  }
  return forma
}

function previaParche(editor: Editor, a: Arrastre): void {
  const origen = editor.opcion<string>('parche', 'parche') === 'origen'
  const { destino, original, doc } = a
  const g = contexto(destino.lienzo)
  g.clearRect(0, 0, destino.lienzo.width, destino.lienzo.height)
  g.drawImage(original, 0, 0)
  // Origen: la selección muestra lo que hay bajo el cursor. Destino: su contenido viaja.
  const pieza = crearLienzo(destino.lienzo.width, destino.lienzo.height)
  const p = contexto(pieza)
  p.drawImage(lienzoDeSeleccion(a.seleccion), (origen ? 0 : a.d.x) - destino.x, (origen ? 0 : a.d.y) - destino.y)
  p.globalCompositeOperation = 'source-in'
  p.drawImage(original, origen ? -a.d.x : a.d.x, origen ? -a.d.y : a.d.y)
  g.drawImage(pieza, 0, 0)
  marcarCambio(destino.lienzo)
  editor.desfaseSeleccion = { x: a.d.x, y: a.d.y }
  editor.previsualizar(conDestino(doc, a.capa, destino, false))
}

function aplicarParche(editor: Editor, a: Arrastre): void {
  const origen = editor.opcion<string>('parche', 'parche') === 'origen'
  const { doc, destino, original, seleccion, d } = a
  const nada = () => { editor.descartarPrevia() }
  const caja = limites(seleccion)
  const cero = { x: 0, y: 0 }
  const donde = origen ? cero : d
  const r: Rect = { x: caja.x + donde.x - 2, y: caja.y + donde.y - 2, ancho: caja.ancho + 4, alto: caja.alto + 4 }
  const x0 = Math.max(r.x, destino.x, 0), y0 = Math.max(r.y, destino.y, 0)
  r.ancho = Math.min(r.x + r.ancho, destino.x + original.width, doc.ancho) - x0
  r.alto = Math.min(r.y + r.alto, destino.y + original.height, doc.alto) - y0
  r.x = x0
  r.y = y0
  if (r.ancho <= 0 || r.alto <= 0) return nada()
  const go = contexto(original, true)
  const antes = go.getImageData(r.x - destino.x, r.y - destino.y, r.ancho, r.alto).data
  const salto = origen ? d : { x: -d.x, y: -d.y }
  const fuente = go.getImageData(r.x - destino.x + salto.x, r.y - destino.y + salto.y, r.ancho, r.alto).data
  const salida = corregir(antes, fuente, formaEn(seleccion, r, donde), r.ancho, r.alto)
  const g = contexto(destino.lienzo)
  g.clearRect(0, 0, destino.lienzo.width, destino.lienzo.height)
  g.drawImage(original, 0, 0)
  g.putImageData(datosImagen(salida, r.ancho, r.alto), r.x - destino.x, r.y - destino.y)
  marcarCambio(destino.lienzo)
  const nuevo = conDestino(doc, a.capa, destino, false)
  editor.confirmar('Parche', origen ? nuevo : { ...nuevo, seleccion: desplazar(seleccion, d.x, d.y) })
  if (a.capa.texto) editor.avisar(avisoTextoPixeles())
}

export const parche: Herramienta = {
  id: 'parche',
  nombre: 'Parche',
  tecla: 'J',
  icono: IconoParche,
  cursor: 'crosshair',
  ayuda: 'Rodea una zona y arrástrala: en «Origen» se corrige con lo de destino; en «Destino» se copia donde la sueltes.',
  opciones: [lista('parche', 'Parche', 'origen', [['origen', 'Origen'], ['destino', 'Destino']])],
  alBajar(editor, e) {
    contorno = null
    arrastre = null
    if (e.boton !== 0) return
    const doc = editor.documento
    const s = doc.seleccion
    const x = Math.floor(e.x), y = Math.floor(e.y)
    if (!s || x < 0 || y < 0 || x >= doc.ancho || y >= doc.alto || !s.datos[y * doc.ancho + x]) {
      contorno = [{ x: e.x, y: e.y }]
      return
    }
    if (editor.mascaraObjetivo) return editor.avisar('El parche trabaja sobre la imagen. Elige la miniatura de la capa.')
    if (!editor.puedeEditarActiva()) return
    const destino = copiaEditable(editor.capaActiva, doc)
    if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo.')
    const original = crearLienzo(destino.lienzo.width, destino.lienzo.height)
    contexto(original, true).drawImage(destino.lienzo, 0, 0)
    arrastre = { doc, capa: editor.capaActiva, destino, original, seleccion: s, inicio: { x: e.x, y: e.y }, d: { x: 0, y: 0 } }
  },
  alMover(editor, e) {
    if (contorno) {
      contorno.push({ x: e.x, y: e.y })
      return editor.repintarVista()
    }
    const a = arrastre
    if (!a) return
    const d = { x: Math.round(e.x - a.inicio.x), y: Math.round(e.y - a.inicio.y) }
    if (d.x === a.d.x && d.y === a.d.y) return
    a.d = d
    previaParche(editor, a)
  },
  alSubir(editor) {
    if (contorno) {
      const { ancho, alto } = editor.documento
      const nueva = contorno.length > 2 ? seleccionPoligono(ancho, alto, contorno) : null
      contorno = null
      editor.fijarSeleccion(nueva, nueva ? 'Selección de parche' : 'Deseleccionar')
      return editor.repintarVista()
    }
    const a = arrastre
    arrastre = null
    if (!a) return
    editor.desfaseSeleccion = null
    if (a.d.x || a.d.y) aplicarParche(editor, a)
  },
  alCancelar(editor) {
    contorno = arrastre = null
    editor.desfaseSeleccion = null
  },
  dibujarGuia(g, _, v) {
    if (!contorno) return
    g.save()
    g.beginPath()
    for (const p of contorno) g.lineTo(p.x * v.escala + v.x, p.y * v.escala + v.y)
    g.lineWidth = 3
    g.strokeStyle = '#000000'
    g.stroke()
    g.lineWidth = 1
    g.strokeStyle = '#ffffff'
    g.stroke()
    g.restore()
  },
}

// ---- Ojos rojos ----

export const ojosRojos: Herramienta = {
  id: 'ojos-rojos',
  nombre: 'Ojos rojos',
  tecla: 'J',
  icono: IconoOjosRojos,
  cursor: 'crosshair',
  ayuda: 'Haz clic sobre una pupila roja.',
  opciones: [
    { tipo: 'numero', clave: 'pupila', etiqueta: 'Tamaño de pupila', min: 1, max: 100, sufijo: '%', porDefecto: 50 },
    { tipo: 'numero', clave: 'oscurecer', etiqueta: 'Oscurecimiento', min: 1, max: 100, sufijo: '%', porDefecto: 50 },
  ],
  alBajar(editor, e) {
    if (e.boton !== 0 || !editor.puedeEditarActiva()) return
    if (editor.mascaraObjetivo) return editor.avisar('Ojos rojos trabaja sobre la imagen. Elige la miniatura de la capa.')
    const doc = editor.documento
    const capa = editor.capaActiva
    const destino = copiaEditable(capa, doc)
    if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo.')
    const pupila = editor.opcion<number>('pupila'), oscurecer = editor.opcion<number>('oscurecer')
    const radio = radioDeOjo(pupila)
    const x = Math.floor(e.x) - radio, y = Math.floor(e.y) - radio, lado = radio * 2 + 1
    const g = contexto(destino.lienzo, true)
    const pixeles = g.getImageData(x - destino.x, y - destino.y, lado, lado)
    let seleccion: Uint8Array | null = null
    if (doc.seleccion) seleccion = formaEn(doc.seleccion, { x, y, ancho: lado, alto: lado }, { x: 0, y: 0 })
    const zona = corregirOjo(pixeles.data, lado, lado, e.x - x, e.y - y, { pupila, oscurecer }, seleccion)
    if (!zona) return editor.avisar('No se ha encontrado rojo en ese punto.')
    g.putImageData(pixeles, x - destino.x, y - destino.y, zona.x, zona.y, zona.ancho, zona.alto)
    editor.confirmar('Ojos rojos', conDestino(doc, capa, destino, false))
    if (capa.texto) editor.avisar(avisoTextoPixeles())
  },
  alMover() {},
  alSubir() {},
  alCancelar() {},
}

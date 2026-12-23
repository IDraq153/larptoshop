// Herramientas de forma: rectángulo, elipse, triángulo, polígono, línea y forma
// personalizada, en los modos Forma, Trazado y Píxeles.
import { Circle, Heart, Hexagon, Slash, Square, Triangle } from 'lucide-react'
import { trazadoDeFigura, FORMAS_PERSONALIZADAS, type Figura } from '../../trazado/figuras.ts'
import { dibujarForma } from '../../trazado/rasterizar.ts'
import { conDestino } from '../../capas/operaciones.ts'
import { marcarCambio } from '../../capas/cambios.ts'
import { grisDeColor, mascaraEditable } from '../../capas/mascara.ts'
import { copiaEditable, type LienzoEditable } from '../../capas/composicion.ts'
import { contexto, crearLienzo } from '../../nucleo/lienzo.ts'
import { lienzoDeSeleccion } from '../../seleccion/lienzo.ts'
import { limitarAngulo } from '../../seleccion/poligono.ts'
import { avisoTextoPixeles } from '../../comandos/configuracion.ts'
import { ajustarPunto } from '../imanes.ts'
import { rectDeArrastre } from '../arrastre.ts'
import { opcionModoPincel, opacidad } from '../../pincel/opciones.ts'
import { colocarTrazado, previsualizarVector, tolerancia } from './comun.ts'
import { arrastrarRadio, radioEn } from './radios.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Documento, Punto, Rect } from '../../nucleo/tipos.ts'
import type { DefOpcion, Herramienta } from '../tipos.ts'

export type TipoForma = Figura['tipo']

interface Definicion { id: string; nombre: string; icono: Herramienta['icono']; tipo: TipoForma; opciones: DefOpcion[] }

/** La figura con las opciones de la herramienta para esa caja (o esa línea). */
export function figuraDe(editor: Editor, id: string, tipo: TipoForma, caja: Rect, a?: Punto, b?: Punto): Figura {
  const o = <T extends string | number | boolean>(c: string) => editor.opcion<T>(c, id)
  switch (tipo) {
    case 'rectangulo': {
      const r = o<number>('radio')
      return { tipo, caja, radios: [r, r, r, r] }
    }
    case 'poligono': return { tipo, caja, lados: o<number>('lados'), estrella: o<boolean>('estrella'), interior: o<number>('interior') }
    case 'linea': return { tipo, a: a!, b: b!, grosor: o<number>('grosor'), inicio: o<boolean>('flechaInicio'), fin: o<boolean>('flechaFin') }
    case 'personalizada': return { tipo, caja, forma: o<string>('forma') }
    default: return { tipo, caja }
  }
}

interface Pixeles { destino: LienzoEditable; original: HTMLCanvasElement; enMascara: boolean }

/** Modo Píxeles: la forma se pinta con el color frontal en la capa activa. */
function prepararPixeles(editor: Editor): Pixeles | null {
  if (!editor.puedeEditarActiva()) return null
  const doc = editor.documento
  const mascara = editor.mascaraObjetivo
  const destino = mascara ? mascaraEditable(mascara, doc) : copiaEditable(editor.capaActiva, doc)
  if (!destino) {
    editor.avisar('La capa está demasiado lejos del lienzo.')
    return null
  }
  const original = crearLienzo(destino.lienzo.width, destino.lienzo.height)
  contexto(original).drawImage(destino.lienzo, 0, 0)
  return { destino, original, enMascara: !!mascara }
}

function pintarPixeles(editor: Editor, id: string, doc: Documento, p: Pixeles, figura: Figura | null): void {
  const { destino, original, enMascara } = p
  const g = contexto(destino.lienzo)
  g.save()
  g.globalCompositeOperation = 'copy'
  g.drawImage(original, 0, 0)
  g.restore()
  if (figura) {
    const color = enMascara ? '#ffffff' : editor.primario
    const f = dibujarForma({ trazado: trazadoDeFigura(figura), relleno: { tipo: 'color', color }, contorno: null })
    if (doc.seleccion) {
      const c = contexto(f.lienzo)
      c.globalCompositeOperation = 'destination-in'
      c.drawImage(lienzoDeSeleccion(doc.seleccion), -f.x, -f.y)
    }
    const alfa = editor.opcion<number>('opacidad', id) / 100
    g.save()
    g.globalAlpha = alfa
    if (enMascara) {
      g.globalCompositeOperation = 'destination-out'
      g.drawImage(f.lienzo, f.x - destino.x, f.y - destino.y)
      g.globalAlpha = (alfa * grisDeColor(editor.primario)) / 255
      g.globalCompositeOperation = 'lighter'
    } else g.globalCompositeOperation = editor.opcion<string>('modo', id) as GlobalCompositeOperation
    g.drawImage(f.lienzo, f.x - destino.x, f.y - destino.y)
    g.restore()
  }
  marcarCambio(destino.lienzo)
  editor.previsualizar(conDestino(doc, editor.capaActiva, destino, enMascara))
}

/** Crea la forma de una vez (diálogo de medidas y arrastre). */
export function crearFigura(editor: Editor, id: string, nombre: string, figura: Figura): void {
  const modo = editor.vector.modo
  if (modo === 'pixeles') {
    const p = prepararPixeles(editor)
    if (!p) return
    pintarPixeles(editor, id, editor.documento, p, figura)
    editor.confirmar(nombre, editor.previa!)
    return
  }
  const c = colocarTrazado(editor, editor.documento, trazadoDeFigura(figura), modo, nombre, figura)
  if (c) editor.confirmar(nombre, c.doc)
}

const acotar = (doc: Documento, p: Punto): Punto => ({
  x: Math.min(doc.ancho * 1.5, Math.max(-doc.ancho * 0.5, p.x)),
  y: Math.min(doc.alto * 1.5, Math.max(-doc.alto * 0.5, p.y)),
})

function herramientaDeForma(def: Definicion): Herramienta {
  let estado: { doc: Documento; inicio: Punto; ultimo: Punto; pixeles: Pixeles | null; figura: Figura | null; movido: boolean } | null = null

  return {
    id: def.id,
    nombre: def.nombre,
    tecla: 'U',
    icono: def.icono,
    cursor: 'crosshair',
    ayuda: def.tipo === 'linea'
      ? 'Arrastra para trazar la línea. Mayús limita a 45°; Espacio la recoloca; un clic abre las medidas.'
      : 'Arrastra para dibujar. Mayús proporcional, Alt desde el centro, Espacio recoloca; un clic abre las medidas.',
    opciones: def.opciones,
    alBajar(editor, e) {
      estado = null
      if (e.boton !== 0) return
      const radio = radioEn(editor, e)
      if (radio) return arrastrarRadio.empezar(editor, radio)
      let pixeles: Pixeles | null = null
      if (editor.vector.modo === 'pixeles' && !(pixeles = prepararPixeles(editor))) return
      const inicio = acotar(editor.documento, ajustarPunto(editor, e))
      estado = { doc: editor.documento, inicio, ultimo: { x: e.x, y: e.y }, pixeles, figura: null, movido: false }
    },
    alMover(editor, e) {
      if (arrastrarRadio.activo) return arrastrarRadio.mover(editor, e)
      const s = estado
      if (!s) return
      // Con Espacio se desplaza todo sin cambiar el tamaño.
      if (e.espacio) s.inicio = { x: s.inicio.x + e.x - s.ultimo.x, y: s.inicio.y + e.y - s.ultimo.y }
      s.ultimo = { x: e.x, y: e.y }
      if (!s.movido && Math.hypot(e.x - s.inicio.x, e.y - s.inicio.y) <= tolerancia(editor) / 2) return
      s.movido = true
      let fin = acotar(s.doc, e.ctrl ? e : ajustarPunto(editor, e))
      if (def.tipo === 'linea') {
        if (e.mayus) fin = limitarAngulo(s.inicio, fin)
        const a = e.alt ? { x: 2 * s.inicio.x - fin.x, y: 2 * s.inicio.y - fin.y } : s.inicio
        s.figura = Math.hypot(fin.x - a.x, fin.y - a.y) >= 1 ? figuraDe(editor, def.id, def.tipo, { x: 0, y: 0, ancho: 0, alto: 0 }, a, fin) : null
      } else {
        let caja = rectDeArrastre(s.inicio, fin, e.mayus)
        if (e.alt) {
          const d = rectDeArrastre(s.inicio, fin, e.mayus)
          const dx = fin.x >= s.inicio.x ? d.ancho : -d.ancho, dy = fin.y >= s.inicio.y ? d.alto : -d.alto
          caja = rectDeArrastre({ x: s.inicio.x - dx, y: s.inicio.y - dy }, { x: s.inicio.x + dx, y: s.inicio.y + dy }, false)
        }
        s.figura = caja.ancho >= 1 && caja.alto >= 1 ? figuraDe(editor, def.id, def.tipo, caja) : null
      }
      if (s.pixeles) return pintarPixeles(editor, def.id, s.doc, s.pixeles, s.figura)
      const c = s.figura && colocarTrazado(editor, s.doc, trazadoDeFigura(s.figura), editor.vector.modo as 'forma' | 'trazado', def.nombre, s.figura)
      if (!c) return editor.previsualizar(s.doc)
      // La capa nueva conserva su identidad entre un movimiento y otro.
      if (c.destino.tipo === 'forma' && c.doc.capas.length > s.doc.capas.length) {
        const previa = editor.previa?.capas.find((x) => !s.doc.capas.some((y) => y.id === x.id))
        if (previa) {
          const nueva = c.destino.capaId
          c.doc = { ...c.doc, activaId: previa.id, capas: c.doc.capas.map((x) => (x.id === nueva ? { ...x, id: previa.id } : x)) }
          c.destino = { tipo: 'forma', capaId: previa.id }
        }
      }
      previsualizarVector(editor, c.doc, c.destino)
    },
    alSubir(editor) {
      if (arrastrarRadio.activo) return arrastrarRadio.soltar(editor)
      const s = estado
      estado = null
      if (!s) return
      if (!s.movido) {
        editor.descartarPrevia()
        return editor.abrirDialogo({ tipo: 'medidas', herramienta: def.id, en: s.inicio })
      }
      if (!s.figura || !editor.previa) return editor.descartarPrevia()
      const texto = s.pixeles && !s.pixeles.enMascara && !!editor.capaActiva.texto
      editor.confirmar(def.nombre, editor.previa)
      if (texto) editor.avisar(avisoTextoPixeles())
    },
    alCancelar() {
      estado = null
      arrastrarRadio.cancelar()
    },
    enCurso: () => estado !== null,
  }
}

const num = (clave: string, etiqueta: string, min: number, max: number, porDefecto: number, sufijo?: string, visible?: DefOpcion['visible']): DefOpcion =>
  ({ tipo: 'numero', clave, etiqueta, min, max, porDefecto, ...(sufijo && { sufijo }), ...(visible && { visible }) })
const casilla = (clave: string, etiqueta: string, porDefecto = false): DefOpcion => ({ tipo: 'casilla', clave, etiqueta, porDefecto })
/** Opciones que solo valen en modo Píxeles (la barra las muestra según el modo). */
const DE_PIXELES: DefOpcion[] = [opcionModoPincel([]), opacidad]

export const DEFINICIONES: readonly Definicion[] = [
  { id: 'rectangulo', nombre: 'Rectángulo', icono: Square, tipo: 'rectangulo', opciones: [num('radio', 'Radio', 0, 1000, 0, 'px'), ...DE_PIXELES] },
  { id: 'elipse', nombre: 'Elipse', icono: Circle, tipo: 'elipse', opciones: [...DE_PIXELES] },
  { id: 'triangulo', nombre: 'Triángulo', icono: Triangle, tipo: 'triangulo', opciones: [...DE_PIXELES] },
  {
    id: 'poligono', nombre: 'Polígono', icono: Hexagon, tipo: 'poligono',
    opciones: [num('lados', 'Lados', 3, 100, 5), casilla('estrella', 'Estrella'), num('interior', 'Radio interior', 1, 99, 47, '%', (o) => !!o.estrella), ...DE_PIXELES],
  },
  {
    id: 'linea', nombre: 'Línea', icono: Slash, tipo: 'linea',
    opciones: [num('grosor', 'Grosor', 1, 500, 6, 'px'), casilla('flechaInicio', 'Flecha al inicio'), casilla('flechaFin', 'Flecha al final'), ...DE_PIXELES],
  },
  {
    id: 'forma-personalizada', nombre: 'Forma personalizada', icono: Heart, tipo: 'personalizada',
    opciones: [{ tipo: 'lista', clave: 'forma', etiqueta: 'Forma', porDefecto: 'flecha', valores: FORMAS_PERSONALIZADAS.map((f) => ({ valor: f.id, nombre: f.nombre })) }, ...DE_PIXELES],
  },
]

export const [rectangulo, elipse, triangulo, poligono, linea, formaPersonalizada] = DEFINICIONES.map(herramientaDeForma)
export const ES_FORMA = new Set(DEFINICIONES.map((d) => d.id))

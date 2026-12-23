// Motor común de las herramientas de pincel: estampa puntas a lo largo del trazo,
// acumula su cobertura y un «efecto» decide qué se hace con ella (pintar, borrar,
// clonar, retocar…). Los efectos que trabajan píxel a píxel reciben además cada sello.
import { conDestino } from '../capas/operaciones.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { grisDeColor, mascaraEditable } from '../capas/mascara.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { copiaEditable, type LienzoEditable } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { hexARgb } from '../nucleo/color.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { limites } from '../seleccion/mascara.ts'
import { acumularConTope, azar, crearPunta, preajuste, suavizarPunto, type Forma, type Punta } from '../pincel/puntas.ts'
import type { Capa, Documento, Punto, Rect, Vista } from '../nucleo/tipos.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { DefOpcion, EventoPuntero, Herramienta } from './tipos.ts'

/** Un sello de la punta, en coordenadas del lienzo de destino. */
export interface Sello {
  punta: Punta
  /** Esquina superior izquierda, entera. */
  x0: number
  y0: number
  cx: number
  cy: number
  /** Distancia recorrida desde el sello anterior. */
  avance: number
  primero: boolean
}

/** Lo que un efecto necesita saber del trazo. Las medidas son las de `destino`. */
export interface Trazo {
  doc: Documento
  capa: Capa
  enMascara: boolean
  destino: LienzoEditable
  /** Copia fija de los píxeles al empezar. */
  original: HTMLCanvasElement
  opacidad: number
  /** Zona total tocada, en coordenadas locales. */
  zona: Rect | null
  /** La selección en coordenadas locales (0–255), o null si no hay. */
  seleccion(): Uint8Array | null
}

export interface Efecto {
  /** Color del sello; solo importa al pintar. */
  color?: string
  /** El efecto calcula sus píxeles sello a sello. */
  estampa?(s: Sello): void
  /** `g` ya contiene el original recortado a `r`; `cobertura` es el trazo hasta ahora. */
  mezclar(g: CanvasRenderingContext2D, cobertura: HTMLCanvasElement, r: Rect): void
  /** Cálculo final antes de confirmar; devuelve la zona que ha redibujado. */
  alSoltar?(cobertura: HTMLCanvasElement): Rect | null
}

/** Sustituye dentro de la cobertura: antes × (1 − c) + fuente × c. */
export function crearSustitucion(t: Trazo, fuente: HTMLCanvasElement): Efecto['mezclar'] {
  const pieza = crearLienzo(t.original.width, t.original.height)
  return (g, cobertura, r) => {
    recortarFuente(pieza, fuente, cobertura, r)
    g.globalAlpha = t.opacidad
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(cobertura, 0, 0)
    g.globalCompositeOperation = 'lighter'
    g.drawImage(pieza, 0, 0)
  }
}

/** Deja en `pieza`, dentro de `r`, la fuente recortada por la cobertura. */
function recortarFuente(pieza: HTMLCanvasElement, fuente: HTMLCanvasElement, cobertura: HTMLCanvasElement, r: Rect): void {
  const p = contexto(pieza)
  p.save()
  p.beginPath()
  p.rect(r.x, r.y, r.ancho, r.alto)
  p.clip()
  p.clearRect(r.x, r.y, r.ancho, r.alto)
  p.drawImage(cobertura, 0, 0)
  p.globalCompositeOperation = 'source-in'
  p.drawImage(fuente, 0, 0)
  p.restore()
}

/** Pinta una imagen (clon, motivo…) dentro del trazo con un modo de fusión. */
export function pintarFuente(t: Trazo, fuente: HTMLCanvasElement, modo: GlobalCompositeOperation = 'source-over'): Efecto['mezclar'] {
  const pieza = crearLienzo(t.original.width, t.original.height)
  return (g, cobertura, r) => {
    recortarFuente(pieza, fuente, cobertura, r)
    g.globalAlpha = t.opacidad
    g.globalCompositeOperation = modo
    g.drawImage(pieza, 0, 0)
  }
}

interface Estado {
  trazo: Trazo
  efecto: Efecto
  cobertura: HTMLCanvasElement
  /** Último punto del trazo ya estampado. */
  ultimo: Punto
  presion: number | undefined
  /** Posición suavizada del puntero. */
  suave: Punto
  inicio: Punto
  /** Con Mayús, el trazo queda en horizontal o en vertical. */
  eje: 'h' | 'v' | null
  resto: number
  azar: () => number
  /** Sellos ya preparados por tamaño. */
  sellos: Map<number, { punta: Punta; lienzo: HTMLCanvasElement }>
  /** Cobertura en memoria, solo para la opacidad por presión. */
  topes: ImageData | null
  ajustes: Ajustes
  /** La selección colocada sobre el lienzo de destino, y un lienzo auxiliar. */
  seleccion: { mascara: HTMLCanvasElement; limites: Rect; auxiliar: HTMLCanvasElement } | null
  /** Verdadero si algún sello ha caído dentro de la selección. */
  tocado: boolean
}

interface Ajustes {
  tamano: number
  dureza: number
  forma: Forma
  angulo: number
  redondez: number
  espaciado: number
  dispersion: number
  flujo: number
  suavizado: number
  presionTamano: boolean
  presionOpacidad: boolean
  binaria: boolean
}

export interface Comportamiento {
  opciones: DefOpcion[]
  /** Se consulta antes de nada; si devuelve true, el clic ya está atendido. */
  antes?(editor: Editor, e: EventoPuntero): boolean
  /** El efecto del trazo, o null (tras avisar) si no se puede empezar. */
  preparar(editor: Editor, t: Trazo, e: EventoPuntero): Efecto | null
  /** El efecto lee píxeles: conviene un original optimizado para lectura. */
  lectura?: boolean
  /** La opción «flujo» no es la del sello (esponja). */
  flujoPropio?: boolean
  /** Borde duro sin suavizado (lápiz). */
  binaria?(editor: Editor): boolean
  /** Sustituye la punta elegida (borrador en bloque). */
  puntaFija?(editor: Editor): { tamano: number; forma: Forma } | null
  guia?(g: CanvasRenderingContext2D, editor: Editor, vista: Vista, puntero: Punto | null): void
  alTerminar?(): void
}

/** Ajustes vigentes de la punta de una herramienta. */
function ajustesDe(editor: Editor, id: string, modo: Comportamiento): Ajustes {
  const o = editor.opciones[id]
  const num = (clave: string, defecto: number) => (typeof o[clave] === 'number' ? (o[clave] as number) : defecto)
  const fija = modo.puntaFija?.(editor)
  const forma = preajuste((o.punta as string) ?? 'normal').forma
  return {
    tamano: fija?.tamano ?? num('tamano', 24),
    dureza: fija ? 100 : num('dureza', 100),
    forma: fija?.forma ?? forma,
    angulo: fija ? 0 : num('angulo', 0),
    redondez: fija ? 100 : num('redondez', 100),
    espaciado: fija ? 8 : num('espaciado', 8),
    dispersion: fija ? 0 : num('dispersion', 0),
    flujo: modo.flujoPropio ? 1 : num('flujo', 100) / 100,
    suavizado: num('suavizado', 0),
    presionTamano: o.presionTamano === true,
    presionOpacidad: o.presionOpacidad === true,
    binaria: !!fija || !!modo.binaria?.(editor),
  }
}

/** El sello como lienzo del color pedido. */
function lienzoDePunta(punta: Punta, color: string): HTMLCanvasElement {
  const l = crearLienzo(punta.ancho, punta.alto)
  const imagen = new ImageData(punta.ancho, punta.alto)
  const [r, g, b] = hexARgb(color)
  for (let i = 0; i < punta.alfa.length; i++) {
    imagen.data[i * 4] = r
    imagen.data[i * 4 + 1] = g
    imagen.data[i * 4 + 2] = b
    imagen.data[i * 4 + 3] = punta.alfa[i]
  }
  contexto(l).putImageData(imagen, 0, 0)
  return l
}

export function herramientaDePincel(
  base: Pick<Herramienta, 'id' | 'nombre' | 'tecla' | 'icono' | 'ayuda' | 'altToma'>,
  modo: Comportamiento,
): Herramienta {
  let estado: Estado | null = null

  const terminar = () => {
    estado = null
    modo.alTerminar?.()
  }

  function selloDe(e: Estado, presion: number | undefined): { punta: Punta; lienzo: HTMLCanvasElement } {
    const a = e.ajustes
    const factor = a.presionTamano && presion !== undefined ? Math.max(0.05, presion) : 1
    const tamano = factor === 1 ? a.tamano : Math.max(1, Math.round(a.tamano * factor))
    let s = e.sellos.get(tamano)
    if (!s) {
      const punta = crearPunta(tamano, a, a.binaria)
      s = { punta, lienzo: lienzoDePunta(punta, e.efecto.color ?? '#ffffff') }
      e.sellos.set(tamano, s)
    }
    return s
  }

  /** Estampa un sello en la cobertura y devuelve su rectángulo local. */
  function estampar(e: Estado, p: Punto, presion: number | undefined, direccion: Punto, avance: number, primero = false): Rect {
    const a = e.ajustes
    const { punta, lienzo } = selloDe(e, presion)
    let cx = p.x - e.trazo.destino.x, cy = p.y - e.trazo.destino.y
    if (a.dispersion) {
      // Perpendicular al trazo, como en Photoshop.
      const d = (e.azar() - 0.5) * 2 * (a.dispersion / 100) * a.tamano
      cx -= direccion.y * d
      cy += direccion.x * d
    }
    let x = cx - punta.ancho / 2, y = cy - punta.alto / 2
    if (a.binaria) {
      x = Math.round(x)
      y = Math.round(y)
    }
    const x0 = Math.round(x), y0 = Math.round(y)
    if (e.topes) {
      const { data, width, height } = e.topes
      // El alfa es el cuarto canal de cada píxel: se acumula en una vista del color fijo.
      const [r, g, b] = hexARgb(e.efecto.color ?? '#ffffff')
      const alfas = new Uint8ClampedArray(punta.ancho * punta.alto)
      for (let j = 0; j < punta.alto; j++) {
        for (let i = 0; i < punta.ancho; i++) {
          const k = (y0 + j) * width + x0 + i
          if (x0 + i >= 0 && y0 + j >= 0 && x0 + i < width && y0 + j < height) alfas[j * punta.ancho + i] = data[k * 4 + 3]
        }
      }
      acumularConTope(alfas, punta.ancho, punta.alto, punta, 0, 0, a.flujo, presion ?? 1)
      for (let j = 0; j < punta.alto; j++) {
        for (let i = 0; i < punta.ancho; i++) {
          if (x0 + i < 0 || y0 + j < 0 || x0 + i >= width || y0 + j >= height) continue
          const k = ((y0 + j) * width + x0 + i) * 4
          data[k] = r
          data[k + 1] = g
          data[k + 2] = b
          data[k + 3] = alfas[j * punta.ancho + i]
        }
      }
      contexto(e.cobertura).putImageData(e.topes, 0, 0, x0, y0, punta.ancho, punta.alto)
    } else {
      const g = contexto(e.cobertura)
      g.globalAlpha = a.flujo
      g.drawImage(lienzo, x, y)
      g.globalAlpha = 1
    }
    e.efecto.estampa?.({ punta, x0, y0, cx, cy, avance, primero })
    return { x: Math.floor(x), y: Math.floor(y), ancho: punta.ancho + 2, alto: punta.alto + 2 }
  }

  const cobertura = (e: Estado) => e.seleccion?.auxiliar ?? e.cobertura

  /** Recompone solo la zona tocada: original más el efecto dentro del trazo. */
  function volcar(editor: Editor, e: Estado, r: Rect): void {
    const t = e.trazo
    const sel = e.seleccion
    if (sel) {
      const a = contexto(sel.auxiliar)
      a.save()
      a.beginPath()
      a.rect(r.x, r.y, r.ancho, r.alto)
      a.clip()
      a.clearRect(r.x, r.y, r.ancho, r.alto)
      a.drawImage(e.cobertura, 0, 0)
      a.globalCompositeOperation = 'destination-in'
      a.drawImage(sel.mascara, 0, 0)
      a.restore()
      const s = sel.limites
      const x = r.x + t.destino.x, y = r.y + t.destino.y
      if (x < s.x + s.ancho && y < s.y + s.alto && x + r.ancho > s.x && y + r.alto > s.y) e.tocado = true
    } else e.tocado = true
    t.zona = t.zona ? unirRect(t.zona, r) : r
    const g = contexto(t.destino.lienzo)
    g.save()
    g.beginPath()
    g.rect(r.x, r.y, r.ancho, r.alto)
    g.clip()
    g.clearRect(r.x, r.y, r.ancho, r.alto)
    g.drawImage(t.original, 0, 0)
    e.efecto.mezclar(g, cobertura(e), r)
    g.restore()
    marcarCambio(t.destino.lienzo, r)
    editor.invalidar({ ...r, x: r.x + t.destino.x, y: r.y + t.destino.y })
  }

  function segmento(editor: Editor, e: Estado, p: Punto, presion: number | undefined): void {
    const dx = p.x - e.ultimo.x
    const dy = p.y - e.ultimo.y
    const largo = Math.hypot(dx, dy)
    if (!largo) return
    const direccion = { x: dx / largo, y: dy / largo }
    const desde = e.presion
    const pasoCon = (pr: number | undefined) => {
      const a = e.ajustes
      const t = a.tamano * (a.presionTamano && pr !== undefined ? Math.max(0.05, pr) : 1)
      return Math.max(a.binaria ? 1 : 0.5, (t * a.espaciado) / 100)
    }
    let d = pasoCon(desde) - e.resto
    let ultimoD = -e.resto
    let zona: Rect | null = null
    while (d <= largo) {
      const k = Math.max(0, d) / largo
      const pr = presion === undefined ? undefined : (desde ?? presion) + (presion - (desde ?? presion)) * k
      const r = estampar(e, { x: e.ultimo.x + dx * k, y: e.ultimo.y + dy * k }, pr, direccion, d - ultimoD)
      zona = zona ? unirRect(zona, r) : r
      ultimoD = d
      d += pasoCon(pr)
    }
    e.resto = largo - ultimoD
    e.ultimo = p
    e.presion = presion
    if (zona) volcar(editor, e, zona)
  }

  let etiqueta: string | null = null

  const herramienta: Herramienta = {
    ...base,
    cursor: 'crosshair',
    opciones: modo.opciones,
    pincel: true,
    alBajar(editor, ev) {
      terminar()
      if (ev.boton !== 0 || modo.antes?.(editor, ev) || !editor.puedeEditarActiva()) return
      const doc = editor.documento
      const capa = editor.capaActiva
      const enMascara = editor.mascaraObjetivo
      const destino = enMascara ? mascaraEditable(enMascara, doc) : copiaEditable(capa, doc)
      if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo. Acércala con la herramienta Mover.')
      const original = crearLienzo(destino.lienzo.width, destino.lienzo.height)
      contexto(original, modo.lectura).drawImage(destino.lienzo, 0, 0)
      const opacidad = modo.opciones.some((o) => o.clave === 'opacidad') ? editor.opcion<number>('opacidad', base.id) / 100 : 1
      const { width, height } = original
      let local: Uint8Array | null = null
      const trazo: Trazo = {
        doc, capa, enMascara: !!enMascara, destino, original, opacidad, zona: null,
        seleccion() {
          const s = doc.seleccion
          if (!s) return null
          if (local) return local
          local = new Uint8Array(width * height)
          const x0 = Math.max(0, -destino.x), x1 = Math.min(width, doc.ancho - destino.x)
          for (let y = Math.max(0, -destino.y); y < Math.min(height, doc.alto - destino.y); y++) {
            const fila = (y + destino.y) * doc.ancho + destino.x
            local.set(s.datos.subarray(fila + x0, fila + x1), y * width + x0)
          }
          return local
        },
      }
      const efecto = modo.preparar(editor, trazo, ev)
      if (!efecto) return
      const ajustes = ajustesDe(editor, base.id, modo)
      let seleccion: Estado['seleccion'] = null
      if (doc.seleccion) {
        const mascara = crearLienzo(width, height)
        contexto(mascara).drawImage(lienzoDeSeleccion(doc.seleccion), -destino.x, -destino.y)
        seleccion = { mascara, limites: limites(doc.seleccion), auxiliar: crearLienzo(width, height) }
      }
      const presion = ev.presion
      // Mayús+clic une con una recta desde donde acabó el trazo anterior.
      const desde = ev.mayus && editor.ultimoTrazo ? editor.ultimoTrazo : { x: ev.x, y: ev.y }
      estado = {
        trazo, efecto, seleccion, ajustes, tocado: false,
        cobertura: crearLienzo(width, height),
        ultimo: desde, suave: { x: ev.x, y: ev.y }, inicio: { x: ev.x, y: ev.y }, eje: null,
        presion, resto: 0,
        azar: azar(Math.round(ev.x * 31 + ev.y * 17) + 1),
        sellos: new Map(),
        topes: ajustes.presionOpacidad && presion !== undefined ? new ImageData(width, height) : null,
      }
      // El destino es una copia idéntica: no hace falta recomponer nada todavía.
      editor.previsualizar(conDestino(doc, capa, destino, !!enMascara), null)
      volcar(editor, estado, estampar(estado, desde, presion, { x: 1, y: 0 }, 0, true))
      segmento(editor, estado, { x: ev.x, y: ev.y }, presion)
    },
    alMover(editor, ev) {
      const e = estado
      if (!e) return
      let p = { x: ev.x, y: ev.y }
      if (ev.mayus) {
        const dx = p.x - e.inicio.x, dy = p.y - e.inicio.y
        if (!e.eje && Math.hypot(dx, dy) * editor.vista.escala > 4) e.eje = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v'
        if (e.eje === 'h') p.y = e.inicio.y
        else if (e.eje === 'v') p.x = e.inicio.x
        else return
      } else e.eje = null
      e.suave = suavizarPunto(e.suave, p, e.ajustes.suavizado)
      segmento(editor, e, e.suave, ev.presion)
    },
    alSubir(editor, ev) {
      if (!estado || !editor.previa) return terminar()
      // Con suavizado, el trazo alcanza al puntero al soltar.
      if (estado.ajustes.suavizado && !estado.eje) segmento(editor, estado, { x: ev.x, y: ev.y }, estado.presion)
      const { trazo: t, efecto, tocado, ultimo } = estado
      // Un trazo entero fuera de la selección no cambia nada.
      if (tocado) {
        const r = efecto.alSoltar?.(cobertura(estado))
        if (r) {
          marcarCambio(t.destino.lienzo, r)
          editor.invalidar({ ...r, x: r.x + t.destino.x, y: r.y + t.destino.y })
        }
      }
      editor.ultimoTrazo = ultimo
      terminar()
      if (!tocado) return editor.descartarPrevia()
      // La vista ya muestra el resultado: no se recompone el documento entero.
      editor.confirmar(etiqueta ?? base.nombre, editor.previa, null)
      editor.usarColor()
      if (t.capa.texto !== undefined && !t.enMascara) editor.avisar(avisoTextoPixeles())
    },
    alCancelar: terminar,
    contornear(editor, lineas, nombre) {
      if (!lineas.length) return
      const evento = (p: Punto): EventoPuntero => ({ x: p.x, y: p.y, sx: 0, sy: 0, mayus: false, alt: false, boton: 0 })
      etiqueta = nombre
      herramienta.alBajar(editor, evento(lineas[0][0]))
      const e = estado
      if (e) {
        e.ajustes.suavizado = 0
        lineas.forEach((puntos, i) => {
          if (i) {
            e.ultimo = puntos[0]
            e.resto = 0
            volcar(editor, e, estampar(e, puntos[0], undefined, { x: 1, y: 0 }, 0, true))
          }
          for (const p of puntos.slice(1)) segmento(editor, e, p, undefined)
        })
        herramienta.alSubir(editor, evento(e.ultimo))
      }
      etiqueta = null
    },
    dibujarGuia(g, editor, vista: Vista, puntero) {
      modo.guia?.(g, editor, vista, puntero)
      if (!puntero) return
      const a = ajustesDe(editor, base.id, modo)
      const radio = (a.tamano / 2) * vista.escala
      const x = puntero.x * vista.escala + vista.x
      const y = puntero.y * vista.escala + vista.y
      const redondez = a.redondez / 100
      for (const [color, r] of [['#000000', radio + 1], ['#ffffff', radio]] as const) {
        const rr = Math.max(1, r)
        g.strokeStyle = color
        g.lineWidth = 1
        g.beginPath()
        if (a.forma === 'cuadrada') {
          g.save()
          g.translate(x, y)
          g.rotate((a.angulo * Math.PI) / 180)
          g.rect(-rr, -rr * redondez, rr * 2, rr * 2 * redondez)
          g.restore()
        } else g.ellipse(x, y, rr, Math.max(1, rr * redondez), (a.angulo * Math.PI) / 180, 0, Math.PI * 2)
        g.stroke()
      }
    },
  }
  return herramienta
}

/** Pincel, lápiz y borrador. En una máscara pintan el gris del color (el borrador, negro). */
export function pintura(t: Trazo, modo: 'pintar' | 'borrar', color: string, fusion: GlobalCompositeOperation = 'source-over'): Efecto {
  const gris = t.enMascara ? (modo === 'borrar' ? 0 : grisDeColor(color) / 255) : null
  return {
    color: t.enMascara ? '#ffffff' : modo === 'borrar' ? '#000000' : color,
    mezclar(g, trazo) {
      g.globalAlpha = t.opacidad
      g.globalCompositeOperation = modo === 'borrar' || gris !== null ? 'destination-out' : fusion
      g.drawImage(trazo, 0, 0)
      // En la máscara: nuevo = antes × (1 − cobertura) + gris × cobertura.
      if (gris) {
        g.globalAlpha = t.opacidad * gris
        g.globalCompositeOperation = 'lighter'
        g.drawImage(trazo, 0, 0)
      }
    },
  }
}

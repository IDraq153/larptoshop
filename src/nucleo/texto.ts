import { contexto, crearLienzo } from './lienzo.ts'
import type { DatosTexto, Punto } from './tipos.ts'

export const INTERLINEADO = 1.25

export const FUENTES = [
  { valor: 'Arial, sans-serif', nombre: 'Arial' },
  { valor: "'Segoe UI', system-ui, sans-serif", nombre: 'Segoe UI' },
  { valor: 'Verdana, sans-serif', nombre: 'Verdana' },
  { valor: 'Georgia, serif', nombre: 'Georgia' },
  { valor: "'Times New Roman', serif", nombre: 'Times New Roman' },
  { valor: "'Courier New', monospace", nombre: 'Courier New' },
  { valor: 'Impact, sans-serif', nombre: 'Impact' },
]

/** Valor CSS de una familia instalada en el sistema. */
export const fuenteDeSistema = (familia: string) => `'${familia.replace(/['"\\;{}]/g, '')}', sans-serif`

/** Margen alrededor del texto para que las cursivas no queden cortadas. */
export function margenTexto(tamano: number): number {
  return Math.ceil(tamano * 0.3)
}

export function fuenteCss(d: DatosTexto): string {
  return `${d.cursiva ? 'italic ' : ''}${d.negrita ? '700' : '400'} ${d.tamano}px ${d.fuente}`
}

export const altoDeLinea = (d: DatosTexto) => d.interlineado || d.tamano * INTERLINEADO
export const separacionLetras = (d: DatosTexto) => ((d.espaciado ?? 0) / 1000) * d.tamano
export const escalaHorizontal = (d: DatosTexto) => (d.escalaH ?? 100) / 100

/** Una línea (o columna) colocada, en coordenadas sin escala horizontal. */
export interface Linea {
  texto: string
  x: number
  y: number
  /** Largo en la dirección de lectura. */
  largo: number
  /** Espacio añadido tras cada espacio al justificar. */
  extra: number
}

export interface Maqueta {
  lineas: Linea[]
  /** Medidas del contenido ya con la escala horizontal. */
  ancho: number
  alto: number
}

/** Parte un párrafo en trozos que quepan en `maximo`; las palabras largas se cortan. */
function ajustar(parrafo: string, maximo: number, largo: (t: string) => number): string[] {
  const lineas: string[] = []
  let actual = ''
  for (const trozo of parrafo.match(/\S+\s*|\s+/g) ?? ['']) {
    if (largo((actual + trozo).trimEnd()) <= maximo) {
      actual += trozo
      continue
    }
    if (actual) lineas.push(actual.trimEnd())
    actual = ''
    for (const letra of trozo) {
      if (actual && letra.trim() && largo(actual + letra) > maximo) {
        lineas.push(actual)
        actual = ''
      }
      actual += letra
    }
  }
  lineas.push(lineas.length ? actual.trimEnd() : actual)
  return lineas
}

const parte = (d: DatosTexto) => (d.alineacion === 'centro' ? 0.5 : d.alineacion === 'derecha' ? 1 : 0)

/** Coloca el texto. `medir` da el ancho de una cadena sin espaciado entre letras. */
export function maquetar(d: DatosTexto, medir: (t: string) => number): Maqueta {
  const sep = separacionLetras(d), sx = escalaHorizontal(d), alto = altoDeLinea(d)
  const letras = (t: string) => [...t].length
  const vertical = !!d.vertical
  const paso = d.tamano + sep
  const largo = (t: string) => (vertical ? letras(t) * paso : medir(t) + letras(t) * sep)
  const maximo = d.caja ? (vertical ? d.caja.alto : d.caja.ancho / sx) : Infinity
  const trozos = d.contenido.split('\n').flatMap((p) => {
    const partes = d.caja ? ajustar(p, maximo, largo) : [p]
    return partes.map((texto, i) => ({ texto, ultima: i === partes.length - 1 }))
  })
  const total = d.caja ? maximo : Math.max(vertical ? d.tamano : 1, ...trozos.map((t) => largo(t.texto)))
  // En una caja solo se ven las líneas que caben enteras (al menos una).
  const caben = d.caja ? Math.max(1, Math.floor((vertical ? d.caja.ancho / sx : d.caja.alto) / alto + 1e-6)) : trozos.length
  const visibles = trozos.slice(0, caben)
  const transversal = d.caja ? (vertical ? d.caja.ancho / sx : d.caja.alto) : alto * visibles.length
  const lineas = visibles.map(({ texto, ultima }, i): Linea => {
    const l = largo(texto)
    const huecos = texto.split(' ').length - 1
    const justificar = d.alineacion === 'justificada' && !!d.caja && !ultima && huecos > 0
    const inicio = (total - l) * parte(d)
    return {
      texto,
      // Las columnas verticales van de derecha a izquierda.
      x: vertical ? transversal - (i + 1) * alto : inicio,
      y: vertical ? inicio : i * alto,
      largo: justificar ? total : l,
      extra: justificar ? (total - l) / huecos : 0,
    }
  })
  return d.caja
    ? { lineas, ancho: d.caja.ancho, alto: d.caja.alto }
    : { lineas, ancho: (vertical ? transversal : total) * sx, alto: vertical ? total : transversal }
}

/** Del punto de anclaje (donde se hizo clic) a la esquina superior izquierda del contenido. */
export function desdeAncla(d: DatosTexto, ancho: number, alto: number): Punto {
  if (d.caja) return { x: 0, y: 0 }
  return d.vertical ? { x: -ancho, y: -alto * parte(d) } : { x: -ancho * parte(d), y: 0 }
}

/** Medidor de texto del navegador para unos datos. */
export function medidorDe(d: DatosTexto): (t: string) => number {
  const g = contexto(crearLienzo(1, 1))
  g.font = fuenteCss(d)
  return (t) => g.measureText(t).width
}

export function dibujarTexto(d: DatosTexto): HTMLCanvasElement {
  const maqueta = maquetar(d, medidorDe(d))
  const m = margenTexto(d.tamano)
  const lienzo = crearLienzo(Math.ceil(maqueta.ancho) + m * 2, Math.ceil(maqueta.alto) + m * 2)
  const g = contexto(lienzo)
  const sep = separacionLetras(d), alto = altoDeLinea(d)
  g.translate(m, m)
  g.scale(escalaHorizontal(d), 1)
  g.font = fuenteCss(d)
  g.fillStyle = d.color
  g.textBaseline = 'alphabetic'
  // Misma línea base que usa CSS, para que coincida con el cuadro de edición.
  const metricas = g.measureText('Hg')
  const asc = metricas.fontBoundingBoxAscent
  const desc = metricas.fontBoundingBoxDescent
  const base = (alto - asc - desc) / 2 + asc
  const grosor = Math.max(1, d.tamano / 16)
  if (!d.vertical) g.letterSpacing = `${sep}px`
  for (const l of maqueta.lineas) {
    if (d.vertical) {
      g.textAlign = 'center'
      const centro = l.x + alto / 2
      ;[...l.texto].forEach((letra, i) => {
        g.fillText(letra, centro, l.y + i * (d.tamano + sep) + (d.tamano - asc - desc) / 2 + asc)
      })
      if (d.subrayado) g.fillRect(centro + d.tamano / 2 + grosor, l.y, grosor, l.largo)
      if (d.tachado) g.fillRect(centro - grosor / 2, l.y, grosor, l.largo)
      continue
    }
    if (l.extra) {
      g.wordSpacing = `${l.extra}px`
    } else g.wordSpacing = '0px'
    g.fillText(l.texto, l.x, l.y + base)
    if (d.subrayado) g.fillRect(l.x, l.y + base + grosor * 1.5, l.largo, grosor)
    if (d.tachado) g.fillRect(l.x, l.y + base - d.tamano * 0.3, l.largo, grosor)
  }
  return lienzo
}

/** Nombre automático de una capa de texto. */
export function nombreDeTexto(contenido: string): string {
  return contenido.trim().split('\n')[0].slice(0, 24)
}

/** Al editar un texto solo se renombra la capa si conservaba su nombre automático. */
export function nombreTrasEditar(actual: string, antes: string, despues: string): string {
  return actual === nombreDeTexto(antes) ? nombreDeTexto(despues) : actual
}

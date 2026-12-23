// Formato de proyecto propio (.json). Todo lo que se lee es entrada no fiable.
// La versión 2 añade grupos, capas de ajuste y estilos; la 3, selecciones
// guardadas y guías; la 4, los ajustes de carácter y párrafo del texto; la 5, las
// capas de forma, los trazados, las máscaras vectoriales y las de recorte.
// Las anteriores se siguen abriendo.
import { esModo } from '../capas/modos.ts'
import { lienzoVacio, nuevoId } from '../capas/operaciones.ts'
import { aLista, arbol, MAX_PROFUNDIDAD } from '../capas/arbol.ts'
import { leerAjuste } from '../capas/ajustes.ts'
import { leerEstilos } from '../capas/estilos.ts'
import { errorDeMedidas, PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { crearSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import type { Capa, DatosTexto, Documento, Guia, Mascara } from '../nucleo/tipos.ts'
import { leerTrazado, type Trazado } from '../trazado/modelo.ts'
import { leerFigura } from '../trazado/figuras.ts'
import type { Contorno, DatosForma, Relleno, TrazadoGuardado } from '../trazado/tipos.ts'
import { mascaraVectorial } from '../trazado/vectores.ts'

export const FORMATO_PROYECTO = 'larptoshop-proyecto'
export const VERSION_PROYECTO = 5
export const MAX_TRAZADOS = 200
export const MAX_CAPAS = 500
export const MAX_SELECCIONES = 50
export const MAX_GUIAS = 200
export const BYTES_PROYECTO = 256 * 1024 * 1024
/** Suma de píxeles de todas las imágenes de un proyecto. */
export const PIXELES_PROYECTO = 400_000_000
const LADO_IMAGEN = 16384
const POSICION = 1_000_000
const PREFIJO = 'data:image/png;base64,'

export class ErrorProyecto extends Error {}

export interface ImagenPng { datos: string; ancho: number; alto: number }
export type MascaraLeida = Omit<Mascara, 'lienzo'> & { imagen: ImagenPng }
/** `padre` es el índice de su grupo en la lista; los grupos y ajustes no llevan imagen. */
export type RellenoLeido = Exclude<Relleno, { tipo: 'motivo' }> | { tipo: 'motivo'; nombre: string; imagen: ImagenPng }
export type FormaLeida = Omit<DatosForma, 'relleno'> & { relleno: RellenoLeido }
export type CapaLeida = Omit<Capa, 'id' | 'lienzo' | 'mascara' | 'padre' | 'forma' | 'mascaraVectorial'> & {
  imagen?: ImagenPng; mascara?: MascaraLeida; padre?: number; forma?: FormaLeida; mascaraVectorial?: { trazado: Trazado; activa: boolean }
}
export interface SeleccionLeida { nombre: string; imagen: ImagenPng }
export interface ProyectoLeido {
  ancho: number; alto: number; activa: number; capas: CapaLeida[]; selecciones?: SeleccionLeida[]; guias?: Guia[]
  trazados?: Omit<TrazadoGuardado, 'id'>[]
}

/** El alfa del PNG de una selección guardada. */
function alfaDe(l: HTMLCanvasElement): Uint8Array {
  const d = contexto(l, true).getImageData(0, 0, l.width, l.height).data
  const datos = new Uint8Array(l.width * l.height)
  for (let i = 0; i < datos.length; i++) datos[i] = d[i * 4 + 3]
  return datos
}

export async function serializarProyecto(
  doc: Documento, codificar: (l: HTMLCanvasElement) => Promise<string>, alAvanzar?: (capa: number, total: number) => void,
  lienzoDe: (s: Seleccion) => HTMLCanvasElement = lienzoDeSeleccion,
): Promise<string> {
  if (doc.capas.length > MAX_CAPAS) throw new ErrorProyecto(`El proyecto admite como máximo ${MAX_CAPAS} capas.`)
  const pixeles = doc.capas.reduce((n, c) =>
    n + (c.tipo ? 0 : c.lienzo.width * c.lienzo.height) + (c.mascara ? c.mascara.lienzo.width * c.mascara.lienzo.height : 0), 0)
  if (pixeles > PIXELES_PROYECTO) throw new ErrorProyecto('El proyecto es demasiado grande para guardarlo. Aplana o borra alguna capa.')
  const capas: unknown[] = []
  // Una a una para no tener todas las codificaciones en curso a la vez.
  for (const [i, c] of doc.capas.entries()) {
    alAvanzar?.(i + 1, doc.capas.length)
    const m = c.mascara
    capas.push({
      nombre: c.nombre, x: c.x, y: c.y, visible: c.visible, opacidad: c.opacidad, bloqueada: c.bloqueada, modo: c.modo,
      tipo: c.tipo,
      padre: c.padre === undefined ? undefined : doc.capas.findIndex((g) => g.id === c.padre),
      pasar: c.tipo === 'grupo' ? c.pasar !== false : undefined,
      plegado: c.tipo === 'grupo' ? !!c.plegado : undefined,
      ajuste: c.ajuste,
      estilos: c.estilos,
      texto: c.texto,
      forma: c.forma && {
        ...c.forma,
        relleno: c.forma.relleno.tipo === 'motivo'
          ? { tipo: 'motivo', nombre: c.forma.relleno.nombre, imagen: await codificar(c.forma.relleno.lienzo) } : c.forma.relleno,
      },
      mascaraVectorial: c.mascaraVectorial && { trazado: c.mascaraVectorial.trazado, activa: c.mascaraVectorial.activa },
      recorte: c.recorte || undefined,
      mascara: m && { x: m.x, y: m.y, activa: m.activa, fondo: m.fondo, imagen: await codificar(m.lienzo) },
      imagen: c.tipo ? undefined : await codificar(c.lienzo),
    })
  }
  const activa = Math.max(0, doc.capas.findIndex((c) => c.id === doc.activaId))
  const selecciones: unknown[] = []
  for (const g of doc.selecciones ?? []) selecciones.push({ nombre: g.nombre, imagen: await codificar(lienzoDe(g.seleccion)) })
  const texto = JSON.stringify({
    formato: FORMATO_PROYECTO, version: VERSION_PROYECTO, ancho: doc.ancho, alto: doc.alto, activa, capas,
    selecciones: selecciones.length ? selecciones : undefined,
    guias: doc.guias?.length ? doc.guias : undefined,
    trazados: doc.trazados?.length ? doc.trazados.map(({ id: _, ...t }) => t) : undefined,
  })
  if (texto.length > BYTES_PROYECTO) throw new ErrorProyecto('El proyecto supera el tamaño máximo de 256 MB. Aplana o borra alguna capa.')
  return texto
}

const danado = (detalle: string) => new ErrorProyecto(`El proyecto está dañado: ${detalle}.`)

function objeto(v: unknown, que: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw danado(`${que} no es válido`)
  return v as Record<string, unknown>
}
function entero(v: unknown, min: number, max: number, que: string): number {
  if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) throw danado(`${que} está fuera de rango`)
  return v as number
}
function logico(v: unknown, que: string): boolean {
  if (typeof v !== 'boolean') throw danado(`${que} no es verdadero ni falso`)
  return v
}
function cadena(v: unknown, max: number, que: string): string {
  if (typeof v !== 'string' || v.length > max) throw danado(`${que} no es un texto válido`)
  return v
}

/** Solo admite PNG incrustados; lee sus medidas de la cabecera sin decodificarlos. */
export function leerImagenPng(v: unknown, que: string): ImagenPng {
  if (typeof v !== 'string' || !v.startsWith(PREFIJO)) throw danado(`${que} no es una imagen PNG incrustada`)
  const base = v.slice(PREFIJO.length)
  if (base.length < 32 || base.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base)) throw danado(`${que} está mal codificada`)
  const cabecera = Uint8Array.from(atob(base.slice(0, 32)), (c) => c.charCodeAt(0))
  const firma = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]
  if (!firma.every((b, i) => cabecera[i] === b)) throw danado(`${que} no es un PNG`)
  const vista = new DataView(cabecera.buffer)
  const ancho = vista.getUint32(16), alto = vista.getUint32(20)
  if (ancho < 1 || alto < 1 || ancho > LADO_IMAGEN || alto > LADO_IMAGEN || ancho * alto > PIXELES_MAXIMOS * 2) {
    throw danado(`${que} tiene unas medidas no admitidas (${ancho} × ${alto})`)
  }
  return { datos: v, ancho, alto }
}

/** Lo que la versión 4 añade a un texto; todo opcional. */
function leerParrafo(t: Record<string, unknown>): Partial<DatosTexto> {
  const salida: Partial<DatosTexto> = {}
  for (const clave of ['vertical', 'subrayado', 'tachado'] as const) {
    if (t[clave] !== undefined) salida[clave] = logico(t[clave], `«${clave}» de un texto`)
  }
  if (t.alineacion !== undefined) {
    if (t.alineacion !== 'izquierda' && t.alineacion !== 'centro' && t.alineacion !== 'derecha' && t.alineacion !== 'justificada') {
      throw danado('la alineación de un texto no es válida')
    }
    salida.alineacion = t.alineacion
  }
  if (t.interlineado !== undefined) salida.interlineado = entero(t.interlineado, 1, 4000, 'el interlineado de un texto')
  if (t.espaciado !== undefined) salida.espaciado = entero(t.espaciado, -200, 1000, 'el espaciado de un texto')
  if (t.escalaH !== undefined) salida.escalaH = entero(t.escalaH, 10, 500, 'la escala de un texto')
  if (t.caja !== undefined) {
    const c = objeto(t.caja, 'la caja de un texto')
    salida.caja = { ancho: entero(c.ancho, 1, LADO_IMAGEN, 'la caja de un texto'), alto: entero(c.alto, 1, LADO_IMAGEN, 'la caja de un texto') }
  }
  return salida
}

function leerTexto(v: unknown, version: number): DatosTexto {
  const t = objeto(v, 'un texto de capa')
  const color = cadena(t.color, 7, 'el color de un texto')
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw danado('el color de un texto no es válido')
  return {
    contenido: cadena(t.contenido, 100_000, 'el contenido de un texto'),
    fuente: cadena(t.fuente, 200, 'la fuente de un texto'),
    tamano: entero(t.tamano, 1, 1000, 'el tamaño de un texto'),
    color,
    negrita: logico(t.negrita, 'la negrita'),
    cursiva: logico(t.cursiva, 'la cursiva'),
    ...(version > 3 && leerParrafo(t)),
  }
}

/** Lo propio de la versión 2. */
function leerEstructura(c: Record<string, unknown>, i: number, total: number): Partial<CapaLeida> {
  const n = `la capa ${i + 1}`
  const salida: Record<string, unknown> = {}
  if (c.tipo !== undefined) {
    if (c.tipo !== 'grupo' && c.tipo !== 'ajuste') throw danado(`el tipo de ${n} es desconocido`)
    salida.tipo = c.tipo
    if (c.estilos !== undefined || c.texto !== undefined) throw danado(`${n} no puede tener texto ni estilos`)
  }
  if (c.padre !== undefined) {
    // Un grupo va siempre después de su contenido: así no puede haber ciclos.
    if (!Number.isInteger(c.padre) || (c.padre as number) < 0 || (c.padre as number) >= total) throw danado(`${n} pertenece a un grupo que no existe`)
    if ((c.padre as number) <= i) throw danado(`${n} forma un ciclo o está fuera de su grupo`)
    salida.padre = c.padre
  }
  if (c.tipo === 'grupo') {
    salida.pasar = logico(c.pasar, `el modo de paso de ${n}`)
    if (c.plegado !== undefined) salida.plegado = logico(c.plegado, `el plegado de ${n}`)
  }
  if (c.tipo === 'ajuste') {
    const ajuste = leerAjuste(c.ajuste)
    if (!ajuste) throw danado(`los parámetros del ajuste de ${n} no son válidos`)
    salida.ajuste = ajuste
  } else if (c.ajuste !== undefined) throw danado(`${n} no es una capa de ajuste`)
  if (c.estilos !== undefined) {
    const estilos = leerEstilos(c.estilos)
    if (!estilos) throw danado(`los estilos de ${n} no son válidos`)
    salida.estilos = estilos
  }
  return salida
}

/** Cada grupo existe, contiene lo que dice, en orden, y sin pasar de los niveles admitidos. */
function comprobarGrupos(capas: CapaLeida[]): void {
  const falsas = capas.map((c, i) => ({ id: `${i}`, tipo: c.tipo, ...(c.padre !== undefined && { padre: `${c.padre}` }) }) as unknown as Capa)
  const niveles: number[] = new Array(capas.length).fill(0)
  for (let i = capas.length - 1; i >= 0; i--) {
    const padre = capas[i].padre
    if (padre === undefined) continue
    if (capas[padre].tipo !== 'grupo') throw danado(`la capa ${i + 1} pertenece a un grupo que no existe`)
    niveles[i] = niveles[padre] + 1
  }
  if (capas.some((c, i) => c.tipo === 'grupo' && niveles[i] + 1 > MAX_PROFUNDIDAD)) {
    throw danado(`hay más de ${MAX_PROFUNDIDAD} grupos anidados`)
  }
  if (aLista(arbol(falsas)).some((c, i) => c.id !== `${i}`)) throw danado('el contenido de un grupo está desordenado')
}

function leerCapa(v: unknown, i: number, total: number, version: number): CapaLeida {
  const n = `la capa ${i + 1}`
  const c = objeto(v, n)
  if (typeof c.opacidad !== 'number' || !(c.opacidad >= 0 && c.opacidad <= 1)) throw danado(`la opacidad de ${n} está fuera de rango`)
  if (!esModo(c.modo)) throw danado(`el modo de fusión de ${n} es desconocido`)
  let mascara: MascaraLeida | undefined
  if (c.mascara !== undefined) {
    const m = objeto(c.mascara, `la máscara de ${n}`)
    if (m.fondo !== 0 && m.fondo !== 255) throw danado(`el fondo de la máscara de ${n} no es válido`)
    mascara = {
      x: entero(m.x, -POSICION, POSICION, `la posición de la máscara de ${n}`),
      y: entero(m.y, -POSICION, POSICION, `la posición de la máscara de ${n}`),
      activa: logico(m.activa, `el estado de la máscara de ${n}`),
      fondo: m.fondo,
      imagen: leerImagenPng(m.imagen, `la máscara de ${n}`),
    }
  }
  return {
    nombre: cadena(c.nombre, 10_000, `el nombre de ${n}`),
    x: entero(c.x, -POSICION, POSICION, `la posición de ${n}`),
    y: entero(c.y, -POSICION, POSICION, `la posición de ${n}`),
    visible: logico(c.visible, `la visibilidad de ${n}`),
    opacidad: c.opacidad,
    bloqueada: logico(c.bloqueada, `el bloqueo de ${n}`),
    modo: c.modo,
    ...(version > 1 && leerEstructura(c, i, total)),
    ...((version === 1 || c.tipo === undefined) && { imagen: leerImagenPng(c.imagen, `la imagen de ${n}`) }),
    ...(c.texto !== undefined && { texto: leerTexto(c.texto, version) }),
    ...(version > 4 && leerVectores(c, n)),
    ...(mascara && { mascara }),
  }
}

/** Lo propio de la versión 3. */
function leerExtras(p: Record<string, unknown>, ancho: number, alto: number): Pick<ProyectoLeido, 'selecciones' | 'guias'> {
  const salida: Pick<ProyectoLeido, 'selecciones' | 'guias'> = {}
  if (p.selecciones !== undefined) {
    if (!Array.isArray(p.selecciones) || p.selecciones.length > MAX_SELECCIONES) throw danado('las selecciones guardadas no son válidas')
    salida.selecciones = p.selecciones.map((v, i) => {
      const s = objeto(v, `la selección ${i + 1}`)
      const imagen = leerImagenPng(s.imagen, `la selección ${i + 1}`)
      if (imagen.ancho !== ancho || imagen.alto !== alto) throw danado(`la selección ${i + 1} no mide lo que el lienzo`)
      return { nombre: cadena(s.nombre, 200, `el nombre de la selección ${i + 1}`), imagen }
    })
  }
  if (p.guias !== undefined) {
    if (!Array.isArray(p.guias) || p.guias.length > MAX_GUIAS) throw danado('las guías no son válidas')
    salida.guias = p.guias.map((v, i) => {
      const g = objeto(v, `la guía ${i + 1}`)
      if (g.eje !== 'v' && g.eje !== 'h') throw danado(`el eje de la guía ${i + 1} no es válido`)
      return { eje: g.eje, posicion: entero(g.posicion, -POSICION, POSICION, `la posición de la guía ${i + 1}`) }
    })
  }
  return salida
}

const colorHex = (v: unknown, que: string) => {
  const c = cadena(v, 7, que)
  if (!/^#[0-9a-f]{6}$/i.test(c)) throw danado(`${que} no es válido`)
  return c
}
function entre<T extends string>(v: unknown, valores: readonly T[], que: string): T {
  if (!valores.includes(v as T)) throw danado(`${que} no es válido`)
  return v as T
}
function numero(v: unknown, min: number, max: number, que: string): number {
  if (typeof v !== 'number' || !(v >= min && v <= max)) throw danado(`${que} está fuera de rango`)
  return v
}
function trazadoValido(v: unknown, que: string): Trazado {
  const t = leerTrazado(v)
  if (!t) throw danado(`${que} no es válido`)
  return t
}

function leerRelleno(v: unknown, n: string): RellenoLeido {
  const r = objeto(v, `el relleno de ${n}`)
  const tipo = entre(r.tipo, ['ninguno', 'color', 'degradado', 'motivo'] as const, `el relleno de ${n}`)
  if (tipo === 'ninguno') return { tipo }
  if (tipo === 'color') return { tipo, color: colorHex(r.color, `el color de ${n}`) }
  if (tipo === 'motivo') return { tipo, nombre: cadena(r.nombre, 200, `el motivo de ${n}`), imagen: leerImagenPng(r.imagen, `el motivo de ${n}`) }
  const d = objeto(r.degradado, `el degradado de ${n}`)
  const paradas = <T>(lista: unknown, leer: (p: Record<string, unknown>) => T): T[] => {
    if (!Array.isArray(lista) || lista.length < 2 || lista.length > 20) throw danado(`el degradado de ${n} no es válido`)
    return lista.map((p) => leer(objeto(p, `una parada de ${n}`)))
  }
  return {
    tipo,
    forma: entre(r.forma, ['lineal', 'radial', 'angular', 'reflejado'] as const, `la forma del degradado de ${n}`),
    angulo: numero(r.angulo, -360, 360, `el ángulo del degradado de ${n}`),
    degradado: {
      nombre: cadena(d.nombre, 200, `el degradado de ${n}`),
      colores: paradas(d.colores, (p) => ({ pos: numero(p.pos, 0, 1, 'una parada'), color: colorHex(p.color, `un color de ${n}`) })),
      opacidades: paradas(d.opacidades, (p) => ({ pos: numero(p.pos, 0, 1, 'una parada'), alfa: numero(p.alfa, 0, 1, 'una opacidad') })),
    },
  }
}

function leerContorno(v: unknown, n: string): Contorno | null {
  if (v === null) return null
  const c = objeto(v, `el contorno de ${n}`)
  return {
    color: colorHex(c.color, `el color del contorno de ${n}`),
    grosor: numero(c.grosor, 0.1, 1000, `el grosor del contorno de ${n}`),
    posicion: entre(c.posicion, ['interior', 'centro', 'exterior'] as const, `la posición del contorno de ${n}`),
    guiones: entre(c.guiones, ['continuo', 'guiones', 'puntos'] as const, `los guiones de ${n}`),
    remate: entre(c.remate, ['butt', 'round', 'square'] as const, `el remate de ${n}`),
    union: entre(c.union, ['miter', 'round', 'bevel'] as const, `la unión de ${n}`),
  }
}

/** Lo propio de la versión 5 en una capa. */
function leerVectores(c: Record<string, unknown>, n: string): Pick<CapaLeida, 'forma' | 'mascaraVectorial' | 'recorte'> {
  const salida: { -readonly [K in 'forma' | 'mascaraVectorial' | 'recorte']?: CapaLeida[K] } = {}
  if (c.recorte !== undefined) {
    if (c.tipo === 'grupo') throw danado(`${n} no puede ser una máscara de recorte`)
    if (logico(c.recorte, `el recorte de ${n}`)) salida.recorte = true
  }
  if (c.forma === undefined && c.mascaraVectorial === undefined) return salida
  if (c.tipo !== undefined) throw danado(`${n} no puede tener datos vectoriales`)
  if (c.forma !== undefined) {
    const f = objeto(c.forma, `la forma de ${n}`)
    if (c.texto !== undefined) throw danado(`${n} no puede ser texto y forma a la vez`)
    const figura = f.figura === undefined ? null : leerFigura(f.figura)
    if (f.figura !== undefined && !figura) throw danado(`la figura de ${n} no es válida`)
    salida.forma = {
      trazado: trazadoValido(f.trazado, `el trazado de ${n}`),
      relleno: leerRelleno(f.relleno, n),
      contorno: leerContorno(f.contorno, n),
      ...(figura && { figura }),
    }
  }
  if (c.mascaraVectorial !== undefined) {
    const m = objeto(c.mascaraVectorial, `la máscara vectorial de ${n}`)
    salida.mascaraVectorial = { trazado: trazadoValido(m.trazado, `la máscara vectorial de ${n}`), activa: logico(m.activa, `la máscara vectorial de ${n}`) }
  }
  return salida
}

function leerTrazados(v: unknown): Omit<TrazadoGuardado, 'id'>[] {
  if (!Array.isArray(v) || v.length > MAX_TRAZADOS) throw danado('los trazados no son válidos')
  return v.map((x, i) => {
    const t = objeto(x, `el trazado ${i + 1}`)
    return {
      nombre: cadena(t.nombre, 200, `el nombre del trazado ${i + 1}`),
      trazado: trazadoValido(t.trazado, `el trazado ${i + 1}`),
      ...(t.enUso === true && { enUso: true }),
    }
  })
}

/** Valida el archivo entero antes de que se use nada de él. */
export function validarProyecto(texto: string): ProyectoLeido {
  let dato: unknown
  try {
    dato = JSON.parse(texto)
  } catch {
    throw new ErrorProyecto('El archivo no es un proyecto válido: está incompleto o no es JSON.')
  }
  const p = objeto(dato, 'el archivo')
  if (p.formato !== FORMATO_PROYECTO) throw new ErrorProyecto('El archivo no es un proyecto de LarpToshop.')
  if (typeof p.version === 'number' && p.version > VERSION_PROYECTO) {
    throw new ErrorProyecto(`El proyecto se guardó con una versión más nueva de LarpToshop (formato ${p.version}). Actualiza la aplicación para abrirlo.`)
  }
  if (p.version !== 1 && p.version !== 2 && p.version !== 3 && p.version !== 4 && p.version !== VERSION_PROYECTO) throw danado('no indica una versión de formato conocida')
  const ancho = entero(p.ancho, 1, LADO_IMAGEN, 'el ancho'), alto = entero(p.alto, 1, LADO_IMAGEN, 'el alto')
  const medidas = errorDeMedidas(ancho, alto)
  if (medidas) throw new ErrorProyecto(medidas)
  if (!Array.isArray(p.capas) || p.capas.length < 1 || p.capas.length > MAX_CAPAS) {
    throw danado(`debe tener entre 1 y ${MAX_CAPAS} capas`)
  }
  const version = p.version, total = p.capas.length
  const capas = p.capas.map((c, i) => leerCapa(c, i, total, version))
  comprobarGrupos(capas)
  const pixeles = capas.reduce((n, c) =>
    n + (c.imagen ? c.imagen.ancho * c.imagen.alto : 0) + (c.mascara ? c.mascara.imagen.ancho * c.mascara.imagen.alto : 0), 0)
  if (pixeles > PIXELES_PROYECTO) throw new ErrorProyecto('El proyecto es demasiado grande para abrirlo.')
  return {
    ancho, alto, activa: entero(p.activa, 0, capas.length - 1, 'la capa activa'), capas,
    ...(version > 2 && leerExtras(p, ancho, alto)),
    ...(version > 4 && p.trazados !== undefined && { trazados: leerTrazados(p.trazados) }),
  }
}

/** Convierte lo validado en un documento; `decodificar` crea el lienzo de cada PNG. */
export async function construirDocumento(
  p: ProyectoLeido, decodificar: (imagen: ImagenPng, esMascara: boolean) => Promise<HTMLCanvasElement>,
  alfa: (l: HTMLCanvasElement) => Uint8Array = alfaDe,
  vectorial: typeof mascaraVectorial = mascaraVectorial,
): Promise<Documento> {
  const capas: Capa[] = []
  const ids = p.capas.map(() => nuevoId())
  for (const [i, { imagen, mascara, padre, forma, mascaraVectorial: vector, ...resto }] of p.capas.entries()) {
    const lienzo = imagen ? await decodificar(imagen, false) : lienzoVacio()
    let m: Mascara | undefined
    if (mascara) {
      const { imagen: png, ...datos } = mascara
      m = { ...datos, lienzo: await decodificar(png, true) }
    }
    let datos: DatosForma | undefined
    if (forma) {
      const r = forma.relleno
      datos = { ...forma, relleno: r.tipo === 'motivo' ? { tipo: 'motivo', nombre: r.nombre, lienzo: await decodificar(r.imagen, false) } : r }
    }
    capas.push({
      ...resto, id: ids[i], lienzo, ...(padre !== undefined && { padre: ids[padre] }), ...(m && { mascara: m }),
      ...(datos && { forma: datos }), ...(vector && { mascaraVectorial: vectorial(vector.trazado, vector.activa) }),
    })
  }
  const selecciones = []
  for (const s of p.selecciones ?? []) {
    const seleccion = crearSeleccion(p.ancho, p.alto, alfa(await decodificar(s.imagen, false)))
    if (seleccion) selecciones.push({ nombre: s.nombre, seleccion })
  }
  return {
    ancho: p.ancho, alto: p.alto, capas, activaId: capas[p.activa].id,
    ...(selecciones.length && { selecciones }),
    ...(p.guias?.length && { guias: p.guias }),
    ...(p.trazados?.length && { trazados: p.trazados.map((t) => ({ ...t, id: nuevoId() })) }),
  }
}

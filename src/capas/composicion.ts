// Composición: la única forma de convertir un documento en píxeles. La usan la vista,
// la exportación, el cuentagotas, «todas las capas», combinar y rasterizar.
//
// Orden: los grupos aislados se componen aparte; los de «Pasar a través» pintan
// directamente sobre lo de debajo; los ajustes modifican lo ya pintado en su nivel.
// Todo se puede recalcular por zonas: ningún paso depende de píxeles fuera de ellas
// (los estilos miran un margen alrededor de su propia capa).
import { contexto, crearLienzo, PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { MODOS, type ModoFusion } from './modos.ts'
import { arbol, subarbol, type Nodo } from './arbol.ts'
import { ajusteNeutro, aplicarAjuste, mezclarPorOpacidad } from './ajustes.ts'
import { aplicarEstilos, limitesConEstilos, margenDeEstilos, tieneEstilos } from './estilos.ts'
import { cambiosDesde, versionDe } from './cambios.ts'
import type { Capa, Documento, Mascara, Rect } from '../nucleo/tipos.ts'

type Ctx = CanvasRenderingContext2D

/** Dónde se pinta: `ox`, `oy` es el punto del documento que cae en la esquina del lienzo. */
interface Superficie { g: Ctx; ox: number; oy: number }

// ---- Lienzos auxiliares ----
const libres: HTMLCanvasElement[] = []
const PIXELES_GUARDADOS = 4_000_000

/** Un lienzo vacío de al menos esas medidas, recortado a ellas. Hay que soltarlo. */
function tomar(ancho: number, alto: number): Ctx {
  const l = libres.pop() ?? crearLienzo(ancho, alto)
  if (l.width < ancho) l.width = ancho
  if (l.height < alto) l.height = alto
  const g = contexto(l, true)
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, ancho, alto)
  g.beginPath()
  g.rect(0, 0, ancho, alto)
  g.clip()
  return g
}

function soltar(g: Ctx): void {
  g.restore()
  if (g.canvas.width * g.canvas.height <= PIXELES_GUARDADOS && libres.length < 12) libres.push(g.canvas)
}


const pegar = (s: Superficie, a: Ctx, z: Rect): void =>
  s.g.drawImage(a.canvas, 0, 0, z.ancho, z.alto, z.x - s.ox, z.y - s.oy, z.ancho, z.alto)

const leer = (s: Superficie, z: Rect): ImageData => s.g.getImageData(z.x - s.ox, z.y - s.oy, z.ancho, z.alto)

const imagen = (datos: Uint8ClampedArray, ancho: number, alto: number) =>
  new ImageData(datos as Uint8ClampedArray<ArrayBuffer>, ancho, alto)

// ---- Píxeles y máscaras ----

/** Los píxeles de la capa (y los que flotan sobre ella) en un contexto cuyo origen es la esquina de `z`. */
function dibujarPixeles(g: Ctx, capa: Capa, z: Rect): void {
  g.drawImage(capa.lienzo, capa.x - z.x, capa.y - z.y)
  const f = capa.flotante
  if (!f) return
  const [a, b, c, d, e, ff] = f.matriz
  g.save()
  g.imageSmoothingQuality = 'high'
  g.setTransform(a, b, c, d, e - z.x, ff - z.y)
  g.drawImage(f.lienzo, f.x, f.y)
  g.restore()
}

/** Recorta por la máscara lo que hay en `g`, cuyo origen es la esquina de `z`. */
function recortarConMascara(g: Ctx, m: Mascara, z: Rect): void {
  const cubre = m.x <= z.x && m.y <= z.y && m.x + m.lienzo.width >= z.x + z.ancho && m.y + m.lienzo.height >= z.y + z.alto
  let fuente = m.lienzo, x = m.x - z.x, y = m.y - z.y
  let t: Ctx | null = null
  // Con fondo blanco y la máscara sin cubrir la zona, lo de fuera debe seguir viéndose.
  if (m.matriz || (m.fondo && !cubre)) {
    t = tomar(z.ancho, z.alto)
    t.save()
    if (m.fondo) {
      t.fillStyle = '#ffffff'
      t.fillRect(0, 0, z.ancho, z.alto)
    }
    const [a, b, c, d, e, f] = m.matriz ?? [1, 0, 0, 1, 0, 0]
    t.imageSmoothingQuality = 'high'
    t.setTransform(a, b, c, d, e - z.x, f - z.y)
    t.clearRect(m.x, m.y, m.lienzo.width, m.lienzo.height)
    // Sumar sobre el hueco evita costuras en los bordes suavizados.
    t.globalCompositeOperation = 'lighter'
    t.drawImage(m.lienzo, m.x, m.y)
    t.restore()
    fuente = t.canvas
    x = y = 0
  }
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(fuente, x, y)
  g.globalCompositeOperation = 'source-over'
  if (t) soltar(t)
}

/** Valor (0–255) de la máscara en cada píxel de la zona. */
function valoresDeMascara(m: Mascara, z: Rect): Uint8Array {
  const a = tomar(z.ancho, z.alto)
  a.fillStyle = '#ffffff'
  a.fillRect(0, 0, z.ancho, z.alto)
  recortarConMascara(a, m, z)
  const datos = a.getImageData(0, 0, z.ancho, z.alto).data
  soltar(a)
  const salida = new Uint8Array(z.ancho * z.alto)
  for (let i = 0; i < salida.length; i++) salida[i] = datos[i * 4 + 3]
  return salida
}

/** La capa ya enmascarada en un contexto con origen en la esquina de `z`. */
function dibujarContenido(g: Ctx, capa: Capa, z: Rect): void {
  dibujarPixeles(g, capa, z)
  if (capa.mascara?.activa) recortarConMascara(g, capa.mascara, z)
  if (capa.mascaraVectorial?.activa) recortarConMascara(g, capa.mascaraVectorial.raster, z)
}

// ---- Estilos ----
const TESELA_GRANDE = 1024

/** Pinta en `destino` (origen en la esquina de `r`) la capa con sus estilos, solo en `r`. */
function pintarEstilos(destino: Ctx, capa: Capa, r: Rect, dx = 0, dy = 0): void {
  const estilos = capa.estilos!
  const m = margenDeEstilos(estilos)
  // Por teselas, para no reservar de golpe la memoria de una imagen enorme.
  for (let y = r.y; y < r.y + r.alto; y += TESELA_GRANDE) {
    for (let x = r.x; x < r.x + r.ancho; x += TESELA_GRANDE) {
      const ancho = Math.min(TESELA_GRANDE, r.x + r.ancho - x), alto = Math.min(TESELA_GRANDE, r.y + r.alto - y)
      const ventana = { x: x - m, y: y - m, ancho: ancho + m * 2, alto: alto + m * 2 }
      const a = tomar(ventana.ancho, ventana.alto)
      dibujarContenido(a, capa, ventana)
      const datos = a.getImageData(0, 0, ventana.ancho, ventana.alto).data
      soltar(a)
      const salida = aplicarEstilos(datos, ventana.ancho, ventana.alto, { x: m, y: m, ancho, alto }, estilos)
      destino.putImageData(imagen(salida, ancho, alto), x - r.x + dx, y - r.y + dy)
    }
  }
}

interface Entrada {
  clave: unknown[]
  version: number
  versionMascara: number
  lienzo: HTMLCanvasElement
  hechas: Set<number>
}

const TESELA = 256

/** Las teselas de `z` (en un lienzo de ancho × alto) que faltan, como un rectángulo. */
function pendientes(hechas: Set<number>, ancho: number, alto: number, z: Rect): Rect | null {
  const x0 = Math.max(0, Math.floor(z.x / TESELA)), y0 = Math.max(0, Math.floor(z.y / TESELA))
  const x1 = Math.floor((Math.min(ancho, z.x + z.ancho) - 1) / TESELA), y1 = Math.floor((Math.min(alto, z.y + z.alto) - 1) / TESELA)
  let falta: Rect | null = null
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (hechas.has(ty * 65536 + tx)) continue
      const t = { x: tx * TESELA, y: ty * TESELA, ancho: TESELA, alto: TESELA }
      falta = falta ? unirRect(falta, t) : t
    }
  }
  if (!falta) return null
  for (let y = falta.y; y < falta.y + falta.alto; y += TESELA) {
    for (let x = falta.x; x < falta.x + falta.ancho; x += TESELA) hechas.add((y / TESELA) * 65536 + x / TESELA)
  }
  return { x: falta.x, y: falta.y, ancho: Math.min(falta.ancho, ancho - falta.x), alto: Math.min(falta.alto, alto - falta.y) }
}

function cortar(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
  const ancho = Math.min(a.x + a.ancho, b.x + b.ancho) - x, alto = Math.min(a.y + a.alto, b.y + b.alto) - y
  return ancho > 0 && alto > 0 ? { x, y, ancho, alto } : null
}

/** Recuerda cada capa con estilos ya calculada; moverla no la recalcula. */
class CacheEstilos {
  private entradas = new Map<string, Entrada>()

  dibujar(s: Superficie, capa: Capa, z: Rect): void {
    const m = margenDeEstilos(capa.estilos)
    const ancho = capa.lienzo.width + m * 2, alto = capa.lienzo.height + m * 2
    if (ancho * alto > PIXELES_MAXIMOS) return dibujarEstilizada(s, capa, z)
    const k = capa.mascara
    const v = capa.mascaraVectorial
    const clave = [capa.lienzo, capa.estilos, k?.lienzo, k && k.x - capa.x, k && k.y - capa.y, k?.activa, k?.fondo, v?.activa, v?.raster.lienzo, v && v.raster.x - capa.x, v && v.raster.y - capa.y]
    let e = this.entradas.get(capa.id)
    if (!e || e.clave.some((v, i) => v !== clave[i])) {
      e = { clave, version: versionDe(capa.lienzo), versionMascara: k ? versionDe(k.lienzo) : 0, lienzo: crearLienzo(ancho, alto), hechas: new Set() }
      this.entradas.set(capa.id, e)
    }
    const g = contexto(e.lienzo)
    // En coordenadas del lienzo de la caché, cuyo origen está en (capa − margen).
    const ox = capa.x - m, oy = capa.y - m
    const rehacer = (r: Rect) => {
      const zona = cortar(r, { x: 0, y: 0, ancho, alto })
      if (zona) pintarEstilos(g, capa, { ...zona, x: zona.x + ox, y: zona.y + oy }, zona.x, zona.y)
    }
    const tocadas = cambiosDesde(capa.lienzo, e.version)
    const enMascara = k ? cambiosDesde(k.lienzo, e.versionMascara) : []
    e.version = versionDe(capa.lienzo)
    e.versionMascara = k ? versionDe(k.lienzo) : 0
    if (tocadas === 'todo' || enMascara === 'todo') e.hechas.clear()
    else {
      for (const r of tocadas) rehacer({ x: r.x, y: r.y, ancho: r.ancho + m * 2, alto: r.alto + m * 2 })
      for (const r of enMascara) rehacer({ x: r.x + k!.x - capa.x, y: r.y + k!.y - capa.y, ancho: r.ancho + m * 2, alto: r.alto + m * 2 })
    }
    const local = cortar({ ...z, x: z.x - ox, y: z.y - oy }, { x: 0, y: 0, ancho, alto })
    if (!local) return
    const falta = pendientes(e.hechas, ancho, alto, local)
    if (falta) rehacer(falta)
    s.g.drawImage(e.lienzo, local.x, local.y, local.ancho, local.alto, local.x + ox - s.ox, local.y + oy - s.oy, local.ancho, local.alto)
  }

  conservar(ids: Set<string>): void {
    for (const id of this.entradas.keys()) if (!ids.has(id)) this.entradas.delete(id)
  }
}

function dibujarEstilizada(s: Superficie, capa: Capa, z: Rect): void {
  const limites = limitesConEstilos({ x: capa.x, y: capa.y, ancho: capa.lienzo.width, alto: capa.lienzo.height }, capa.estilos)
  // Una capa que se está transformando puede pintar fuera de su rectángulo.
  const r = capa.flotante ? z : cortar(z, limites)
  if (!r) return
  const a = tomar(r.ancho, r.alto)
  pintarEstilos(a, capa, r)
  s.g.drawImage(a.canvas, 0, 0, r.ancho, r.alto, r.x - s.ox, r.y - s.oy, r.ancho, r.alto)
  soltar(a)
}

// ---- Capas ----

function dibujarCapa(s: Superficie, capa: Capa, z: Rect, cache?: CacheEstilos): void {
  const g = s.g
  g.globalAlpha = capa.opacidad
  g.globalCompositeOperation = MODOS[capa.modo].canvas
  if (tieneEstilos(capa.estilos)) {
    if (cache && !capa.flotante && !capa.mascara?.matriz && !capa.mascaraVectorial?.raster.matriz) cache.dibujar(s, capa, z)
    else dibujarEstilizada(s, capa, z)
  } else if (!capa.mascara?.activa && !capa.mascaraVectorial?.activa && !capa.flotante) g.drawImage(capa.lienzo, capa.x - s.ox, capa.y - s.oy)
  else {
    const a = tomar(z.ancho, z.alto)
    dibujarContenido(a, capa, z)
    pegar(s, a, z)
    soltar(a)
  }
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
}

/** Color fusionado de `arriba` sobre `base` conservando el alfa de `base`. */
function fusionar(base: ImageData, arriba: Uint8ClampedArray, modo: ModoFusion): Uint8ClampedArray {
  const { width, height, data } = base
  const opacos = (d: Uint8ClampedArray) => {
    const copia = new Uint8ClampedArray(d)
    for (let i = 3; i < copia.length; i += 4) copia[i] = 255
    const l = crearLienzo(width, height)
    contexto(l, true).putImageData(imagen(copia, width, height), 0, 0)
    return l
  }
  const g = contexto(opacos(data), true)
  g.globalCompositeOperation = MODOS[modo].canvas
  g.drawImage(opacos(arriba), 0, 0)
  const salida = g.getImageData(0, 0, width, height).data
  for (let i = 3; i < salida.length; i += 4) salida[i] = data[i]
  return salida
}

function dibujarAjuste(s: Superficie, capa: Capa, z: Rect): void {
  const ajuste = capa.ajuste!
  if (capa.modo === 'normal' && ajusteNeutro(ajuste)) return
  const antes = leer(s, z)
  let despues: Uint8ClampedArray = new Uint8ClampedArray(antes.data)
  aplicarAjuste(despues, z.ancho, z.alto, ajuste)
  if (capa.modo !== 'normal') despues = fusionar(antes, despues, capa.modo)
  const mascara = capa.mascara?.activa ? valoresDeMascara(capa.mascara, z) : undefined
  const salida = mezclarPorOpacidad(antes.data, despues, capa.opacidad, mascara)
  s.g.putImageData(imagen(salida, z.ancho, z.alto), z.x - s.ox, z.y - s.oy)
}

function dibujarGrupo(s: Superficie, { capa, hijos }: Nodo, z: Rect, cache?: CacheEstilos): void {
  const mascara = capa.mascara?.activa ? capa.mascara : undefined
  if (capa.pasar !== false) {
    if (capa.opacidad >= 1 && !mascara) return renderizar(s, hijos, z, cache)
    // Pasar a través con opacidad o máscara: se mezcla el antes con el después.
    const antes = leer(s, z).data
    renderizar(s, hijos, z, cache)
    const valores = mascara ? valoresDeMascara(mascara, z) : undefined
    const salida = mezclarPorOpacidad(antes, leer(s, z).data, capa.opacidad, valores)
    s.g.putImageData(imagen(salida, z.ancho, z.alto), z.x - s.ox, z.y - s.oy)
    return
  }
  const a = tomar(z.ancho, z.alto)
  renderizar({ g: a, ox: z.x, oy: z.y }, hijos, z, cache)
  if (mascara) recortarConMascara(a, mascara, z)
  s.g.globalAlpha = capa.opacidad
  s.g.globalCompositeOperation = MODOS[capa.modo].canvas
  pegar(s, a, z)
  s.g.globalAlpha = 1
  s.g.globalCompositeOperation = 'source-over'
  soltar(a)
}

/** Con modo de fusión, lo recortado se mezcla con el color de la base sin tocar su alfa. */
function fusionarRecortada(a: Ctx, capa: Capa, z: Rect): void {
  const t = tomar(z.ancho, z.alto)
  dibujarContenido(t, capa, z)
  const base = a.getImageData(0, 0, z.ancho, z.alto)
  const arriba = t.getImageData(0, 0, z.ancho, z.alto).data
  soltar(t)
  const mezcla = fusionar(base, arriba, capa.modo)
  const d = base.data
  for (let i = 0; i < d.length; i += 4) {
    const k = (arriba[i + 3] / 255) * capa.opacidad
    if (!k) continue
    for (let c = 0; c < 3; c++) d[i + c] += (mezcla[i + c] - d[i + c]) * k
  }
  a.putImageData(base, 0, 0)
}

/** Máscara de recorte: la base y lo que se recorta contra ella forman un conjunto. */
function dibujarRecorte(s: Superficie, base: Capa, recortadas: readonly Nodo[], z: Rect, cache?: CacheEstilos): void {
  const a = tomar(z.ancho, z.alto)
  const dentro = { g: a, ox: z.x, oy: z.y }
  dibujarCapa(dentro, { ...base, opacidad: 1, modo: 'normal' }, z, cache)
  // Con estilos, el recorte es la forma de la base, no lo que sus efectos sobresalen.
  let forma: Ctx | null = null
  if (tieneEstilos(base.estilos)) {
    forma = tomar(z.ancho, z.alto)
    dibujarContenido(forma, base, z)
  }
  for (const { capa } of recortadas) {
    if (!capa.visible || capa.opacidad <= 0) continue
    if (capa.tipo === 'ajuste') dibujarAjuste(dentro, capa, z)
    else if (capa.modo !== 'normal') fusionarRecortada(a, capa, z)
    else {
      const t = tomar(z.ancho, z.alto)
      dibujarCapa({ g: t, ox: z.x, oy: z.y }, { ...capa, opacidad: 1 }, z, cache)
      if (forma) {
        t.globalCompositeOperation = 'destination-in'
        t.drawImage(forma.canvas, 0, 0)
      }
      a.globalCompositeOperation = 'source-atop'
      a.globalAlpha = capa.opacidad
      a.drawImage(t.canvas, 0, 0, z.ancho, z.alto, 0, 0, z.ancho, z.alto)
      a.globalAlpha = 1
      a.globalCompositeOperation = 'source-over'
      soltar(t)
    }
  }
  if (forma) soltar(forma)
  s.g.globalAlpha = base.opacidad
  s.g.globalCompositeOperation = MODOS[base.modo].canvas
  pegar(s, a, z)
  s.g.globalAlpha = 1
  s.g.globalCompositeOperation = 'source-over'
  soltar(a)
}

function renderizar(s: Superficie, nodos: readonly Nodo[], z: Rect, cache?: CacheEstilos): void {
  for (let i = 0; i < nodos.length; i++) {
    const n = nodos[i]
    const c = n.capa
    let j = i + 1
    if (!c.tipo) while (j < nodos.length && nodos[j].capa.recorte) j++
    if (j > i + 1) {
      // Con la base oculta no se ve nada del conjunto.
      if (c.visible && c.opacidad > 0) dibujarRecorte(s, c, nodos.slice(i + 1, j), z, cache)
      i = j - 1
      continue
    }
    if (!c.visible || c.opacidad <= 0) continue
    if (c.tipo === 'grupo') dibujarGrupo(s, n, z, cache)
    else if (c.tipo === 'ajuste') dibujarAjuste(s, c, z)
    else dibujarCapa(s, c, z, cache)
  }
}

/** Verdadero si hay que leer lo ya pintado (ajustes o grupos que se mezclan). */
function requiereLectura(nodos: readonly Nodo[]): boolean {
  return nodos.some(({ capa, hijos }) => {
    if (!capa.visible || capa.opacidad <= 0) return false
    if (capa.tipo === 'ajuste' || capa.recorte) return true
    if (capa.tipo === 'grupo' && capa.pasar !== false && (capa.opacidad < 1 || capa.mascara?.activa)) return true
    return requiereLectura(hijos)
  })
}

function enteros(z: Rect): Rect {
  const x = Math.floor(z.x), y = Math.floor(z.y)
  return { x, y, ancho: Math.ceil(z.x + z.ancho) - x, alto: Math.ceil(z.y + z.alto) - y }
}

/** Pinta en `g` (en coordenadas del documento) la zona indicada. */
function enZona(g: Ctx, z: Rect, lectura: boolean, pintar: (s: Superficie) => void): void {
  if (!lectura) {
    g.save()
    g.beginPath()
    g.rect(z.x, z.y, z.ancho, z.alto)
    g.clip()
    g.clearRect(z.x, z.y, z.ancho, z.alto)
    pintar({ g, ox: 0, oy: 0 })
    g.restore()
    return
  }
  // Para poder leer lo pintado sin depender de la transformación de `g`, se compone aparte.
  const a = tomar(z.ancho, z.alto)
  pintar({ g: a, ox: z.x, oy: z.y })
  g.clearRect(z.x, z.y, z.ancho, z.alto)
  g.drawImage(a.canvas, 0, 0, z.ancho, z.alto, z.x, z.y, z.ancho, z.alto)
  soltar(a)
}

/** Dibuja el documento en un contexto en sus coordenadas; con zona, solo ese rectángulo. */
export function componer(g: Ctx, doc: Documento, zona?: Rect): void {
  const z = enteros(zona ?? { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto })
  const nodos = arbol(doc.capas)
  enZona(g, z, requiereLectura(nodos), (s) => renderizar(s, nodos, z))
}

// ---- Composición con cachés, para la vista ----

/** Composición de unas capas guardada por teselas; vale mientras no cambie ninguna. */
class CacheZonas {
  private lienzo: HTMLCanvasElement | null = null
  private clave: unknown[] = []
  private hechas = new Set<number>()

  obtener(doc: Documento, nodos: readonly Nodo[], z: Rect, estilos: CacheEstilos): HTMLCanvasElement {
    const clave: unknown[] = [doc.ancho, doc.alto]
    const anotar = (n: Nodo) => { clave.push(n.capa); n.hijos.forEach(anotar) }
    nodos.forEach(anotar)
    if (!this.lienzo || clave.length !== this.clave.length || clave.some((v, i) => v !== this.clave[i])) {
      this.clave = clave
      this.hechas.clear()
      if (this.lienzo?.width !== doc.ancho || this.lienzo.height !== doc.alto) this.lienzo = crearLienzo(doc.ancho, doc.alto)
    }
    const falta = pendientes(this.hechas, doc.ancho, doc.alto, z)
    if (falta) enZona(contexto(this.lienzo), falta, requiereLectura(nodos), (s) => renderizar(s, nodos, falta, estilos))
    return this.lienzo
  }

  soltar(): void {
    this.lienzo = null
    this.clave = []
  }
}

const costoso = (n: Nodo): boolean => !!n.capa.tipo || tieneEstilos(n.capa.estilos)

/**
 * Compone la vista guardando lo que hay por debajo y por encima de la capa que se
 * edita, para que al pintar solo se rehaga lo que cambia.
 */
export class Compositor {
  private bajo = new CacheZonas()
  private sobre = new CacheZonas()
  private estilos = new CacheEstilos()
  /** Se pueden apagar para comparar con la composición sin cachés. */
  usarCaches = true

  componer(g: Ctx, doc: Documento, zona?: Rect): void {
    const todo = { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto }
    // Un cambio en una capa con estilos se nota también a su alrededor.
    const m = Math.max(0, ...doc.capas.map((c) => margenDeEstilos(c.estilos)))
    const z = zona ? cortar(enteros({ x: zona.x - m, y: zona.y - m, ancho: zona.ancho + m * 2, alto: zona.alto + m * 2 }), todo) : todo
    if (!zona) this.estilos.conservar(new Set(doc.capas.map((c) => c.id)))
    if (!z) return
    if (!this.usarCaches) return componer(g, doc, z)

    const nodos = arbol(doc.capas)
    const contiene = (n: Nodo): boolean => n.capa.id === doc.activaId || n.hijos.some(contiene)
    let i = Math.max(0, nodos.findIndex(contiene)), j = i + 1
    // Un conjunto de recorte no se puede partir entre las cachés.
    while (i > 0 && nodos[i].capa.recorte) i--
    while (j < nodos.length && nodos[j].capa.recorte) j++
    const bajo = nodos.slice(0, i), sobre = nodos.slice(j)
    const conBajo = bajo.length >= 4 || bajo.some(costoso)
    // Lo de encima solo se puede juntar de antemano si es pura superposición normal.
    const conSobre = sobre.length >= 3 && sobre.every((n) => !n.capa.tipo && n.capa.modo === 'normal' && !n.capa.flotante)
    if (!conBajo) this.bajo.soltar()
    if (!conSobre) this.sobre.soltar()

    enZona(g, z, requiereLectura(nodos), (s) => {
      const copiar = (cache: CacheZonas, capas: readonly Nodo[]) => {
        const l = cache.obtener(doc, capas, z, this.estilos)
        s.g.drawImage(l, z.x, z.y, z.ancho, z.alto, z.x - s.ox, z.y - s.oy, z.ancho, z.alto)
      }
      if (conBajo) copiar(this.bajo, bajo)
      else renderizar(s, bajo, z, this.estilos)
      renderizar(s, nodos.slice(i, j), z, this.estilos)
      if (conSobre) copiar(this.sobre, sobre)
      else renderizar(s, sobre, z, this.estilos)
    })
  }
}

/** Los píxeles de la capa con su máscara aplicada (aunque esté desactivada). */
export function lienzoConMascara(capa: Capa, m: Mascara): HTMLCanvasElement {
  const lienzo = crearLienzo(capa.lienzo.width, capa.lienzo.height)
  dibujarContenido(contexto(lienzo), { ...capa, mascara: { ...m, activa: true }, mascaraVectorial: undefined }, { x: capa.x, y: capa.y, ancho: lienzo.width, alto: lienzo.height })
  return lienzo
}

export function aplanar(doc: Documento, fondo?: string): HTMLCanvasElement {
  const lienzo = crearLienzo(doc.ancho, doc.alto)
  const g = contexto(lienzo, true)
  componer(g, doc)
  if (fondo) {
    g.globalCompositeOperation = 'destination-over'
    g.fillStyle = fondo
    g.fillRect(0, 0, doc.ancho, doc.alto)
  }
  return lienzo
}

/** Compone solo las capas dadas en un lienzo que abarca `r` (puede salirse del documento). */
export function aplanarZona(doc: Documento, capas: readonly Capa[], r: Rect): HTMLCanvasElement {
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo)
  g.translate(-r.x, -r.y)
  componer(g, { ...doc, capas }, r)
  return lienzo
}

/**
 * Los píxeles propios de una capa sobre el documento, sin opacidad, modo, máscara ni
 * estilos; de un grupo, el conjunto de lo que contiene.
 */
export function aplanarCapa(doc: Documento, capa: Capa): HTMLCanvasElement {
  const limpia: Capa = {
    ...capa, padre: undefined, opacidad: 1, visible: true, modo: 'normal', mascara: undefined, estilos: undefined, mascaraVectorial: undefined, recorte: undefined,
  }
  const capas = capa.tipo === 'grupo'
    ? subarbol(doc.capas, capa.id).map((c) => (c.id === capa.id ? { ...limpia, pasar: false } : c))
    : [limpia]
  return aplanar({ ...doc, capas })
}

export interface LienzoEditable { lienzo: HTMLCanvasElement; x: number; y: number }

/** Copia de la capa ampliada para cubrir también todo el documento. */
export function copiaEditable(capa: Capa, doc: Documento): LienzoEditable | null {
  const r = unirRect(
    { x: capa.x, y: capa.y, ancho: capa.lienzo.width, alto: capa.lienzo.height },
    { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto },
  )
  if (r.ancho * r.alto > PIXELES_MAXIMOS * 2) return null
  const lienzo = crearLienzo(r.ancho, r.alto)
  contexto(lienzo).drawImage(capa.lienzo, capa.x - r.x, capa.y - r.y)
  return { lienzo, x: r.x, y: r.y }
}

// Motivos de relleno: unos generados por código y los que define la persona.
import { ruido } from '../pincel/puntas.ts'
import { contexto, crearLienzo } from './lienzo.ts'

export const LADO_MOTIVO = 512
export const MAX_MOTIVOS = 20
export const CLAVE_MOTIVOS = 'larptoshop.motivos'
const PREFIJO = 'data:image/png;base64,'

export interface Motivo { id: string; nombre: string; lienzo: HTMLCanvasElement }

type Color = readonly [number, number, number]
const oscuro: Color = [45, 62, 92], claro: Color = [214, 224, 240], medio: Color = [110, 138, 180]

interface Generado { id: string; nombre: string; lado: number; pixel(x: number, y: number): Color }

export const GENERADOS: readonly Generado[] = [
  { id: 'ajedrez', nombre: 'Ajedrez', lado: 32, pixel: (x, y) => ((x < 16) !== (y < 16) ? oscuro : claro) },
  { id: 'rayas', nombre: 'Rayas diagonales', lado: 24, pixel: (x, y) => ((x + y) % 24 < 12 ? medio : claro) },
  { id: 'puntos', nombre: 'Puntos', lado: 24, pixel: (x, y) => (Math.hypot(x - 11.5, y - 11.5) < 6 ? oscuro : claro) },
  {
    id: 'ladrillos', nombre: 'Ladrillos', lado: 48,
    pixel(x, y) {
      const fila = (y / 16) | 0
      if (y % 16 < 2 || (x + (fila % 2) * 12) % 24 < 2) return [203, 195, 184]
      const tono = ruido((x + (fila % 2) * 12) % 48 < 24 ? 0 : 1, fila, 9) * 30
      return [150 + tono, 72 + tono / 2, 56]
    },
  },
  { id: 'cuadricula', nombre: 'Cuadrícula', lado: 16, pixel: (x, y) => (x === 0 || y === 0 ? medio : [240, 244, 250]) },
  { id: 'grano', nombre: 'Grano', lado: 64, pixel: (x, y) => { const v = 90 + ruido(x, y, 11) * 120; return [v, v, v] } },
  { id: 'ondas', nombre: 'Ondas', lado: 32, pixel: (x, y) => ((((y + Math.round(Math.sin((x / 32) * Math.PI * 2) * 5)) % 16) + 16) % 16 < 6 ? oscuro : medio) },
  {
    id: 'tela', nombre: 'Tela', lado: 16,
    pixel(x, y) {
      const sobre = ((x >> 3) + (y >> 3)) % 2 === 0
      const v = 140 + Math.sin(((sobre ? x : y) % 8) / 8 * Math.PI) * 70
      return [v, v - 8, v - 24]
    },
  },
]

/** Coordenada dentro del motivo que corresponde a una posición cualquiera. */
export const envolver = (v: number, lado: number) => ((v % lado) + lado) % lado

const hechos = new Map<string, Motivo>()

function generar(g: Generado): Motivo {
  let m = hechos.get(g.id)
  if (m) return m
  const lienzo = crearLienzo(g.lado, g.lado)
  const imagen = new ImageData(g.lado, g.lado)
  for (let y = 0; y < g.lado; y++) {
    for (let x = 0; x < g.lado; x++) imagen.data.set([...g.pixel(x, y), 255], (y * g.lado + x) * 4)
  }
  contexto(lienzo).putImageData(imagen, 0, 0)
  m = { id: g.id, nombre: g.nombre, lienzo }
  hechos.set(g.id, m)
  return m
}

export const motivosGenerados = (): Motivo[] => GENERADOS.map(generar)

/** Lienzo de `ancho` × `alto` cubierto con el motivo, con su origen en (ox, oy). */
export function extender(motivo: HTMLCanvasElement, ancho: number, alto: number, ox = 0, oy = 0): HTMLCanvasElement {
  const lienzo = crearLienzo(ancho, alto)
  const g = contexto(lienzo)
  const patron = g.createPattern(motivo, 'repeat')!
  patron.setTransform({ e: envolver(ox, motivo.width), f: envolver(oy, motivo.height) })
  g.fillStyle = patron
  g.fillRect(0, 0, ancho, alto)
  return lienzo
}

/** Convierte la imagen en la forma de una máscara: blanco con el gris en el alfa. */
export function aValoresDeMascara(lienzo: HTMLCanvasElement): HTMLCanvasElement {
  const g = contexto(lienzo, true)
  const imagen = g.getImageData(0, 0, lienzo.width, lienzo.height)
  const d = imagen.data
  for (let i = 0; i < d.length; i += 4) {
    const gris = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    d[i + 3] = (gris * d[i + 3]) / 255
    d[i] = d[i + 1] = d[i + 2] = 255
  }
  g.putImageData(imagen, 0, 0)
  return lienzo
}

// ---- Los definidos se conservan en el navegador ----

export function guardarMotivos(propios: readonly Motivo[], almacen: Pick<Storage, 'setItem'>): boolean {
  try {
    almacen.setItem(CLAVE_MOTIVOS, JSON.stringify(propios.map((m) => ({ id: m.id, nombre: m.nombre, imagen: m.lienzo.toDataURL() }))))
    return true
  } catch {
    return false
  }
}

/** Lo guardado es entrada no fiable: solo PNG incrustados y con medidas razonables. */
export function leerMotivosGuardados(texto: string | null): { id: string; nombre: string; imagen: string }[] {
  if (!texto || texto.length > 8_000_000) return []
  try {
    const datos: unknown = JSON.parse(texto)
    if (!Array.isArray(datos)) return []
    return datos.slice(0, MAX_MOTIVOS).filter((m): m is { id: string; nombre: string; imagen: string } =>
      !!m && typeof m.id === 'string' && /^propio-\d+$/.test(m.id) && typeof m.nombre === 'string' && m.nombre.length <= 100
      && typeof m.imagen === 'string' && m.imagen.startsWith(PREFIJO))
  } catch {
    return []
  }
}

export async function cargarMotivos(almacen: Pick<Storage, 'getItem'>): Promise<Motivo[]> {
  let guardados: ReturnType<typeof leerMotivosGuardados> = []
  try {
    guardados = leerMotivosGuardados(almacen.getItem(CLAVE_MOTIVOS))
  } catch {
    return []
  }
  const salida: Motivo[] = []
  for (const { id, nombre, imagen } of guardados) {
    const img = new Image()
    img.src = imagen
    try {
      await img.decode()
    } catch {
      continue
    }
    if (img.width > LADO_MOTIVO || img.height > LADO_MOTIVO) continue
    const lienzo = crearLienzo(img.width, img.height)
    contexto(lienzo).drawImage(img, 0, 0)
    salida.push({ id, nombre, lienzo })
  }
  return salida
}

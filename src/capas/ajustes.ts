// Capas de ajuste: qué filtros pueden serlo, sus parámetros y cómo se aplican.
// Todo puro; reutiliza las funciones de src/filtros.
import { buscarFiltro } from '../filtros/indice.ts'
import { valoresIniciales, type Parametros } from '../filtros/tipos.ts'
import { mezclarConMascara } from '../filtros/proceso.ts'

export interface Ajuste {
  readonly filtro: string
  readonly parametros: Parametros
}

export const AJUSTES = ['brillo-contraste', 'tono-saturacion', 'niveles', 'curvas', 'invertir', 'grises', 'sepia'] as const

/** Los que tratan cada canal por separado: se resuelven con tres tablas de 256 entradas. */
const POR_TABLA = new Set(['brillo-contraste', 'niveles', 'curvas', 'invertir'])

export const nombreDeAjuste = (filtro: string) => buscarFiltro(filtro).nombre

export const ajusteNuevo = (filtro: string): Ajuste => ({ filtro, parametros: valoresIniciales(buscarFiltro(filtro)) })

type Tablas = readonly [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray]
const memoria = new WeakMap<Ajuste, Tablas>()

/** Las tablas salen de pasar una rampa de grises por el propio filtro. */
export function tablasDe(ajuste: Ajuste): Tablas {
  let t = memoria.get(ajuste)
  if (!t) {
    const rampa = new Uint8ClampedArray(256 * 4)
    for (let v = 0; v < 256; v++) rampa.set([v, v, v, 255], v * 4)
    const salida = buscarFiltro(ajuste.filtro).aplicar(rampa, 256, 1, ajuste.parametros)
    const canal = (c: number) => Uint8ClampedArray.from({ length: 256 }, (_, v) => salida[v * 4 + c])
    t = [canal(0), canal(1), canal(2)]
    memoria.set(ajuste, t)
  }
  return t
}

export const ajusteNeutro = (a: Ajuste) => buscarFiltro(a.filtro).neutro(a.parametros)

/** Modifica los datos en el sitio; el alfa no cambia. */
export function aplicarAjuste(datos: Uint8ClampedArray, ancho: number, alto: number, ajuste: Ajuste): void {
  if (ajusteNeutro(ajuste)) return
  if (!POR_TABLA.has(ajuste.filtro)) {
    datos.set(buscarFiltro(ajuste.filtro).aplicar(datos, ancho, alto, ajuste.parametros))
    return
  }
  const [r, g, b] = tablasDe(ajuste)
  for (let i = 0; i < datos.length; i += 4) {
    datos[i] = r[datos[i]]
    datos[i + 1] = g[datos[i + 1]]
    datos[i + 2] = b[datos[i + 2]]
  }
}

/**
 * Mezcla el resultado con lo que había según la opacidad y la máscara (su valor,
 * de 0 a 255, por píxel): antes × (1 − α) + después × α, en color premultiplicado.
 */
export function mezclarPorOpacidad(
  antes: Uint8ClampedArray, despues: Uint8ClampedArray, opacidad: number, mascara?: Uint8Array,
): Uint8ClampedArray {
  if (opacidad >= 1 && !mascara) return despues
  const alfa = new Uint8Array(antes.length / 4)
  for (let i = 0; i < alfa.length; i++) alfa[i] = Math.round((mascara ? mascara[i] : 255) * opacidad)
  return mezclarConMascara(antes, despues, alfa)
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const dentro = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max
const CANALES = ['rgb', 'r', 'g', 'b'] as const

/** Lee un ajuste de una fuente no fiable; devuelve null si algo no es válido. */
export function leerAjuste(v: unknown): Ajuste | null {
  if (!esObjeto(v) || typeof v.filtro !== 'string' || !(AJUSTES as readonly string[]).includes(v.filtro) || !esObjeto(v.parametros)) return null
  const p = v.parametros
  const salida: Parametros = {}
  for (const d of buscarFiltro(v.filtro).parametros) {
    const valor = p[d.clave]
    if (d.tipo === 'numero') {
      if (!dentro(valor, d.min, d.max)) return null
      salida[d.clave] = valor
      continue
    }
    if (!esObjeto(valor)) return null
    const canales: Record<string, unknown> = {}
    for (const canal of CANALES) {
      const c = valor[canal]
      if (d.tipo === 'niveles') {
        if (!esObjeto(c) || !dentro(c.negro, 0, 254) || !dentro(c.blanco, 1, 255) || c.negro >= c.blanco
          || !dentro(c.gamma, 0.1, 9.99) || !dentro(c.salidaNegro, 0, 255) || !dentro(c.salidaBlanco, 0, 255)) return null
        canales[canal] = { negro: c.negro, gamma: c.gamma, blanco: c.blanco, salidaNegro: c.salidaNegro, salidaBlanco: c.salidaBlanco }
      } else {
        if (!Array.isArray(c) || c.length < 2 || c.length > 32) return null
        let anterior = -1
        for (const punto of c) {
          if (!Array.isArray(punto) || punto.length !== 2 || !Number.isInteger(punto[0]) || !Number.isInteger(punto[1])
            || !dentro(punto[0], anterior + 1, 255) || !dentro(punto[1], 0, 255)) return null
          anterior = punto[0]
        }
        canales[canal] = c.map((punto) => [punto[0], punto[1]])
      }
    }
    salida[d.clave] = canales
  }
  return { filtro: v.filtro, parametros: salida }
}

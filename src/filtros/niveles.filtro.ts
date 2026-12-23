import { porTablas } from './color.ts'
import type { Filtro } from './tipos.ts'

export interface Nivel { negro: number; gamma: number; blanco: number; salidaNegro: number; salidaBlanco: number }
export type Canal = 'rgb' | 'r' | 'g' | 'b'
export type Niveles = Record<Canal, Nivel>

export const NIVEL_NEUTRO: Nivel = { negro: 0, gamma: 1, blanco: 255, salidaNegro: 0, salidaBlanco: 255 }

export function tablaDeNivel(n: Nivel): Uint8ClampedArray {
  const tabla = new Uint8ClampedArray(256)
  const rango = Math.max(1, n.blanco - n.negro)
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, (v - n.negro) / rango))
    tabla[v] = n.salidaNegro + t ** (1 / n.gamma) * (n.salidaBlanco - n.salidaNegro)
  }
  return tabla
}

const esNeutro = (n: Nivel) => (Object.keys(NIVEL_NEUTRO) as (keyof Nivel)[]).every((k) => n[k] === NIVEL_NEUTRO[k])

const filtro: Filtro = {
  id: 'niveles',
  nombre: 'Niveles',
  menu: 'Ajustes',
  orden: 3,
  parametros: [{ tipo: 'niveles', clave: 'niveles' }],
  iniciales: () => ({ niveles: { rgb: NIVEL_NEUTRO, r: NIVEL_NEUTRO, g: NIVEL_NEUTRO, b: NIVEL_NEUTRO } }),
  neutro: (p) => Object.values(p.niveles as Niveles).every(esNeutro),
  aplicar(datos, _ancho, _alto, p) {
    const n = p.niveles as Niveles
    const rgb = tablaDeNivel(n.rgb)
    // Primero el canal y después el conjunto RGB.
    const [r, g, b] = [n.r, n.g, n.b].map((canal) => tablaDeNivel(canal).map((v) => rgb[v]))
    return porTablas(datos, r, g, b)
  },
}

export default filtro

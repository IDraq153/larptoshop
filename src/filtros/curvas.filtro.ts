import { porTablas } from './color.ts'
import { tablaDeCurva, type PuntoCurva } from './interpolacion.ts'
import type { Filtro } from './tipos.ts'

export type Curvas = Record<'rgb' | 'r' | 'g' | 'b', readonly PuntoCurva[]>

export const CURVA_NEUTRA: readonly PuntoCurva[] = [[0, 0], [255, 255]]

const filtro: Filtro = {
  id: 'curvas',
  nombre: 'Curvas',
  menu: 'Ajustes',
  orden: 4,
  parametros: [{ tipo: 'curvas', clave: 'curvas' }],
  iniciales: () => ({ curvas: { rgb: CURVA_NEUTRA, r: CURVA_NEUTRA, g: CURVA_NEUTRA, b: CURVA_NEUTRA } }),
  neutro: (p) => Object.values(p.curvas as Curvas).every((c) => tablaDeCurva(c).every((v, i) => v === i)),
  aplicar(datos, _ancho, _alto, p) {
    const c = p.curvas as Curvas
    const rgb = tablaDeCurva(c.rgb)
    const [r, g, b] = [c.r, c.g, c.b].map((canal) => tablaDeCurva(canal).map((v) => rgb[v]))
    return porTablas(datos, r, g, b)
  },
}

export default filtro

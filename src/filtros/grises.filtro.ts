import { luminancia, porPixel } from './color.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'grises',
  nombre: 'Escala de grises',
  menu: 'Filtros',
  orden: 3,
  parametros: [{ tipo: 'numero', clave: 'intensidad', etiqueta: 'Intensidad', min: 0, max: 100, sufijo: '%', porDefecto: 100 }],
  neutro: (p) => !p.intensidad,
  aplicar: (datos, _ancho, _alto, p) => porPixel(datos, p.intensidad as number, (r, g, b) => {
    const l = luminancia(r, g, b)
    return [l, l, l]
  }),
}

export default filtro

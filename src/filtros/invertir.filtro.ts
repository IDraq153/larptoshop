import { porPixel } from './color.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'invertir',
  nombre: 'Invertir',
  menu: 'Filtros',
  orden: 5,
  parametros: [{ tipo: 'numero', clave: 'intensidad', etiqueta: 'Intensidad', min: 0, max: 100, sufijo: '%', porDefecto: 100 }],
  neutro: (p) => !p.intensidad,
  aplicar: (datos, _ancho, _alto, p) => porPixel(datos, p.intensidad as number, (r, g, b) => [255 - r, 255 - g, 255 - b]),
}

export default filtro

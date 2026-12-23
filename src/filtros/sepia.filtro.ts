import { porPixel } from './color.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'sepia',
  nombre: 'Sepia',
  menu: 'Filtros',
  orden: 4,
  parametros: [{ tipo: 'numero', clave: 'intensidad', etiqueta: 'Intensidad', min: 0, max: 100, sufijo: '%', porDefecto: 100 }],
  neutro: (p) => !p.intensidad,
  aplicar: (datos, _ancho, _alto, p) => porPixel(datos, p.intensidad as number, (r, g, b) => [
    0.393 * r + 0.769 * g + 0.189 * b,
    0.349 * r + 0.686 * g + 0.168 * b,
    0.272 * r + 0.534 * g + 0.131 * b,
  ]),
}

export default filtro

import { porTablas } from './color.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'brillo-contraste',
  nombre: 'Brillo y contraste',
  menu: 'Ajustes',
  orden: 1,
  parametros: [
    { tipo: 'numero', clave: 'brillo', etiqueta: 'Brillo', min: -100, max: 100, porDefecto: 0 },
    { tipo: 'numero', clave: 'contraste', etiqueta: 'Contraste', min: -100, max: 100, porDefecto: 0 },
  ],
  neutro: (p) => !p.brillo && !p.contraste,
  aplicar(datos, _ancho, _alto, p) {
    const brillo = (p.brillo as number) * 2.55
    const c = (p.contraste as number) * 2.55
    const factor = (259 * (c + 255)) / (255 * (259 - c))
    const tabla = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) tabla[v] = factor * (v + brillo - 128) + 128
    return porTablas(datos, tabla, tabla, tabla)
  },
}

export default filtro

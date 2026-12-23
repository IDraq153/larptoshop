import { desenfoqueGaussiano } from './gaussiano.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'desenfoque',
  nombre: 'Desenfoque gaussiano',
  menu: 'Filtros',
  orden: 1,
  parametros: [{ tipo: 'numero', clave: 'radio', etiqueta: 'Radio', min: 0, max: 100, paso: 0.5, sufijo: 'px', porDefecto: 4 }],
  neutro: (p) => !p.radio,
  expande: true,
  escalar: (p, f) => ({ radio: (p.radio as number) * f }),
  aplicar: (datos, ancho, alto, p) => desenfoqueGaussiano(datos, ancho, alto, p.radio as number),
}

export default filtro

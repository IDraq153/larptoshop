import { desenfoqueGaussiano } from './gaussiano.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'enfocar',
  nombre: 'Enfocar (máscara de enfoque)',
  menu: 'Filtros',
  orden: 2,
  parametros: [
    { tipo: 'numero', clave: 'cantidad', etiqueta: 'Cantidad', min: 0, max: 500, sufijo: '%', porDefecto: 100 },
    { tipo: 'numero', clave: 'radio', etiqueta: 'Radio', min: 0.5, max: 50, paso: 0.5, sufijo: 'px', porDefecto: 2 },
    { tipo: 'numero', clave: 'umbral', etiqueta: 'Umbral', min: 0, max: 255, porDefecto: 0 },
  ],
  neutro: (p) => !p.cantidad,
  escalar: (p, f) => ({ ...p, radio: (p.radio as number) * f }),
  aplicar(datos, ancho, alto, p) {
    const k = (p.cantidad as number) / 100
    const umbral = p.umbral as number
    if (!k) return new Uint8ClampedArray(datos)
    const borroso = desenfoqueGaussiano(datos, ancho, alto, p.radio as number)
    const salida = new Uint8ClampedArray(datos)
    for (let i = 0; i < datos.length; i += 4) {
      if (!datos[i + 3]) continue
      for (let c = i; c < i + 3; c++) {
        const dif = datos[c] - borroso[c]
        if (Math.abs(dif) >= umbral) salida[c] = datos[c] + k * dif
      }
    }
    return salida
  },
}

export default filtro

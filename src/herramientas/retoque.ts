// Retoque por pincel: aclarar, oscurecer, desenfocar y enfocar por zonas. El
// efecto se calcula por teselas, una sola vez por trazo y solo donde se pinta.
import { Droplet, Moon, Sun, Triangle } from 'lucide-react'
import { alfaAGris, grisAAlfa } from '../capas/mascara.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { desenfoqueGaussiano } from '../filtros/gaussiano.ts'
import { esponjar, type ModoEsponja } from '../retoque/esponja.ts'
import { IconoEsponja } from './iconos.ts'
import { porTablas } from '../filtros/color.ts'
import { tablaExposicion, type ModoExposicion, type Rango } from '../retoque/exposicion.ts'
import { casilla, opcionesPincel, opcionesPresion, porcentaje, suavizado } from '../pincel/opciones.ts'
import { crearSustitucion, herramientaDePincel } from './trazo.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { DefOpcion, Herramienta } from './tipos.ts'

const TESELA = 256

type Proceso = (datos: Uint8ClampedArray, ancho: number, alto: number) => Uint8ClampedArray
type Base = Pick<Herramienta, 'id' | 'nombre' | 'tecla' | 'icono' | 'ayuda'>

/** `margen`: vecinos que necesita el proceso alrededor de cada tesela. */
function retoque(base: Base, opciones: DefOpcion[], margen: number, crear: (editor: Editor) => Proceso, soloImagen = false): Herramienta {
  return herramientaDePincel(base, {
    opciones: [...opcionesPincel, ...opciones, suavizado, ...opcionesPresion.slice(0, 1)],
    lectura: true,
    flujoPropio: true,
    preparar(editor, t) {
      if (soloImagen && t.enMascara) {
        editor.avisar('Una máscara solo tiene grises: elige la miniatura de la capa.')
        return null
      }
      const proceso = crear(editor)
      const { width, height } = t.original
      const resultado = crearLienzo(width, height)
      const hechas = new Set<number>()
      const sustituir = crearSustitucion(t, resultado)
      const calcular = (tx: number, ty: number) => {
        const x = tx * TESELA, y = ty * TESELA
        const x0 = Math.max(0, x - margen), y0 = Math.max(0, y - margen)
        const ancho = Math.min(width, x + TESELA + margen) - x0
        const alto = Math.min(height, y + TESELA + margen) - y0
        const entrada = contexto(t.original, true).getImageData(x0, y0, ancho, alto).data
        // En una máscara se trabaja con su versión en gris.
        if (t.enMascara) alfaAGris(entrada)
        const salida = proceso(entrada, ancho, alto)
        if (t.enMascara) grisAAlfa(salida)
        contexto(resultado).putImageData(
          new ImageData(salida as Uint8ClampedArray<ArrayBuffer>, ancho, alto), x0, y0,
          x - x0, y - y0, Math.min(TESELA, width - x), Math.min(TESELA, height - y),
        )
      }
      return {
        mezclar(g, cobertura, r) {
          const desde = (v: number) => Math.max(0, Math.floor(v / TESELA))
          const hasta = (v: number, lado: number) => Math.floor((Math.min(lado, v) - 1) / TESELA)
          for (let ty = desde(r.y); ty <= hasta(r.y + r.alto, height); ty++) {
            for (let tx = desde(r.x); tx <= hasta(r.x + r.ancho, width); tx++) {
              const clave = ty * 65536 + tx
              if (hechas.has(clave)) continue
              hechas.add(clave)
              calcular(tx, ty)
            }
          }
          sustituir(g, cobertura, r)
        },
      }
    },
  })
}

const opcionesExposicion: DefOpcion[] = [
  { tipo: 'lista', clave: 'rango', etiqueta: 'Rango', porDefecto: 'medios', valores: [{ valor: 'sombras', nombre: 'Sombras' }, { valor: 'medios', nombre: 'Medios tonos' }, { valor: 'luces', nombre: 'Luces' }] },
  { tipo: 'numero', clave: 'exposicion', etiqueta: 'Exposición', min: 1, max: 100, sufijo: '%', porDefecto: 30 },
]

const exposicion = (base: Base, modo: ModoExposicion) =>
  retoque(base, opcionesExposicion, 0, (editor) => {
    const tabla = tablaExposicion(modo, editor.opcion<string>('rango', base.id) as Rango, editor.opcion<number>('exposicion', base.id))
    return (datos) => porTablas(datos, tabla, tabla, tabla)
  })

const opcionIntensidad: DefOpcion = { tipo: 'numero', clave: 'intensidad', etiqueta: 'Intensidad', min: 1, max: 100, sufijo: '%', porDefecto: 50 }

export const sobreexponer = exposicion({
  id: 'sobreexponer', nombre: 'Sobreexponer (aclarar)', tecla: 'O', icono: Sun,
  ayuda: 'Arrastra para aclarar el rango elegido. En una máscara aclara sus grises.',
}, 'aclarar')

export const subexponer = exposicion({
  id: 'subexponer', nombre: 'Subexponer (oscurecer)', tecla: 'O', icono: Moon,
  ayuda: 'Arrastra para oscurecer el rango elegido. En una máscara oscurece sus grises.',
}, 'oscurecer')

export const desenfocar = retoque({
  id: 'desenfocar', nombre: 'Desenfocar', tecla: '', icono: Droplet,
  ayuda: 'Arrastra para desenfocar. Cada trazo suaviza un poco más.',
}, [opcionIntensidad], 16, (editor) => {
  const sigma = 0.5 + (editor.opcion<number>('intensidad', 'desenfocar') / 100) * 4.5
  return (datos, ancho, alto) => desenfoqueGaussiano(datos, ancho, alto, sigma)
})

export const enfocar = retoque({
  id: 'enfocar', nombre: 'Enfocar', tecla: '', icono: Triangle,
  ayuda: 'Arrastra para realzar el detalle. Cada trazo enfoca un poco más.',
}, [opcionIntensidad], 8, (editor) => {
  const cantidad = (editor.opcion<number>('intensidad', 'enfocar') / 100) * 2
  return (datos, ancho, alto) => {
    const borroso = desenfoqueGaussiano(datos, ancho, alto, 1.5)
    const salida = new Uint8ClampedArray(datos)
    for (let i = 0; i < datos.length; i += 4) {
      for (let c = i; c < i + 3; c++) salida[c] = datos[c] + cantidad * (datos[c] - borroso[c])
    }
    return salida
  }
})

export const esponja = retoque({
  id: 'esponja', nombre: 'Esponja', tecla: 'O', icono: IconoEsponja,
  ayuda: 'Arrastra para saturar o desaturar. Cada trazo aplica un poco más.',
}, [
  { tipo: 'lista', clave: 'efecto', etiqueta: 'Modo', porDefecto: 'desaturar', valores: [{ valor: 'desaturar', nombre: 'Desaturar' }, { valor: 'saturar', nombre: 'Saturar' }] },
  porcentaje('flujo', 'Flujo', 50),
  casilla('natural', 'Intensidad natural', true),
], 0, (editor) => {
  const modo = editor.opcion<string>('efecto', 'esponja') as ModoEsponja
  const f = editor.opcion<number>('flujo', 'esponja')
  const natural = editor.opcion<boolean>('natural', 'esponja')
  return (datos) => esponjar(datos, modo, f, natural)
}, true)

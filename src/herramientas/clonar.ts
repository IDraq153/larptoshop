// Tampón de clonar y pincel corrector: pintan con píxeles de otra zona, tomados de
// una copia fija hecha al empezar el trazo (no se realimentan).
import { Bandage, Stamp } from 'lucide-react'
import { aplanar } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { corregir } from '../retoque/corregir.ts'
import { opcionModoPincel, opcionesPresion, opcionesPincel, opacidad, flujo, suavizado } from '../pincel/opciones.ts'
import { crearSustitucion, herramientaDePincel, pintarFuente, type Efecto } from './trazo.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto, Vista } from '../nucleo/tipos.ts'
import type { DefOpcion, Herramienta } from './tipos.ts'

const opciones: DefOpcion[] = [
  ...opcionesPincel,
  opcionModoPincel(),
  opacidad, flujo, suavizado, ...opcionesPresion,
  { tipo: 'casilla', clave: 'alineado', etiqueta: 'Alineado', porDefecto: true },
  { tipo: 'lista', clave: 'muestra', etiqueta: 'Muestrear', porDefecto: 'actual', valores: [{ valor: 'actual', nombre: 'Capa actual' }, { valor: 'todas', nombre: 'Todas las capas' }] },
]

function clonador(
  base: Pick<Herramienta, 'id' | 'nombre' | 'tecla' | 'icono' | 'ayuda'>,
  corrige: boolean,
): Herramienta {
  /** Desfase del trazo en curso: origen − punto pintado. */
  let actual: Punto | null = null

  return herramientaDePincel(base, {
    opciones,
    lectura: corrige,
    antes(editor, e) {
      if (e.alt) {
        editor.origenClon = { x: Math.round(e.x), y: Math.round(e.y) }
        editor.desfaseClon = null
        editor.notificar()
        return true
      }
      if (!editor.origenClon) {
        editor.avisar('Primero fija el origen: Alt+clic sobre la zona que quieras copiar.')
        return true
      }
      if (corrige && editor.mascaraObjetivo) {
        editor.avisar('El pincel corrector trabaja sobre la imagen. Elige la miniatura de la capa, o usa el tampón en la máscara.')
        return true
      }
      return false
    },
    preparar(editor, t, e) {
      const origen = editor.origenClon!
      const alineado = editor.opcion<boolean>('alineado', base.id)
      const d = (alineado && editor.desfaseClon) || { x: Math.round(origen.x - e.x), y: Math.round(origen.y - e.y) }
      editor.desfaseClon = alineado ? d : null
      actual = d

      const { width, height } = t.original
      // En una máscara se clona la propia máscara: «todas las capas» no aplica.
      const todas = !t.enMascara && editor.opcion<string>('muestra', base.id) === 'todas'
      const desplazado = crearLienzo(width, height)
      const g = contexto(desplazado, corrige)
      if (todas) g.drawImage(aplanar(t.doc), -t.destino.x - d.x, -t.destino.y - d.y)
      else g.drawImage(t.original, -d.x, -d.y)

      if (t.enMascara) return { mezclar: crearSustitucion(t, desplazado) }

      const fusion = editor.opcion<string>('modo', base.id) as GlobalCompositeOperation
      const efecto: Efecto = { mezclar: pintarFuente(t, desplazado, fusion) }
      // Mientras se arrastra se ve el clonado; al soltar se adapta color y luz.
      if (corrige) {
        efecto.alSoltar = (cobertura) => {
          const z = t.zona!
          const x = Math.max(0, z.x - 2), y = Math.max(0, z.y - 2)
          const ancho = Math.min(width, z.x + z.ancho + 2) - x, alto = Math.min(height, z.y + z.alto + 2) - y
          if (ancho <= 0 || alto <= 0) return null
          const copia = crearLienzo(ancho, alto)
          const gc = contexto(copia, true)
          gc.drawImage(cobertura, -x, -y)
          const alfa = gc.getImageData(0, 0, ancho, alto).data
          const forma = new Uint8Array(ancho * alto)
          for (let i = 0; i < forma.length; i++) forma[i] = alfa[i * 4 + 3]
          const antes = contexto(t.original, true).getImageData(x, y, ancho, alto)
          const fuente = g.getImageData(x, y, ancho, alto)
          const salida = corregir(antes.data, fuente.data, forma, ancho, alto, t.opacidad)
          contexto(t.destino.lienzo).putImageData(new ImageData(salida as Uint8ClampedArray<ArrayBuffer>, ancho, alto), x, y)
          return { x, y, ancho, alto }
        }
      }
      return efecto
    },
    alTerminar() { actual = null },
    guia(g, editor: Editor, vista: Vista, puntero) {
      const origen = editor.origenClon
      if (!origen) return
      const d = actual ?? (editor.opcion<boolean>('alineado', base.id) ? editor.desfaseClon : null)
      const p = d && puntero ? { x: puntero.x + d.x, y: puntero.y + d.y } : origen
      const x = p.x * vista.escala + vista.x, y = p.y * vista.escala + vista.y
      g.save()
      g.beginPath()
      g.moveTo(x - 9, y)
      g.lineTo(x + 9, y)
      g.moveTo(x, y - 9)
      g.lineTo(x, y + 9)
      g.lineWidth = 3
      g.strokeStyle = '#000000'
      g.stroke()
      g.lineWidth = 1
      g.strokeStyle = '#ffffff'
      g.stroke()
      g.restore()
    },
  })
}

export const tampon = clonador({
  id: 'tampon', nombre: 'Tampón de clonar', tecla: 'S', icono: Stamp,
  ayuda: 'Alt+clic fija el origen; arrastra para copiarlo. En una máscara clona grises.',
}, false)

export const corrector = clonador({
  id: 'corrector', nombre: 'Pincel corrector', tecla: 'J', icono: Bandage,
  ayuda: 'Alt+clic sobre una zona limpia y pinta el defecto: al soltar se adapta a su entorno.',
}, true)

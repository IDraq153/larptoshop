import { useEffect, useState } from 'react'
import { conDestino } from '../capas/operaciones.ts'
import { copiaEditable } from '../capas/composicion.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { limites } from '../seleccion/mascara.ts'
import { HUECO_MAXIMO, regionDeTrabajo } from '../relleno/porContenido.ts'
import type { Peticion, Respuesta } from '../relleno/trabajador.ts'
import type { Editor } from '../nucleo/editor.ts'
import { Ventana } from './Ventana.tsx'

/** Prepara la petición a partir de la capa activa y la selección, o explica por qué no. */
function preparar(editor: Editor) {
  const doc = editor.documento
  const seleccion = doc.seleccion
  if (!seleccion) return 'Primero selecciona la zona que quieres rellenar.'
  if (editor.mascaraObjetivo) return 'El relleno según el contenido trabaja sobre la imagen. Elige la miniatura de la capa.'
  if (!editor.puedeEditarActiva()) return null
  const capa = editor.capaActiva
  const destino = copiaEditable(capa, doc)
  if (!destino) return 'La capa está demasiado lejos del lienzo.'
  const r = regionDeTrabajo(limites(seleccion), doc.ancho, doc.alto)
  const hueco = new Uint8Array(r.ancho * r.alto)
  let n = 0
  for (let y = 0; y < r.alto; y++) {
    for (let x = 0; x < r.ancho; x++) {
      if (seleccion.datos[(y + r.y) * doc.ancho + x + r.x] > 0) {
        hueco[y * r.ancho + x] = 1
        n++
      }
    }
  }
  if (n > HUECO_MAXIMO) {
    return `La selección es demasiado grande (${n.toLocaleString('es')} píxeles). El límite es ${HUECO_MAXIMO.toLocaleString('es')}.`
  }
  const g = contexto(destino.lienzo, true)
  const original = g.getImageData(r.x - destino.x, r.y - destino.y, r.ancho, r.alto)
  return { doc, capa, destino, r, g, original, hueco, seleccion }
}

export function DialogoRellenoContenido({ editor }: { editor: Editor }) {
  const [avance, setAvance] = useState(0)

  useEffect(() => {
    let trabajador: Worker | null = null
    // Un tic de espera: así el montaje doble de desarrollo no lanza dos trabajos.
    const espera = setTimeout(() => {
      const fallar = (mensaje: string | null) => {
        editor.abrirDialogo(null)
        if (mensaje) editor.avisar(mensaje)
      }
      const p = preparar(editor)
      if (!p || typeof p === 'string') return fallar(p)
      const { doc, capa, destino, r, g, original, hueco, seleccion } = p
      trabajador = new Worker(new URL('../relleno/trabajador.ts', import.meta.url), { type: 'module' })
      trabajador.onerror = () => fallar('No se pudo rellenar.')
      trabajador.onmessage = ({ data: m }: MessageEvent<Respuesta>) => {
        if (m.tipo === 'avance') return setAvance(m.fraccion)
        if (m.tipo === 'error') return fallar(m.mensaje)
        // La selección suave mezcla el resultado con lo que había.
        const salida = new ImageData(new Uint8ClampedArray(original.data), r.ancho, r.alto)
        for (let i = 0; i < hueco.length; i++) {
          if (!hueco[i]) continue
          const a = seleccion.datos[(((i / r.ancho) | 0) + r.y) * doc.ancho + (i % r.ancho) + r.x] / 255
          for (let c = i * 4; c < i * 4 + 4; c++) salida.data[c] = original.data[c] + (m.datos[c] - original.data[c]) * a
        }
        g.putImageData(salida, r.x - destino.x, r.y - destino.y)
        editor.abrirDialogo(null)
        editor.confirmar('Rellenar según el contenido', conDestino(doc, capa, destino, false))
        if (capa.texto) editor.avisar(avisoTextoPixeles())
      }
      const peticion: Peticion = { datos: new Uint8ClampedArray(original.data), ancho: r.ancho, alto: r.alto, hueco }
      trabajador.postMessage(peticion, [peticion.datos.buffer])
    })
    return () => {
      clearTimeout(espera)
      trabajador?.terminate()
    }
  }, [editor])

  const pct = Math.round(avance * 100)
  return (
    <Ventana titulo="Rellenar según el contenido" alCerrar={() => editor.abrirDialogo(null)}>
      <p role="status">Buscando parches parecidos… {pct} %</p>
      <progress max={100} value={pct} aria-label="Avance del relleno" />
      <div className="botones">
        <button className="boton" autoFocus onClick={() => editor.abrirDialogo(null)}>Cancelar</button>
      </div>
    </Ventana>
  )
}

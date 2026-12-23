// Web Worker: aplica los filtros fuera del hilo de la interfaz.
import { buscarFiltro } from './indice.ts'
import { histograma, mezclarConMascara } from './proceso.ts'
import type { Peticion, Respuesta } from './mensajes.ts'

let previa: { datos: Uint8ClampedArray; ancho: number; alto: number } | null = null

const ambito = self as unknown as {
  onmessage: (e: MessageEvent<Peticion>) => void
  postMessage(mensaje: Respuesta, transferir?: Transferable[]): void
}

ambito.onmessage = ({ data: m }) => {
  try {
    if (m.tipo === 'cargar') {
      previa = { datos: m.datos, ancho: m.ancho, alto: m.alto }
      ambito.postMessage({ tipo: 'histograma', histograma: histograma(m.datos, m.mascara) })
      return
    }
    const filtro = buscarFiltro(m.filtroId)
    // Sin datos propios se trabaja sobre la vista previa cargada.
    const origen = m.tipo === 'final' ? m : previa!
    let salida = filtro.aplicar(origen.datos, origen.ancho, origen.alto, m.parametros)
    if (m.tipo === 'final' && m.mascara) salida = mezclarConMascara(m.datos, salida, m.mascara)
    ambito.postMessage({ tipo: 'resultado', id: m.id, datos: salida }, [salida.buffer])
  } catch (e) {
    ambito.postMessage({ tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo aplicar el filtro.' })
  }
}

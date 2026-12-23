// Web Worker: rellena fuera del hilo de la interfaz; se cancela terminándolo.
import { rellenarContenido } from './porContenido.ts'

export interface Peticion { datos: Uint8ClampedArray; ancho: number; alto: number; hueco: Uint8Array }
export type Respuesta =
  | { tipo: 'avance'; fraccion: number }
  | { tipo: 'resultado'; datos: Uint8ClampedArray }
  | { tipo: 'error'; mensaje: string }

const ambito = self as unknown as {
  onmessage: (e: MessageEvent<Peticion>) => void
  postMessage(mensaje: Respuesta, transferir?: Transferable[]): void
}

ambito.onmessage = ({ data: m }) => {
  try {
    const datos = rellenarContenido(m.datos, m.ancho, m.alto, m.hueco, (fraccion) => ambito.postMessage({ tipo: 'avance', fraccion }))
    ambito.postMessage({ tipo: 'resultado', datos }, [datos.buffer])
  } catch (e) {
    ambito.postMessage({ tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo rellenar.' })
  }
}

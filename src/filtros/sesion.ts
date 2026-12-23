// Una sesión por diálogo abierto: vista previa reducida en un Web Worker,
// descarte de resultados obsoletos y aplicación final a tamaño completo.
import { conDestino } from '../capas/operaciones.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { alfaAGris, grisAAlfa, mascaraEditable } from '../capas/mascara.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { copiaEditable } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Documento } from '../nucleo/tipos.ts'
import type { Peticion, Respuesta } from './mensajes.ts'
import type { Histograma } from './proceso.ts'
import type { Filtro, Parametros } from './tipos.ts'

/** Píxeles máximos de la vista previa. */
const PIXELES_PREVIA = 1_500_000

export interface SesionFiltro {
  /** 1 si la vista previa es a tamaño completo. */
  readonly factor: number
  previsualizar(parametros: Parametros): void
  quitarVista(): void
  aplicar(parametros: Parametros): Promise<void>
  cerrar(): void
}

interface Avisos {
  alHistograma(h: Histograma): void
  alOcupado(ocupado: boolean): void
}

export function abrirSesion(editor: Editor, filtro: Filtro, avisos: Avisos): SesionFiltro | null {
  const doc = editor.documento
  const capa = editor.capaActiva
  // Con la máscara elegida, el filtro trabaja sobre su versión en gris.
  const enMascara = editor.mascaraObjetivo
  // Los filtros que se expanden trabajan sobre la capa ampliada al documento.
  const region = enMascara ? mascaraEditable(enMascara, doc)
    : filtro.expande ? copiaEditable(capa, doc) : { lienzo: capa.lienzo, x: capa.x, y: capa.y }
  if (!region) return null
  const { lienzo: origen, x, y } = region
  const ancho = origen.width, alto = origen.height

  let seleccion: HTMLCanvasElement | null = null
  if (doc.seleccion) {
    seleccion = crearLienzo(ancho, alto)
    contexto(seleccion, true).drawImage(lienzoDeSeleccion(doc.seleccion), -x, -y)
  }
  const leerMascara = (lienzo: HTMLCanvasElement) => {
    const { data } = contexto(lienzo, true).getImageData(0, 0, lienzo.width, lienzo.height)
    const mascara = new Uint8Array(data.length / 4)
    for (let i = 0; i < mascara.length; i++) mascara[i] = data[i * 4 + 3]
    return mascara
  }

  const factor = Math.min(1, Math.sqrt(PIXELES_PREVIA / (ancho * alto)))
  const pw = Math.max(1, Math.round(ancho * factor)), ph = Math.max(1, Math.round(alto * factor))
  const reducir = (fuente: HTMLCanvasElement) => {
    const l = crearLienzo(pw, ph)
    const g = contexto(l, true)
    g.imageSmoothingQuality = 'high'
    g.drawImage(fuente, 0, 0, pw, ph)
    return l
  }

  const trabajador = new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' })
  const enviar = (m: Peticion, transferir: Transferable[] = []) => trabajador.postMessage(m, transferir)

  const datosPrevia = contexto(reducir(origen), true).getImageData(0, 0, pw, ph)
  if (enMascara) alfaAGris(datosPrevia.data)
  const mascaraPrevia = seleccion ? leerMascara(reducir(seleccion)) : undefined
  enviar({ tipo: 'cargar', datos: datosPrevia.data, ancho: pw, alto: ph, mascara: mascaraPrevia }, [datosPrevia.data.buffer])

  const salidaPrevia = crearLienzo(pw, ph)
  let vista: HTMLCanvasElement | null = null
  let auxiliar: HTMLCanvasElement | null = null
  let serie = 0
  let enCurso = false
  let enCola: Parametros | null = null
  let visible = true
  let final: { id: number; resolver: (d: Uint8ClampedArray) => void; rechazar: (e: Error) => void } | null = null

  function conCapa(lienzo: HTMLCanvasElement): Documento {
    return conDestino(doc, capa, { lienzo, x, y }, !!enMascara)
  }

  /** Compone la vista previa ampliada, limitada a la selección. */
  function mostrar(datos: Uint8ClampedArray) {
    if (enMascara) grisAAlfa(datos)
    const gp = contexto(salidaPrevia)
    gp.putImageData(new ImageData(datos as Uint8ClampedArray<ArrayBuffer>, pw, ph), 0, 0)
    vista ??= crearLienzo(ancho, alto)
    const g = contexto(vista)
    g.imageSmoothingQuality = 'high'
    g.globalCompositeOperation = 'copy'
    if (!seleccion) g.drawImage(salidaPrevia, 0, 0, ancho, alto)
    else {
      auxiliar ??= crearLienzo(ancho, alto)
      const a = contexto(auxiliar)
      a.globalCompositeOperation = 'copy'
      a.drawImage(salidaPrevia, 0, 0, ancho, alto)
      a.globalCompositeOperation = 'destination-in'
      a.drawImage(seleccion, 0, 0)
      g.drawImage(origen, 0, 0)
      g.globalCompositeOperation = 'destination-out'
      g.drawImage(seleccion, 0, 0)
      g.globalCompositeOperation = 'lighter'
      g.drawImage(auxiliar, 0, 0)
    }
    g.globalCompositeOperation = 'source-over'
    marcarCambio(vista)
    editor.previsualizar(conCapa(vista))
  }

  function lanzar(parametros: Parametros) {
    if (filtro.neutro(parametros)) {
      // Sin cambios: se muestra el original y se invalida lo que esté en camino.
      serie++
      enCola = null
      editor.descartarPrevia()
      avisos.alOcupado(false)
      return
    }
    if (enCurso) {
      enCola = parametros
      serie++
      return
    }
    enCurso = true
    avisos.alOcupado(true)
    const escalados = factor < 1 && filtro.escalar ? filtro.escalar(parametros, factor) : parametros
    enviar({ tipo: 'previa', id: ++serie, filtroId: filtro.id, parametros: escalados })
  }

  trabajador.onmessage = ({ data: m }: MessageEvent<Respuesta>) => {
    if (m.tipo === 'histograma') return avisos.alHistograma(m.histograma)
    if (m.tipo === 'error') {
      enCurso = false
      avisos.alOcupado(false)
      final?.rechazar(new Error(m.mensaje))
      return editor.avisar(m.mensaje)
    }
    if (final?.id === m.id) return final.resolver(m.datos)
    enCurso = false
    // Un resultado anterior al último cambio ya no sirve.
    if (m.id === serie && visible && !final) mostrar(m.datos)
    const siguiente = enCola
    enCola = null
    if (siguiente && !final) lanzar(siguiente)
    else avisos.alOcupado(final !== null)
  }
  trabajador.onerror = () => {
    avisos.alOcupado(false)
    final?.rechazar(new Error('No se pudo iniciar el proceso de filtros.'))
    editor.avisar('No se pudo iniciar el proceso de filtros. Puede que falte memoria.')
  }

  return {
    factor,
    previsualizar(parametros) {
      visible = true
      lanzar(parametros)
    },
    quitarVista() {
      visible = false
      enCola = null
      editor.descartarPrevia()
    },
    async aplicar(parametros) {
      if (filtro.neutro(parametros)) return
      avisos.alOcupado(true)
      enCola = null
      const datos = contexto(origen, true).getImageData(0, 0, ancho, alto).data
      if (enMascara) alfaAGris(datos)
      const mascara = seleccion ? leerMascara(seleccion) : undefined
      const resultado = await new Promise<Uint8ClampedArray>((resolver, rechazar) => {
        final = { id: ++serie, resolver, rechazar }
        enviar(
          { tipo: 'final', id: serie, filtroId: filtro.id, parametros, datos, ancho, alto, mascara },
          mascara ? [datos.buffer, mascara.buffer] : [datos.buffer],
        )
      })
      if (enMascara) grisAAlfa(resultado)
      const lienzo = crearLienzo(ancho, alto)
      contexto(lienzo).putImageData(new ImageData(resultado as Uint8ClampedArray<ArrayBuffer>, ancho, alto), 0, 0)
      editor.confirmar(filtro.nombre, conCapa(lienzo))
      if (capa.texto && !enMascara) editor.avisar(avisoTextoPixeles())
    },
    cerrar() {
      trabajador.terminate()
      editor.descartarPrevia()
    },
  }
}

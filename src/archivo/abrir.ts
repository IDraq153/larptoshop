import { crearCapa, nombreLibre } from '../capas/operaciones.ts'
import { colorearBlanco } from '../capas/mascara.ts'
import { contexto, crearLienzo, errorDeMedidas } from '../nucleo/lienzo.ts'
import { BYTES_PROYECTO, construirDocumento, serializarProyecto, validarProyecto, type ImagenPng } from './proyecto.ts'
import { descargar, nombreLimpio } from './exportar.ts'
import { enSegundoPlano } from './progreso.ts'
import type { Editor } from '../nucleo/editor.ts'

const BYTES_MAXIMOS = 100 * 1024 * 1024

/** Reconoce el formato por su contenido, no por la extensión. */
export function formatoDe(cabecera: Uint8Array): 'png' | 'jpeg' | 'webp' | null {
  const empieza = (firma: number[], desde = 0) => firma.every((b, i) => cabecera[desde + i] === b)
  if (empieza([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (empieza([0xff, 0xd8, 0xff])) return 'jpeg'
  if (empieza([0x52, 0x49, 0x46, 0x46]) && empieza([0x57, 0x45, 0x42, 0x50], 8)) return 'webp'
  return null
}

export async function leerImagen(archivo: Blob, nombre: string): Promise<HTMLCanvasElement> {
  if (archivo.size > BYTES_MAXIMOS) throw new Error(`«${nombre}» pesa demasiado. El máximo es 100 MB.`)
  const cabecera = new Uint8Array(await archivo.slice(0, 12).arrayBuffer())
  if (!formatoDe(cabecera)) throw new Error(`«${nombre}» no es una imagen admitida. Usa un archivo PNG, JPG o WEBP.`)
  let imagen: ImageBitmap
  try {
    imagen = await createImageBitmap(archivo)
  } catch {
    throw new Error(`No se pudo leer «${nombre}»: el archivo está dañado o es demasiado grande para el navegador.`)
  }
  try {
    const error = errorDeMedidas(imagen.width, imagen.height)
    if (error) throw new Error(error)
    const lienzo = crearLienzo(imagen.width, imagen.height)
    contexto(lienzo).drawImage(imagen, 0, 0)
    return lienzo
  } finally {
    imagen.close()
  }
}

const sinExtension = (nombre: string) => nombre.replace(/\.[^.]+$/, '') || 'larptoshop'
const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo abrir el archivo.')

export async function abrirComoDocumento(editor: Editor, archivo: File): Promise<void> {
  try {
    const lienzo = await leerImagen(archivo, archivo.name)
    editor.siSePuedeDescartar(() => {
      const capa = crearCapa({ nombre: 'Fondo', lienzo })
      editor.reemplazarDocumento(
        { ancho: lienzo.width, alto: lienzo.height, capas: [capa], activaId: capa.id },
        'Abrir imagen',
        sinExtension(archivo.name),
      )
    })
  } catch (e) {
    editor.avisar(mensaje(e))
  }
}

async function codificarPng(lienzo: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('No se pudo guardar el proyecto. Puede que falte memoria.')
  return new Promise((ok, mal) => {
    const lector = new FileReader()
    lector.onload = () => ok(lector.result as string)
    lector.onerror = () => mal(new Error('No se pudo guardar el proyecto. Puede que falte memoria.'))
    lector.readAsDataURL(blob)
  })
}

/** Decodifica los bytes del PNG incrustado; nunca pide nada a la red. */
async function decodificarPng(imagen: ImagenPng, esMascara: boolean): Promise<HTMLCanvasElement> {
  const binario = atob(imagen.datos.slice(imagen.datos.indexOf(',') + 1))
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  let mapa: ImageBitmap
  try {
    mapa = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { colorSpaceConversion: 'none' })
  } catch {
    throw new Error('El proyecto está dañado: una de sus imágenes no se puede leer.')
  }
  try {
    if (mapa.width !== imagen.ancho || mapa.height !== imagen.alto) throw new Error('El proyecto está dañado: una imagen no coincide con su cabecera.')
    const lienzo = crearLienzo(mapa.width, mapa.height)
    const g = contexto(lienzo)
    g.drawImage(mapa, 0, 0)
    if (esMascara) colorearBlanco(g)
    return lienzo
  } finally {
    mapa.close()
  }
}

export const nombreDeProyecto = (nombre: string) => `${nombreLimpio(nombre)}.json`

export async function guardarProyecto(editor: Editor): Promise<void> {
  editor.confirmarPendiente()
  const doc = editor.documento
  const plegadas = editor.plegadas
  const conPlegado = { ...doc, capas: doc.capas.map((c) => (c.tipo === 'grupo' ? { ...c, plegado: plegadas.has(c.id) } : c)) }
  await enSegundoPlano(editor, 'Guardando…', async () => {
    const texto = await serializarProyecto(conPlegado, codificarPng, (capa, total) => {
      if (total > 1) editor.fijarProgreso(`Guardando… capa ${capa} de ${total}`)
    })
    const archivo = nombreDeProyecto(editor.nombreArchivo)
    descargar(new Blob([texto], { type: 'application/json' }), archivo)
    editor.marcarGuardado(doc)
    editor.avisar(`Proyecto guardado como ${archivo}.`)
  }, 'No se pudo guardar el proyecto.')
}

export async function abrirProyecto(editor: Editor, archivo: File): Promise<void> {
  try {
    if (archivo.size > BYTES_PROYECTO) throw new Error(`«${archivo.name}» pesa demasiado. El máximo para un proyecto es 256 MB.`)
    const doc = await construirDocumento(validarProyecto(await archivo.text()), decodificarPng)
    editor.siSePuedeDescartar(() => editor.reemplazarDocumento(doc, 'Abrir proyecto', sinExtension(archivo.name)))
  } catch (e) {
    editor.avisar(mensaje(e))
  }
}

/** Abre un proyecto o una imagen según el archivo. */
export function abrirArchivo(editor: Editor, archivo: File): Promise<void> {
  const esProyecto = /\.json$/i.test(archivo.name) || archivo.type === 'application/json'
  return esProyecto ? abrirProyecto(editor, archivo) : abrirComoDocumento(editor, archivo)
}

export async function pegarComoCapa(editor: Editor, archivo: Blob): Promise<void> {
  try {
    const lienzo = await leerImagen(archivo, 'imagen del portapapeles')
    editor.confirmarPendiente()
    const doc = editor.documento
    const capa = crearCapa({
      nombre: nombreLibre(doc, 'Pegado'),
      lienzo,
      x: Math.round((doc.ancho - lienzo.width) / 2),
      y: Math.round((doc.alto - lienzo.height) / 2),
    })
    editor.confirmar('Pegar como capa', editor.insertar(doc, capa))
  } catch (e) {
    editor.avisar(mensaje(e))
  }
}

export async function pegarDelPortapapeles(editor: Editor): Promise<void> {
  try {
    for (const item of await navigator.clipboard.read()) {
      const tipo = item.types.find((t) => t.startsWith('image/'))
      if (tipo) return await pegarComoCapa(editor, await item.getType(tipo))
    }
    editor.avisar('El portapapeles no contiene ninguna imagen.')
  } catch {
    editor.avisar('El navegador no permitió leer el portapapeles. Pulsa Ctrl+V.')
  }
}

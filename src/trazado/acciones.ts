// Órdenes del panel Trazados, de la máscara vectorial y de la máscara de recorte.
import * as ops from '../capas/operaciones.ts'
import { copiaEditable } from '../capas/composicion.ts'
import { mascaraEditable, grisDeColor } from '../capas/mascara.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { buscarHerramienta } from '../herramientas/indice.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { combinar as combinarSeleccion, crearSeleccion, type ModoSeleccion } from '../seleccion/mascara.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { mascaraDeTrazado } from './rasterizar.ts'
import { trazadoDesdeMascara } from './ajuste.ts'
import { aplanar, type Trazado } from './modelo.ts'
import { conDestinoVectorial, destinoActual, leerDestino, mascaraVectorial } from './vectores.ts'
import type { TrazadoGuardado } from './tipos.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Documento, Punto } from '../nucleo/tipos.ts'

/** El trazado sobre el que actúan las órdenes, o un aviso si no hay. */
export function trazadoActual(editor: Editor): Trazado | null {
  const t = leerDestino(editor.documento, destinoActual(editor.documento))
  if (t?.some((s) => s.anclas.length > 1)) return t
  editor.avisar('No hay ningún trazado. Dibuja uno con la Pluma o elígelo en el panel Trazados.')
  return null
}

function nombreDeTrazado(doc: Documento, base: string): string {
  const usados = new Set((doc.trazados ?? []).map((t) => t.nombre))
  let n = 1
  while (usados.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

const con = (doc: Documento, t: TrazadoGuardado): Documento => ({ ...doc, trazados: [...(doc.trazados ?? []), t], trazadoActivo: t.id })

export function nuevoTrazado(editor: Editor): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  editor.confirmar('Nuevo trazado', con(doc, { id: ops.nuevoId(), nombre: nombreDeTrazado(doc, 'Trazado'), trazado: [] }), null)
}

/** Cambia el nombre; el «Trazado en uso» queda guardado. */
export function renombrarTrazado(editor: Editor, id: string, nombre: string): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const t = doc.trazados?.find((x) => x.id === id)
  const limpio = nombre.trim().slice(0, 200)
  if (!t || !limpio || (limpio === t.nombre && !t.enUso)) return
  const nuevo = { id, nombre: limpio, trazado: t.trazado }
  editor.confirmar(t.enUso ? 'Guardar trazado' : 'Renombrar trazado', { ...doc, trazados: doc.trazados!.map((x) => (x === t ? nuevo : x)) }, null)
}

export function guardarTrazadoEnUso(editor: Editor): void {
  const t = editor.documento.trazados?.find((x) => x.enUso)
  if (!t) return editor.avisar('No hay un «Trazado en uso» que guardar.')
  renombrarTrazado(editor, t.id, nombreDeTrazado(editor.documento, 'Trazado'))
}

/** Duplica el elegido (o el trazado de la capa) como trazado guardado. */
export function duplicarTrazado(editor: Editor): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const destino = destinoActual(doc)
  const trazado = leerDestino(doc, destino)
  if (!trazado) return editor.avisar('No hay ningún trazado que duplicar.')
  const origen = destino!.tipo === 'trazado' ? doc.trazados!.find((t) => t.id === destino!.id)!.nombre : 'Trazado'
  editor.confirmar('Duplicar trazado', con(doc, { id: ops.nuevoId(), nombre: nombreDeTrazado(doc, `${origen} copia`), trazado }), null)
}

export function eliminarTrazado(editor: Editor): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const id = doc.trazadoActivo
  if (!doc.trazados?.some((t) => t.id === id)) return editor.avisar('Elige en el panel el trazado que quieres eliminar.')
  editor.confirmar('Eliminar trazado', { ...doc, trazados: doc.trazados.filter((t) => t.id !== id), trazadoActivo: null }, null)
}

const enLienzo = (doc: Documento, trazado: Trazado) => mascaraDeTrazado(trazado, { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto })

export function trazadoASeleccion(editor: Editor, modo: ModoSeleccion = 'reemplazar'): void {
  editor.confirmarPendiente()
  const trazado = trazadoActual(editor)
  if (!trazado) return
  const doc = editor.documento
  const d = contexto(enLienzo(doc, trazado), true).getImageData(0, 0, doc.ancho, doc.alto).data
  const datos = new Uint8Array(doc.ancho * doc.alto)
  for (let i = 0; i < datos.length; i++) datos[i] = d[i * 4 + 3]
  const nueva = combinarSeleccion(doc.seleccion ?? null, crearSeleccion(doc.ancho, doc.alto, datos), modo)
  editor.fijarSeleccion(nueva, 'Trazado a selección')
}

export function seleccionATrazado(editor: Editor, tolerancia: number): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const s = doc.seleccion
  if (!s) return editor.avisar('No hay ninguna selección que convertir en trazado.')
  const trazado = trazadoDesdeMascara(s.datos, s.ancho, s.alto, tolerancia)
  if (!trazado.length) return editor.avisar('La selección es demasiado pequeña para hacer un trazado.')
  const enUso = doc.trazados?.find((t) => t.enUso)
  const id = enUso?.id ?? ops.nuevoId()
  const nuevo: TrazadoGuardado = { id, nombre: 'Trazado en uso', trazado, enUso: true }
  const trazados = enUso ? doc.trazados!.map((t) => (t === enUso ? nuevo : t)) : [...(doc.trazados ?? []), nuevo]
  // Como en Photoshop, la selección se quita: queda el trazado.
  editor.confirmar('Crear trazado desde la selección', { ...doc, trazados, trazadoActivo: id, seleccion: null })
}

/** Rellena con el color frontal la zona del trazado en la capa activa. */
export function rellenarTrazado(editor: Editor): void {
  editor.confirmarPendiente()
  const trazado = trazadoActual(editor)
  if (!trazado || !editor.puedeEditarActiva()) return
  const doc = editor.documento
  const capa = editor.capaActiva
  const mascara = editor.mascaraObjetivo
  const destino = mascara ? mascaraEditable(mascara, doc) : copiaEditable(capa, doc)
  if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo.')
  const forma = enLienzo(doc, trazado)
  const f = contexto(forma)
  if (doc.seleccion) {
    f.globalCompositeOperation = 'destination-in'
    f.drawImage(lienzoDeSeleccion(doc.seleccion), 0, 0)
  }
  const g = contexto(destino.lienzo)
  if (mascara) {
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(forma, -destino.x, -destino.y)
    g.globalAlpha = grisDeColor(editor.primario) / 255
    g.globalCompositeOperation = 'lighter'
  } else {
    f.globalCompositeOperation = 'source-in'
    f.fillStyle = editor.primario
    f.fillRect(0, 0, doc.ancho, doc.alto)
  }
  g.drawImage(forma, -destino.x, -destino.y)
  marcarCambio(destino.lienzo)
  editor.confirmar('Rellenar trazado', ops.conDestino(doc, capa, destino, !!mascara))
  editor.usarColor()
  if (capa.texto && !mascara) editor.avisar(avisoTextoPixeles())
}

export type HerramientaDeContorno = 'pincel' | 'lapiz' | 'borrador'

/** Recorre el trazado con la punta actual de la herramienta. */
export function contornearTrazado(editor: Editor, id: HerramientaDeContorno): void {
  editor.confirmarPendiente()
  const trazado = trazadoActual(editor)
  if (!trazado) return
  const lineas: Punto[][] = trazado.filter((s) => s.anclas.length > 1).map((s) => aplanar(s, 0.25))
  buscarHerramienta(id).contornear!(editor, lineas, 'Contornear trazado')
}

// ---- Máscara vectorial ----
export function anadirMascaraVectorial(editor: Editor): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const capa = editor.capaActiva
  if (capa.tipo) return editor.avisar('La máscara vectorial solo se aplica a capas de píxeles, de texto o de forma.')
  if (capa.mascaraVectorial) return editor.avisar('La capa ya tiene una máscara vectorial.')
  const trazado = doc.trazados?.find((t) => t.id === doc.trazadoActivo)?.trazado
  if (!trazado?.length) return editor.avisar('Elige en el panel Trazados (o dibuja) el trazado que hará de máscara.')
  if (!editor.puedeCambiarActiva()) return
  let v
  try {
    v = mascaraVectorial(trazado)
  } catch (e) {
    return editor.avisar(e instanceof Error ? e.message : 'No se pudo crear la máscara vectorial.')
  }
  editor.confirmar('Añadir máscara vectorial', { ...ops.actualizarCapa(doc, capa.id, { mascaraVectorial: v }), trazadoActivo: `mascara:${capa.id}` })
}

export function alternarMascaraVectorial(editor: Editor, id = editor.capaActiva.id): void {
  const v = editor.documento.capas.find((c) => c.id === id)?.mascaraVectorial
  if (v) editor.cambiarCapa(id, { mascaraVectorial: { ...v, activa: !v.activa } }, v.activa ? 'Desactivar máscara vectorial' : 'Activar máscara vectorial')
}

export function borrarMascaraVectorial(editor: Editor): void {
  editor.confirmarPendiente()
  const capa = editor.capaActiva
  if (!capa.mascaraVectorial || !editor.puedeCambiarActiva()) return
  const doc = ops.actualizarCapa(editor.documento, capa.id, { mascaraVectorial: undefined })
  editor.confirmar('Borrar máscara vectorial', { ...doc, trazadoActivo: null })
}

/** Elige el trazado de la máscara vectorial para editarlo. */
export function editarMascaraVectorial(editor: Editor, id: string): void {
  editor.seleccionarCapa(id)
  editor.elegirTrazado(`mascara:${id}`)
}

// ---- Máscara de recorte ----
export function alternarRecorte(editor: Editor, id = editor.documento.activaId): void {
  editor.confirmarPendiente()
  const doc = editor.documento
  const capa = doc.capas.find((c) => c.id === id)
  if (!capa) return
  const motivo = ops.motivoNoEditable(capa, doc.capas)
  if (motivo) return editor.avisar(motivo)
  if (capa.recorte) {
    // Soltar una libera también las recortadas que tiene encima, como en Photoshop.
    const hermanas = doc.capas.filter((c) => c.padre === capa.padre)
    const fuera = new Set<string>()
    for (let i = hermanas.indexOf(capa); hermanas[i]?.recorte; i++) fuera.add(hermanas[i].id)
    const capas = doc.capas.map((c) => (fuera.has(c.id) ? { ...c, recorte: undefined } : c))
    return editor.confirmar('Soltar máscara de recorte', { ...doc, capas })
  }
  if (capa.tipo === 'grupo') return editor.avisar('Un grupo no se puede recortar contra otra capa.')
  if (!ops.baseDeRecorte(doc.capas, capa)) return editor.avisar('Debajo tiene que haber una capa de píxeles, texto o forma que haga de base.')
  editor.confirmar('Crear máscara de recorte', ops.actualizarCapa(doc, id, { recorte: true }))
}

/** Editar las anclas elegidas en el panel: añade el resultado al destino actual. */
export function sustituirTrazado(editor: Editor, trazado: Trazado, etiqueta: string): void {
  const destino = destinoActual(editor.documento)
  if (destino) editor.confirmar(etiqueta, conDestinoVectorial(editor.documento, destino, trazado))
}

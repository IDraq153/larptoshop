// Operaciones puras sobre el documento: no tocan píxeles ni modifican la entrada.
import { crearLienzo } from '../nucleo/lienzo.ts'
import { aLista, altura, ancestros, arbol, MAX_PROFUNDIDAD, raices, subarbol, ubicar, type Nodo } from './arbol.ts'
import { desplazarForma, desplazarMascaraVectorial } from '../trazado/vectores.ts'
import type { Capa, Documento } from '../nucleo/tipos.ts'

let contador = 0
export function nuevoId(): string {
  contador += 1
  return `capa-${Date.now().toString(36)}-${contador}`
}

export function crearCapa(
  datos: Pick<Capa, 'nombre' | 'lienzo'> & Partial<Omit<Capa, 'nombre' | 'lienzo'>>,
): Capa {
  return { id: nuevoId(), x: 0, y: 0, visible: true, opacidad: 1, bloqueada: false, modo: 'normal', ...datos }
}

let vacio: HTMLCanvasElement | undefined
/** Marcador de los grupos y las capas de ajuste, que no tienen píxeles. */
export function lienzoVacio(): HTMLCanvasElement {
  // Sin DOM (pruebas) basta con sus medidas.
  return (vacio ??= typeof document === 'undefined' ? ({ width: 1, height: 1 } as HTMLCanvasElement) : crearLienzo(1, 1))
}

export function capaActiva(doc: Documento): Capa {
  return doc.capas.find((c) => c.id === doc.activaId) ?? doc.capas[doc.capas.length - 1]
}

export function indiceDe(doc: Documento, id: string): number {
  return doc.capas.findIndex((c) => c.id === id)
}

/** Primer nombre libre del tipo «Capa 3». */
export function nombreLibre(doc: Documento, base: string): string {
  const usados = new Set(doc.capas.map((c) => c.nombre))
  let n = 1
  while (usados.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/**
 * Inserta la capa encima de la activa, en su mismo grupo, y la activa. Si la activa
 * es un grupo desplegado (`dentro`), entra en él, arriba del todo.
 */
export function agregarCapa(doc: Documento, capa: Capa, dentro = false): Documento {
  const activa = doc.capas[indiceDe(doc, doc.activaId)]
  const capas = [...doc.capas]
  const enGrupo = dentro && activa?.tipo === 'grupo' && ancestros(capas, activa.id).length + 1 <= MAX_PROFUNDIDAD - (capa.tipo === 'grupo' ? 1 : 0)
  const padre = enGrupo ? activa.id : activa?.padre
  const nueva = padre === undefined ? capa : { ...capa, padre }
  capas.splice(enGrupo ? indiceDe(doc, activa.id) : indiceDe(doc, doc.activaId) + 1 || capas.length, 0, nueva)
  return { ...doc, capas, activaId: capa.id }
}

/** Borra las capas (los grupos, con su contenido). Siempre queda al menos una. */
export function borrarCapas(doc: Documento, ids: readonly string[]): Documento {
  const fuera = new Set(ids.flatMap((id) => subarbol(doc.capas, id).map((c) => c.id)))
  let capas = doc.capas.filter((c) => !fuera.has(c.id))
  if (capas.length === doc.capas.length || capas.length === 0) return doc
  let activaId = doc.activaId
  if (fuera.has(activaId)) {
    const primera = doc.capas.findIndex((c) => fuera.has(c.id))
    activaId = capas[Math.max(0, primera - 1)].id
  }
  // Al borrar una base, lo que se recortaba contra ella queda suelto.
  capas = liberarHuerfanas(doc.capas, capas)
  return { ...doc, capas, activaId }
}

export const borrarCapa = (doc: Documento, id: string): Documento => borrarCapas(doc, [id])

function copiar(n: Nodo): Nodo {
  return { capa: { ...n.capa, id: nuevoId(), bloqueada: false }, hijos: n.hijos.map(copiar) }
}

/** Las copias comparten los lienzos (son inmutables) y quedan desbloqueadas. */
export function duplicarCapas(doc: Documento, ids: readonly string[]): Documento {
  const nodos = arbol(doc.capas)
  let activaId = doc.activaId
  const hechas = raices(doc.capas, ids)
  if (!hechas.length) return doc
  for (const id of hechas) {
    const u = ubicar(nodos, id)!
    const copia = copiar(u.lista[u.i])
    copia.capa = { ...copia.capa, nombre: `${copia.capa.nombre} copia` }
    u.lista.splice(u.i + 1, 0, copia)
    if (id === doc.activaId || hechas.length === 1) activaId = copia.capa.id
  }
  return { ...doc, capas: aLista(nodos), activaId }
}

export const duplicarCapa = (doc: Documento, id: string): Documento => duplicarCapas(doc, [id])

/** Cambia la posición entre sus hermanas (0 es la de más abajo). */
export function reordenarCapa(doc: Documento, id: string, destino: number): Documento {
  const nodos = arbol(doc.capas)
  const u = ubicar(nodos, id)
  if (!u) return doc
  const hasta = Math.min(u.lista.length - 1, Math.max(0, destino))
  if (hasta === u.i) return doc
  const [n] = u.lista.splice(u.i, 1)
  u.lista.splice(hasta, 0, n)
  return { ...doc, capas: aLista(nodos) }
}

export type Donde = 'encima' | 'debajo' | 'dentro'

/**
 * Lleva las capas junto a `destino` (encima o debajo, en su grupo) o dentro de él,
 * arriba del todo. Sin destino (null) van al fondo de la raíz. Devuelve el mismo
 * documento si no es posible: dentro de sí misma o con demasiados niveles.
 */
export function moverCapas(doc: Documento, ids: readonly string[], destino: string | null, donde: Donde = 'encima'): Documento {
  const mover = raices(doc.capas, ids)
  if (!mover.length) return doc
  if (destino !== null) {
    const prohibidos = new Set(mover.flatMap((id) => subarbol(doc.capas, id).map((c) => c.id)))
    if (prohibidos.has(destino)) return doc
  }
  const nodos = arbol(doc.capas)
  const sacados = mover.map((id) => {
    const u = ubicar(nodos, id)!
    return u.lista.splice(u.i, 1)[0]
  })
  if (destino === null) nodos.unshift(...sacados)
  else {
    const u = ubicar(nodos, destino)
    if (!u) return doc
    const objetivo = u.lista[u.i]
    if (donde === 'dentro' && objetivo.capa.tipo !== 'grupo') return doc
    const nivel = donde === 'dentro' ? ancestros(doc.capas, destino).length + 1 : ancestros(doc.capas, destino).length
    if (nivel + Math.max(...sacados.map(altura)) > MAX_PROFUNDIDAD) return doc
    if (donde === 'dentro') objetivo.hijos.push(...sacados)
    else u.lista.splice(donde === 'encima' ? u.i + 1 : u.i, 0, ...sacados)
  }
  const capas = aLista(nodos)
  const igual = capas.every((c, i) => c.id === doc.capas[i].id && c.padre === doc.capas[i].padre)
  return igual ? doc : { ...doc, capas }
}

/**
 * Un paso arriba (1) o abajo (-1) recorriendo el árbol: entra en el grupo vecino si
 * está desplegado y, al llegar al borde de su grupo, sale de él.
 */
export function subirBajarCapa(doc: Documento, id: string, delta: 1 | -1, plegados: ReadonlySet<string> = new Set()): Documento {
  const nodos = arbol(doc.capas)
  const u = ubicar(nodos, id)
  if (!u) return doc
  const vecino = u.lista[u.i + delta]
  if (vecino) {
    if (vecino.capa.tipo === 'grupo' && !plegados.has(vecino.capa.id)) {
      // Entra por el lado por el que llega: desde abajo, al fondo; desde arriba, arriba.
      const abajo = vecino.hijos[0]
      const hecho = delta === 1 && abajo
        ? moverCapas(doc, [id], abajo.capa.id, 'debajo')
        : moverCapas(doc, [id], vecino.capa.id, 'dentro')
      if (hecho !== doc) return hecho
    }
    return moverCapas(doc, [id], vecino.capa.id, delta === 1 ? 'encima' : 'debajo')
  }
  return u.padre ? moverCapas(doc, [id], u.padre.capa.id, delta === 1 ? 'encima' : 'debajo') : doc
}

export function crearGrupo(nombre: string, lienzo = lienzoVacio()): Capa {
  return crearCapa({ nombre, lienzo, tipo: 'grupo', pasar: true })
}

/**
 * Mete las capas en un grupo nuevo, colocado donde está la de más arriba. Devuelve
 * el mismo documento si se superarían los niveles permitidos.
 */
export function agrupar(doc: Documento, ids: readonly string[], grupo: Capa): Documento {
  const elegidas = raices(doc.capas, ids)
  if (!elegidas.length) return doc
  const nodos = arbol(doc.capas)
  const arriba = elegidas[elegidas.length - 1]
  const nivel = ancestros(doc.capas, arriba).length
  const nuevo: Nodo = { capa: grupo, hijos: [] }
  const u = ubicar(nodos, arriba)!
  u.lista.splice(u.i + 1, 0, nuevo)
  for (const id of elegidas) {
    const o = ubicar(nodos, id)!
    nuevo.hijos.push(...o.lista.splice(o.i, 1))
  }
  if (nivel + altura(nuevo) > MAX_PROFUNDIDAD) return doc
  return { ...doc, capas: aLista(nodos), activaId: grupo.id }
}

/** El contenido ocupa el sitio del grupo, que desaparece. */
export function desagrupar(doc: Documento, id: string): Documento {
  const nodos = arbol(doc.capas)
  const u = ubicar(nodos, id)
  if (!u || u.lista[u.i].capa.tipo !== 'grupo') return doc
  const grupo = u.lista[u.i]
  if (!grupo.hijos.length && doc.capas.length === 1) return doc
  u.lista.splice(u.i, 1, ...grupo.hijos)
  const capas = aLista(nodos)
  const activaId = grupo.hijos.length
    ? grupo.hijos[grupo.hijos.length - 1].capa.id
    : capas[Math.max(0, indiceDe(doc, id) - 1)].id
  return { ...doc, capas, activaId: doc.activaId === id ? activaId : doc.activaId }
}

export function actualizarCapa(doc: Documento, id: string, cambios: Partial<Omit<Capa, 'id'>>): Documento {
  return { ...doc, capas: doc.capas.map((c) => (c.id === id ? { ...c, ...cambios } : c)) }
}

/** Cambios para desplazar una capa; la máscara la acompaña. */
export function desplazamiento(capa: Capa, dx: number, dy: number): Partial<Capa> {
  const m = capa.mascara
  // Los grupos y los ajustes no tienen píxeles: solo se mueve su máscara.
  return {
    ...(!capa.tipo && { x: capa.x + dx, y: capa.y + dy }),
    ...(m && { mascara: { ...m, x: m.x + dx, y: m.y + dy } }),
    ...(capa.forma && { forma: desplazarForma(capa.forma, dx, dy) }),
    ...(capa.mascaraVectorial && { mascaraVectorial: desplazarMascaraVectorial(capa.mascaraVectorial, dx, dy) }),
  }
}

/** Desplaza las capas dadas y todo lo que contienen los grupos, con sus máscaras. */
export function moverContenido(doc: Documento, ids: readonly string[], dx: number, dy: number): Documento {
  const mover = new Set(ids.flatMap((id) => subarbol(doc.capas, id).map((c) => c.id)))
  if (!dx && !dy) return doc
  return { ...doc, capas: doc.capas.map((c) => (mover.has(c.id) ? { ...c, ...desplazamiento(c, dx, dy) } : c)) }
}

/** Sustituye los píxeles de la capa o, si se edita la máscara, los de esta. */
export function conDestino(
  doc: Documento, capa: Capa, destino: { lienzo: HTMLCanvasElement; x: number; y: number }, enMascara: boolean,
): Documento {
  const { lienzo, x, y } = destino
  // Pintar en los píxeles convierte el texto; pintar en su máscara lo deja editable.
  return actualizarCapa(doc, capa.id, enMascara ? { mascara: { ...capa.mascara!, lienzo, x, y } } : { lienzo, x, y, texto: undefined, forma: undefined })
}

/** Explica por qué no se puede modificar la capa, o devuelve null si se puede. */
export function motivoNoEditable(capa: Capa, capas: readonly Capa[] = []): string | null {
  // El bloqueo y la visibilidad de un grupo valen para todo lo que contiene.
  const cadena = [capa, ...ancestros(capas, capa.id)]
  const nombre = (c: Capa) => (c.tipo === 'grupo' ? `El grupo «${c.nombre}»` : `La capa «${c.nombre}»`)
  const fin = (c: Capa) => (c.tipo === 'grupo' ? 'o' : 'a')
  const cerrada = cadena.find((c) => c.bloqueada)
  if (cerrada) return `${nombre(cerrada)} está bloquead${fin(cerrada)}. Pulsa su candado en el panel Capas para desbloquearl${fin(cerrada)}.`
  const tapada = cadena.find((c) => !c.visible)
  if (tapada) return `${nombre(tapada)} está ocult${fin(tapada)}. Pulsa su ojo en el panel Capas para mostrarl${fin(tapada)}.`
  return null
}

/** Por qué no se puede pintar en sus píxeles un grupo o una capa de ajuste. */
export function motivoSinPixeles(capa: Capa): string | null {
  if (capa.tipo === 'grupo') return `«${capa.nombre}» es un grupo y no tiene píxeles propios. Elige una capa de dentro${capa.mascara ? ' o la miniatura de su máscara' : ' o añádele una máscara'}.`
  if (capa.tipo === 'ajuste') return `«${capa.nombre}» es una capa de ajuste y no tiene píxeles. ${capa.mascara ? 'Elige la miniatura de su máscara' : 'Añádele una máscara'} o elige otra capa.`
  return null
}

/** La base de una capa recortada: la primera hermana de debajo que no está recortada. */
export function baseDeRecorte(capas: readonly Capa[], capa: Capa): Capa | null {
  const hermanas = capas.filter((c) => c.padre === capa.padre)
  for (let i = hermanas.findIndex((c) => c.id === capa.id) - 1; i >= 0; i--) {
    if (!hermanas[i].recorte) return hermanas[i].tipo ? null : hermanas[i]
  }
  return null
}

function liberarHuerfanas(antes: readonly Capa[], despues: Capa[]): Capa[] {
  const quedan = new Set(despues.map((c) => c.id))
  return despues.map((c) => {
    if (!c.recorte) return c
    const original = antes.find((x) => x.id === c.id)
    const base = original && baseDeRecorte(antes, original)
    return base && !quedan.has(base.id) ? { ...c, recorte: undefined } : c
  })
}

/** Quita la marca a lo que ya no puede recortarse contra nada (un grupo, un fondo…). */
export function normalizarRecortes(doc: Documento): Documento {
  if (!doc.capas.some((c) => c.recorte)) return doc
  const sueltas = new Set(doc.capas.filter((c) => c.recorte && (c.tipo === 'grupo' || !baseDeRecorte(doc.capas, c))).map((c) => c.id))
  return sueltas.size ? { ...doc, capas: doc.capas.map((c) => (sueltas.has(c.id) ? { ...c, recorte: undefined } : c)) } : doc
}

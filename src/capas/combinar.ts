// Combinar, acoplar y rasterizar: devuelven las capas a píxeles usando la misma
// composición que la vista, así que lo que se ve no cambia salvo en los casos que
// describe `avisoCombinar`.
import { PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { aplanar, aplanarZona } from './composicion.ts'
import { crearCapa } from './operaciones.ts'
import { ancestros, arbol, aLista, subarbol, ubicar, visibleEfectiva, type Nodo } from './arbol.ts'
import { limitesConEstilos, tieneEstilos } from './estilos.ts'
import type { Capa, Documento, Rect } from '../nucleo/tipos.ts'

const LADO = 16384

/** Zona que pueden pintar las capas; la de un ajuste es la de lo que tiene debajo. */
function zonaDe(doc: Documento, capas: readonly Capa[]): Rect {
  const rects = capas.filter((c) => !c.tipo)
    .map((c) => limitesConEstilos({ x: c.x, y: c.y, ancho: c.lienzo.width, alto: c.lienzo.height }, c.estilos))
  const r = rects.length ? rects.reduce(unirRect) : { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto }
  if (r.ancho > LADO || r.alto > LADO || r.ancho * r.alto > PIXELES_MAXIMOS * 2) {
    throw new Error('El resultado quedaría demasiado grande. Recorta o reduce la imagen primero.')
  }
  return r
}

/** Sustituye en el árbol los nodos `viejos` (hermanos) por una capa, donde estaba el primero. */
function reemplazar(doc: Documento, viejos: readonly string[], nueva: Capa): Documento {
  const nodos = arbol(doc.capas)
  const primero = ubicar(nodos, viejos[0])!
  primero.lista.splice(primero.i, 1, { capa: nueva, hijos: [] })
  for (const id of viejos.slice(1)) {
    const u = ubicar(nodos, id)!
    u.lista.splice(u.i, 1)
  }
  return { ...doc, capas: aLista(nodos), activaId: nueva.id }
}

/** Qué haría «Combinar hacia abajo»: con la de debajo, o el propio grupo. */
export function capasACombinar(doc: Documento): { abajo: Capa | null; arriba: Capa } | string {
  const nodos = arbol(doc.capas)
  const u = ubicar(nodos, doc.activaId)
  if (!u) return 'No hay capa que combinar.'
  const arriba = u.lista[u.i].capa
  if (!visibleEfectiva(doc.capas, arriba)) return 'No se puede combinar una capa oculta.'
  if (arriba.tipo === 'grupo') {
    if (subarbol(doc.capas, arriba.id).some((c) => c.bloqueada)) return 'El grupo está bloqueado o contiene capas bloqueadas.'
    return { abajo: null, arriba }
  }
  const abajo = u.lista[u.i - 1]?.capa
  if (!abajo) return u.padre ? 'No hay ninguna capa debajo dentro del grupo.' : 'No hay ninguna capa debajo con la que combinar.'
  if (abajo.tipo) return abajo.tipo === 'grupo'
    ? 'Debajo hay un grupo: combínalo primero (selecciónalo y pulsa Combinar).'
    : 'Debajo hay una capa de ajuste, que no tiene píxeles donde combinar.'
  if (!abajo.visible) return 'La capa de debajo está oculta.'
  if ([abajo, arriba, ...ancestros(doc.capas, arriba.id)].some((c) => c.bloqueada)) return 'No se puede combinar con capas bloqueadas.'
  return { abajo, arriba }
}

/** Explica cuándo el resultado puede no verse igual, o null. */
export function avisoCombinar(doc: Documento, abajo: Capa | null, arriba: Capa): string | null {
  const aviso = (motivo: string) => `El aspecto puede haber cambiado: ${motivo}. Puedes deshacerlo.`
  if (!abajo) {
    if (arriba.pasar === false) return null
    const dentro = subarbol(doc.capas, arriba.id).filter((c) => c.id !== arriba.id && c.visible)
    return dentro.some((c) => c.tipo === 'ajuste' || c.modo !== 'normal')
      ? aviso('en el grupo había ajustes o modos de fusión que actuaban sobre lo de debajo') : null
  }
  const nodos = arbol(doc.capas)
  const u = ubicar(nodos, abajo.id)!
  const hayDebajo = u.i > 0 || u.padre?.capa.pasar !== false
  if (arriba.tipo === 'ajuste') return hayDebajo ? aviso('el ajuste ahora solo afecta a la capa con la que se ha combinado') : null
  if (abajo.modo !== 'normal') return aviso('la capa de debajo tenía un modo de fusión y ahora se aplica al conjunto')
  if (arriba.modo !== 'normal' && hayDebajo) return aviso('el modo de fusión de arriba ya no actúa sobre las capas inferiores')
  return null
}

export function combinarAbajo(doc: Documento, abajo: Capa | null, arriba: Capa): Documento {
  if (!abajo) {
    // Un grupo: su contenido pasa a ser una capa con la opacidad y la máscara ya aplicadas.
    const capas = subarbol(doc.capas, arriba.id)
    const r = zonaDe(doc, capas)
    const interior = capas.map((c) => (c.id === arriba.id
      ? { ...c, padre: undefined, visible: true, pasar: false, modo: 'normal' as const } : c))
    const capa = crearCapa({
      nombre: arriba.nombre, lienzo: aplanarZona(doc, interior, r), x: r.x, y: r.y,
      modo: arriba.pasar === false ? arriba.modo : 'normal', padre: arriba.padre,
    })
    return reemplazar(doc, [arriba.id], capa)
  }
  const r = zonaDe(doc, [abajo, arriba])
  // La de abajo conserva su modo en el resultado; dentro del conjunto se pinta normal.
  // Si las dos se recortan contra una tercera, el resultado sigue recortado.
  const ambas = !!abajo.recorte && !!arriba.recorte
  const par = [{ ...abajo, padre: undefined, modo: 'normal' as const, recorte: undefined }, { ...arriba, padre: undefined, ...(ambas && { recorte: undefined }) }]
  const capa = crearCapa({
    nombre: abajo.nombre, lienzo: aplanarZona(doc, par, r), x: r.x, y: r.y, modo: abajo.modo, padre: abajo.padre,
    ...(abajo.recorte && { recorte: true }),
  })
  return reemplazar(doc, [abajo.id, arriba.id], capa)
}

/** Una sola capa con todo lo visible; lo oculto se conserva. */
export function combinarVisibles(doc: Documento): Documento {
  const nodos = arbol(doc.capas)
  const ocultas: Nodo[] = []
  let posicion = -1
  const visibles: Capa[] = []
  const restantes: Nodo[] = []
  const recorrer = (n: Nodo) => {
    if (!n.capa.visible) return void ocultas.push(n)
    visibles.push(n.capa)
    n.hijos.forEach(recorrer)
  }
  for (const n of nodos) {
    const antes = ocultas.length
    recorrer(n)
    if (n.capa.visible && posicion < 0) posicion = restantes.length + antes
    restantes.push(...ocultas.slice(antes))
  }
  if (visibles.length < 2 && !visibles.some((c) => c.tipo || c.mascara || tieneEstilos(c.estilos))) {
    throw new Error('No hay varias capas visibles que combinar.')
  }
  if (visibles.some((c) => c.bloqueada)) throw new Error('Desbloquea las capas visibles antes de combinarlas.')
  const r = zonaDe(doc, visibles)
  const base = doc.capas.find((c) => visibles.includes(c) && !c.tipo)
  const capa = crearCapa({ nombre: base?.nombre ?? 'Combinada', lienzo: aplanarZona(doc, doc.capas, r), x: r.x, y: r.y })
  restantes.splice(posicion, 0, { capa, hijos: [] })
  return { ...doc, capas: aLista(restantes), activaId: capa.id }
}

export function acoplar(doc: Documento): Documento {
  const capa = crearCapa({ nombre: 'Fondo', lienzo: aplanar(doc) })
  return { ...doc, capas: [capa], activaId: capa.id }
}

/** Convierte el texto y los estilos en píxeles; con estilos, la máscara activa queda aplicada. */
export function rasterizar(doc: Documento, id: string): Documento | string {
  const c = doc.capas.find((x) => x.id === id)!
  if (c.tipo) return 'Los grupos y los ajustes no se rasterizan: usa las órdenes de combinar.'
  if (!tieneEstilos(c.estilos)) {
    if (!c.texto && !c.estilos && !c.forma) return 'La capa ya son píxeles.'
    return { ...doc, capas: doc.capas.map((x) => (x === c ? { ...x, texto: undefined, forma: undefined, estilos: undefined } : x)) }
  }
  const r = zonaDe(doc, [c])
  const sola = { ...c, padre: undefined, visible: true, opacidad: 1, modo: 'normal' as const, recorte: undefined }
  const mascara = c.mascara?.activa ? undefined : c.mascara
  const vectorial = c.mascaraVectorial?.activa ? undefined : c.mascaraVectorial
  const nueva: Capa = { ...c, lienzo: aplanarZona(doc, [sola], r), x: r.x, y: r.y, texto: undefined, forma: undefined, estilos: undefined, mascara, mascaraVectorial: vectorial }
  return { ...doc, capas: doc.capas.map((x) => (x === c ? nueva : x)) }
}


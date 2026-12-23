// Exportación a .psd. La biblioteca se carga solo al exportar.
//
// Grupos, máscaras y estilos van con los tipos nativos de PSD. De los ajustes solo
// se incluyen los que dan el mismo resultado en otros editores; el resto se avisa en
// el diálogo y queda reflejado únicamente en la imagen compuesta.
import type { AdjustmentLayer, BezierPath, Layer, LayerEffectsInfo, Psd } from 'ag-psd'
import { componentes, type Trazado } from '../trazado/modelo.ts'
import type { DatosForma } from '../trazado/tipos.ts'
import { aplanar } from '../capas/composicion.ts'
import { MODOS } from '../capas/modos.ts'
import { arbol, type Nodo } from '../capas/arbol.ts'
import { nombreDeAjuste, type Ajuste } from '../capas/ajustes.ts'
import { tieneEstilos, type Estilos } from '../capas/estilos.ts'
import type { Niveles } from '../filtros/niveles.filtro.ts'
import type { Curvas } from '../filtros/curvas.filtro.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import type { Capa, Documento, Mascara } from '../nucleo/tipos.ts'

/** PSD lee la máscara como gris opaco. */
function mascaraEnGris(m: Mascara): HTMLCanvasElement {
  const lienzo = crearLienzo(m.lienzo.width, m.lienzo.height)
  const g = contexto(lienzo, true)
  g.fillStyle = '#000000'
  g.fillRect(0, 0, lienzo.width, lienzo.height)
  g.drawImage(m.lienzo, 0, 0)
  return lienzo
}

const CANALES = ['rgb', 'r', 'g', 'b'] as const

/** El ajuste equivalente de PSD, o null si el resultado no sería el mismo. */
export function ajustePsd({ filtro, parametros }: Ajuste): AdjustmentLayer | null {
  if (filtro === 'invertir') return parametros.intensidad === 100 ? { type: 'invert' } : null
  if (filtro === 'niveles') {
    const n = parametros.niveles as Niveles
    return {
      type: 'levels',
      channels: CANALES.map((c) => ({
        shadowInput: n[c].negro, highlightInput: n[c].blanco, shadowOutput: n[c].salidaNegro,
        highlightOutput: n[c].salidaBlanco, midtoneInput: n[c].gamma,
      })),
    }
  }
  if (filtro === 'curvas') {
    const c = parametros.curvas as Curvas
    // Con dos puntos son rectas; con más, la interpolación de otros editores es distinta.
    if (CANALES.some((canal) => c[canal].length > 2)) return null
    return { type: 'curves', channels: CANALES.map((canal) => c[canal].map(([input, output]) => ({ input, output }))) }
  }
  return null
}

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }
}
const px = (value: number) => ({ units: 'Pixels' as const, value })

export function efectosPsd(e: Estilos): LayerEffectsInfo {
  const comun = (v: { activo: boolean; color: string; opacidad: number }) => ({
    present: true, showInDialog: true, enabled: v.activo, color: rgb(v.color), opacity: v.opacidad / 100, blendMode: 'normal' as const,
  })
  const posiciones = { exterior: 'outside', interior: 'inside', centro: 'center' } as const
  return {
    ...(e.sombra && { dropShadow: [{ ...comun(e.sombra), angle: e.sombra.angulo, distance: px(e.sombra.distancia), size: px(e.sombra.tamano), useGlobalLight: false }] }),
    ...(e.resplandor && { outerGlow: { ...comun(e.resplandor), size: px(e.resplandor.tamano) } }),
    ...(e.trazo && { stroke: [{ ...comun(e.trazo), size: px(e.trazo.tamano), position: posiciones[e.trazo.posicion], fillType: 'color' as const }] }),
    ...(e.color && { solidFill: [comun(e.color)] }),
  }
}

const OPERACION_PSD = { unir: 'combine', restar: 'subtract', intersecar: 'intersect', excluir: 'exclude' } as const

/** Los trazados del PSD: la operación va solo en el primer subtrazado de cada componente. */
export function trazadoPsd(t: Trazado): BezierPath[] {
  return componentes(t).flatMap((indices, n) => indices.map((i, k): BezierPath => {
    const s = t[i]
    return {
      open: !s.cerrado,
      fillRule: 'even-odd',
      ...(k === 0 && { operation: OPERACION_PSD[n === 0 ? 'unir' : s.op ?? 'unir'] }),
      knots: s.anclas.map((a) => {
        const e = a.ent ?? a, sal = a.sal ?? a
        return { linked: !!a.suave, points: [e.x, e.y, a.x, a.y, sal.x, sal.y] }
      }),
    }
  }))
}

/** Solo el color liso y el contorno continuo se conservan con fidelidad como vector. */
export const formaComoVector = (f: DatosForma) =>
  (f.relleno.tipo === 'color' || (f.relleno.tipo === 'ninguno' && !!f.contorno)) && (!f.contorno || f.contorno.guiones === 'continuo')

function vectoresPsd(c: Capa): Partial<Layer> {
  const v = c.mascaraVectorial
  if (v) return { vectorMask: { paths: trazadoPsd(v.trazado), disable: !v.activa } }
  const f = c.forma
  if (!f || !formaComoVector(f)) return {}
  const color = rgb(f.relleno.tipo === 'color' ? f.relleno.color : '#000000')
  const k = f.contorno
  return {
    vectorMask: { paths: trazadoPsd(f.trazado) },
    vectorFill: { type: 'color', color },
    ...(k && {
      vectorStroke: {
        strokeEnabled: true, fillEnabled: f.relleno.tipo === 'color', lineWidth: px(k.grosor),
        lineCapType: k.remate, lineJoinType: k.union,
        lineAlignment: ({ interior: 'inside', centro: 'center', exterior: 'outside' } as const)[k.posicion],
        content: { type: 'color', color: rgb(k.color) },
      },
    }),
  }
}

export function capaPsd(c: Capa, gris = mascaraEnGris): Layer {
  const bloqueada = c.bloqueada
  const m = c.mascara
  return {
    name: c.nombre,
    ...(!c.tipo && { left: c.x, top: c.y, right: c.x + c.lienzo.width, bottom: c.y + c.lienzo.height, canvas: c.lienzo }),
    opacity: c.opacidad,
    hidden: !c.visible,
    blendMode: c.tipo === 'grupo' && c.pasar !== false ? 'pass through' : MODOS[c.modo].psd,
    transparencyProtected: bloqueada,
    protected: { transparency: bloqueada, composite: bloqueada, position: bloqueada },
    ...(c.estilos && { effects: efectosPsd(c.estilos) }),
    ...(c.recorte && { clipping: true }),
    ...vectoresPsd(c),
    ...(m && {
      mask: {
        left: m.x, top: m.y, right: m.x + m.lienzo.width, bottom: m.y + m.lienzo.height,
        defaultColor: m.fondo, disabled: !m.activa, positionRelativeToLayer: false, canvas: gris(m),
      },
    }),
  }
}

function hijosPsd(nodos: readonly Nodo[], gris: typeof mascaraEnGris): Layer[] {
  return nodos.flatMap(({ capa, hijos }): Layer[] => {
    if (capa.tipo === 'grupo') return [{ ...capaPsd(capa, gris), opened: !capa.plegado, children: hijosPsd(hijos, gris) }]
    if (capa.tipo !== 'ajuste') return [capaPsd(capa, gris)]
    const adjustment = ajustePsd(capa.ajuste!)
    return adjustment ? [{ ...capaPsd(capa, gris), adjustment }] : []
  })
}

/** Lo que el PSD no conservará tal cual, para decirlo antes de exportar. */
export function avisosPsd(doc: Documento): string[] {
  const avisos: string[] = []
  const perdidos = doc.capas.filter((c) => c.ajuste && !ajustePsd(c.ajuste))
  if (perdidos.length) {
    avisos.push(`Estos ajustes no tienen equivalente fiable y no se incluirán como capas (la imagen compuesta del archivo sí los muestra): ${perdidos.map((c) => `«${c.nombre}» (${nombreDeAjuste(c.ajuste!.filtro)})`).join(', ')}.`)
  }
  if (doc.capas.some((c) => c.texto)) avisos.push('Las capas de texto se exportan como píxeles: no serán texto editable.')
  if (doc.capas.some((c) => tieneEstilos(c.estilos))) {
    avisos.push('Los estilos se exportan como efectos editables; otro editor puede dibujar sombras, resplandores y trazos con pequeñas diferencias.')
  }
  const formas = doc.capas.filter((c) => c.forma)
  if (formas.some((c) => !formaComoVector(c.forma!) || c.mascaraVectorial)) {
    avisos.push('Las formas con degradado, motivo, guiones, sin relleno ni contorno o con máscara vectorial se exportan como píxeles.')
  }
  if (formas.some((c) => formaComoVector(c.forma!) && !c.mascaraVectorial)) {
    avisos.push('Las demás formas van como vector; otro editor puede dibujar el contorno con pequeñas diferencias.')
  }
  return avisos
}

/** Las capas van de abajo arriba, como en el documento. El texto se exporta como píxeles. */
export function construirPsd(doc: Documento, compuesto: HTMLCanvasElement, gris = mascaraEnGris): Psd {
  const guardados = doc.trazados?.filter((t) => !t.enUso && t.trazado.length)
  const enUso = doc.trazados?.find((t) => t.enUso && t.trazado.length)
  return {
    width: doc.ancho, height: doc.alto, canvas: compuesto, children: hijosPsd(arbol(doc.capas), gris),
    ...((guardados?.length || enUso) && {
      imageResources: {
        ...(guardados?.length && { savedPaths: guardados.map((t) => ({ name: t.nombre, paths: trazadoPsd(t.trazado) })) }),
        ...(enUso && { workPath: { paths: trazadoPsd(enUso.trazado) } }),
      },
    }),
  }
}

export async function generarPsd(doc: Documento): Promise<Blob> {
  let escribir: typeof import('ag-psd').writePsd
  try {
    escribir = (await import('ag-psd')).writePsd
  } catch {
    throw new Error('No se pudo cargar el exportador PSD. Recarga la página e inténtalo de nuevo.')
  }
  const datos = escribir(construirPsd(doc, aplanar(doc)), { noBackground: true })
  return new Blob([datos], { type: 'image/vnd.adobe.photoshop' })
}

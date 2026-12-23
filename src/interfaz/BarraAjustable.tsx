import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'
import { Desplegable } from './Desplegable.tsx'

export interface Pieza { clave: string; nodo: ReactNode }

interface Props {
  nombre: string
  /** Siempre a la vista, a la izquierda. */
  cabeza: ReactNode
  /** Lo que no quepa pasa, desde el final, a «Más opciones». */
  piezas: readonly Pieza[]
  /** Siempre a la vista, a la derecha (Aplicar, Cancelar…). */
  fijas?: ReactNode
  ayuda?: string
}

/** Ancho del botón «Más opciones» y separación entre piezas, como en la hoja de estilos. */
const BOTON = 28
const HUECO = 10

/** Cuántas piezas caben; una pieza vacía (ancho 0) no ocupa nada. */
export function cuantasCaben(anchos: readonly number[], disponible: number): number {
  const total = anchos.reduce((n, a) => n + (a ? a + HUECO : 0), 0)
  if (total - HUECO <= disponible) return anchos.length
  const limite = disponible - BOTON - HUECO
  let usado = 0, n = 0
  while (n < anchos.length && usado + anchos[n] <= limite) usado += anchos[n] + (anchos[n++] ? HUECO : 0)
  return n
}

export function BarraAjustable({ nombre, cabeza, piezas, fijas, ayuda }: Props) {
  const zona = useRef<HTMLDivElement>(null)
  const [caben, setCaben] = useState(piezas.length)

  const medir = () => {
    const z = zona.current
    if (!z) return
    const hijos = [...z.querySelectorAll<HTMLElement>(':scope > .pieza')]
    const boton = z.parentElement!.querySelector<HTMLElement>(':scope > .mas-opciones')
    const disponible = z.clientWidth + (boton ? boton.offsetWidth + HUECO : 0)
    const n = cuantasCaben(hijos.map((h) => h.offsetWidth), disponible)
    const nuevo = n >= hijos.length ? piezas.length : n
    if (nuevo !== Math.min(caben, piezas.length)) setCaben(nuevo)
  }
  useLayoutEffect(medir)
  const ultima = useRef(medir)
  ultima.current = medir
  useEffect(() => {
    const observador = new ResizeObserver(() => ultima.current())
    observador.observe(zona.current!)
    return () => observador.disconnect()
  }, [])

  const fuera = piezas.slice(caben)
  return (
    <div className="barra-opciones" role="toolbar" aria-label={`Opciones de ${nombre}`}>
      {cabeza}
      <div className="zona-opciones" ref={zona}>
        {piezas.map((p, i) => (
          <div key={p.clave} className={i < caben ? 'pieza' : 'pieza fuera'} inert={i >= caben}>{p.nodo}</div>
        ))}
        {ayuda && fuera.length === 0 && <span className="ayuda" title={ayuda}>{ayuda}</span>}
      </div>
      {fuera.length > 0 && (
        <div className="mas-opciones">
          <Desplegable etiqueta="Más opciones" clase="boton-icono" boton={<Ellipsis size={16} />}>
            {fuera.map((p) => <div key={p.clave} className="pieza">{p.nodo}</div>)}
          </Desplegable>
        </div>
      )}
      {fijas}
    </div>
  )
}

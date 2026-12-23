import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  etiqueta: string
  /** Lo que se ve dentro del botón. */
  boton: ReactNode
  clase?: string
  titulo?: string
  children: ReactNode
}

/** Botón con panel flotante: Esc cierra y devuelve el foco; un clic fuera también cierra. */
export function Desplegable({ etiqueta, boton, clase = 'boton', titulo, children }: Props) {
  const [abierto, setAbierto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const disparador = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const p = panel.current
    if (!abierto || !p) return
    // Debajo del botón y sin salirse de la ventana.
    const r = disparador.current!.getBoundingClientRect()
    p.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - p.offsetWidth - 4))}px`
    p.style.top = `${r.bottom + 4}px`
    p.style.maxHeight = `${window.innerHeight - r.bottom - 12}px`
  })

  useEffect(() => {
    if (!abierto) return
    panel.current?.querySelector<HTMLElement>('button, input, select, [tabindex="0"]')?.focus()
    const fuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false)
    }
    window.addEventListener('pointerdown', fuera, true)
    return () => window.removeEventListener('pointerdown', fuera, true)
  }, [abierto])

  return (
    <div
      ref={raiz}
      className="desplegable"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !abierto) return
        e.preventDefault()
        e.stopPropagation()
        setAbierto(false)
        disparador.current?.focus()
      }}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAbierto(false) }}
    >
      <button
        ref={disparador} type="button" className={clase} aria-haspopup="dialog" aria-expanded={abierto}
        aria-label={etiqueta} title={titulo ?? etiqueta} onClick={() => setAbierto(!abierto)}
      >
        {boton}
      </button>
      {abierto && <div ref={panel} className="panel-desplegable" role="dialog" aria-label={etiqueta}>{children}</div>}
    </div>
  )
}

import { useEffect, useRef, type ReactNode } from 'react'

interface Props { titulo: string; alCerrar: () => void; clase?: string; children: ReactNode }

/** Diálogo modal nativo: atrapa el foco y se cierra con Esc. */
export function Ventana({ titulo, alCerrar, clase, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className={clase} aria-label={titulo} onCancel={(e) => { e.preventDefault(); alCerrar() }}>
      <h2>{titulo}</h2>
      {children}
    </dialog>
  )
}

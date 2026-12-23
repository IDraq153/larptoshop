import { ChevronDown, ChevronRight } from 'lucide-react'

export function CabeceraPanel({ titulo, plegado, alPulsar }: { titulo: string; plegado: boolean; alPulsar: () => void }) {
  const Flecha = plegado ? ChevronRight : ChevronDown
  return (
    <h2 className="cabecera-panel">
      <button aria-expanded={!plegado} onClick={alPulsar}>
        <Flecha size={16} aria-hidden="true" />
        {titulo}
      </button>
    </h2>
  )
}

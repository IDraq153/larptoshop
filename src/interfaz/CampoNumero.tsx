import { useState } from 'react'

interface Props {
  valor: number
  min: number
  max: number
  etiqueta: string
  alCambiar: (n: number) => void
  /** Cifras decimales admitidas. */
  decimales?: number
}

/** Campo numérico que permite escribir libremente y ajusta el valor al salir. */
export function CampoNumero({ valor, min, max, etiqueta, alCambiar, decimales = 0 }: Props) {
  const [borrador, setBorrador] = useState<string | null>(null)
  const redondear = (n: number) => Math.round(n * 10 ** decimales) / 10 ** decimales
  return (
    <input
      type="number"
      min={min}
      max={max}
      aria-label={etiqueta}
      step={decimales ? 'any' : 1}
      value={borrador ?? redondear(valor)}
      onChange={(e) => {
        setBorrador(e.target.value)
        const n = redondear(Number(e.target.value))
        if (e.target.value !== '' && n >= min && n <= max) alCambiar(n)
      }}
      onBlur={() => {
        if (borrador !== null && borrador !== '') alCambiar(Math.min(max, Math.max(min, redondear(Number(borrador)))))
        setBorrador(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

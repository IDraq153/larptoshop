import { useState } from 'react'
import { NIVEL_NEUTRO, type Canal, type Nivel, type Niveles as Valor } from '../filtros/niveles.filtro.ts'
import type { Histograma } from '../filtros/proceso.ts'
import { GraficoHistograma, SelectorCanal } from './Histograma.tsx'

interface Props { valor: Valor; histograma: Histograma | null; alCambiar: (v: Valor) => void }

const CAMPOS: { clave: keyof Nivel; nombre: string; min: number; max: number; paso: number }[] = [
  { clave: 'negro', nombre: 'Entrada: negro', min: 0, max: 254, paso: 1 },
  { clave: 'gamma', nombre: 'Entrada: gamma', min: 0.1, max: 9.99, paso: 0.01 },
  { clave: 'blanco', nombre: 'Entrada: blanco', min: 1, max: 255, paso: 1 },
  { clave: 'salidaNegro', nombre: 'Salida: negro', min: 0, max: 255, paso: 1 },
  { clave: 'salidaBlanco', nombre: 'Salida: blanco', min: 0, max: 255, paso: 1 },
]

export function Niveles({ valor, histograma, alCambiar }: Props) {
  const [canal, setCanal] = useState<Canal>('rgb')
  const nivel = valor[canal] ?? NIVEL_NEUTRO

  function fijar(clave: keyof Nivel, texto: string, min: number, max: number) {
    let v = Number(texto)
    if (texto === '' || !Number.isFinite(v)) return
    v = Math.min(max, Math.max(min, v))
    // Las entradas no pueden cruzarse.
    if (clave === 'negro') v = Math.min(v, nivel.blanco - 1)
    if (clave === 'blanco') v = Math.max(v, nivel.negro + 1)
    alCambiar({ ...valor, [canal]: { ...nivel, [clave]: v } })
  }

  return (
    <>
      <SelectorCanal canal={canal} alCambiar={setCanal} />
      <svg className="grafico histograma" viewBox="0 0 256 100" preserveAspectRatio="none" aria-hidden="true">
        {histograma && <GraficoHistograma cuentas={histograma[canal]} />}
        <line className="marca-negro" x1={nivel.negro} x2={nivel.negro} y1={0} y2={100} />
        <line className="marca-blanco" x1={nivel.blanco} x2={nivel.blanco} y1={0} y2={100} />
      </svg>
      {CAMPOS.map((c) => (
        <div className="parametro" key={c.clave}>
          <span>{c.nombre}</span>
          <input type="range" min={c.min} max={c.max} step={c.paso} value={nivel[c.clave]} aria-label={c.nombre} onChange={(e) => fijar(c.clave, e.target.value, c.min, c.max)} />
          <input type="number" min={c.min} max={c.max} step={c.paso} value={nivel[c.clave]} aria-label={`${c.nombre}, valor`} onChange={(e) => fijar(c.clave, e.target.value, c.min, c.max)} />
        </div>
      ))}
    </>
  )
}

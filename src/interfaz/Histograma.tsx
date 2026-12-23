import type { Canal } from '../filtros/niveles.filtro.ts'

/** Barras de un histograma dentro de un SVG de 256 × 100. */
export function GraficoHistograma({ cuentas }: { cuentas: Uint32Array }) {
  // Escala con el penúltimo máximo para que un fondo liso no aplaste el resto.
  const orden = [...cuentas].sort((a, b) => b - a)
  const tope = Math.max(1, orden[2] * 1.2)
  let trazo = 'M0 100'
  cuentas.forEach((n, i) => {
    const y = 100 - Math.min(100, (n / tope) * 100)
    trazo += `L${i} ${y.toFixed(1)}L${i + 1} ${y.toFixed(1)}`
  })
  return <path className="barras" d={`${trazo}L256 100Z`} />
}

export function SelectorCanal({ canal, alCambiar }: { canal: Canal; alCambiar: (c: Canal) => void }) {
  return (
    <label className="opcion">
      Canal
      <select value={canal} onChange={(e) => alCambiar(e.target.value as Canal)}>
        <option value="rgb">RGB</option>
        <option value="r">Rojo</option>
        <option value="g">Verde</option>
        <option value="b">Azul</option>
      </select>
    </label>
  )
}

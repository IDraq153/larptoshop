import { useRef, useState } from 'react'
import type { Curvas as Valor } from '../filtros/curvas.filtro.ts'
import type { Canal } from '../filtros/niveles.filtro.ts'
import { tablaDeCurva } from '../filtros/interpolacion.ts'
import { anadirPunto, huecoMayor, moverPunto, quitarPunto } from '../filtros/puntos.ts'
import type { Histograma } from '../filtros/proceso.ts'
import { GraficoHistograma, SelectorCanal } from './Histograma.tsx'

interface Props { valor: Valor; histograma: Histograma | null; alCambiar: (v: Valor) => void }

export function Curvas({ valor, histograma, alCambiar }: Props) {
  const [canal, setCanal] = useState<Canal>('rgb')
  const [elegido, setElegido] = useState(0)
  const svg = useRef<SVGSVGElement>(null)
  const arrastrando = useRef<number | null>(null)
  const puntos = valor[canal]
  const i = Math.min(elegido, puntos.length - 1)
  const tabla = tablaDeCurva(puntos)
  const fijar = (nuevos: Valor[Canal]) => alCambiar({ ...valor, [canal]: nuevos })

  function coordenadas(e: React.PointerEvent) {
    const r = svg.current!.getBoundingClientRect()
    // El área de 256 unidades tiene un margen de 8 a cada lado para los tiradores.
    const x = ((e.clientX - r.left) / r.width) * 272 - 8
    const y = 255 - (((e.clientY - r.top) / r.height) * 272 - 8)
    return { x, y }
  }

  function enfocar(k: number) {
    setElegido(k)
    requestAnimationFrame(() => svg.current?.querySelectorAll<SVGCircleElement>('circle')[k]?.focus())
  }

  function anadir(x: number, y: number) {
    const r = anadirPunto(puntos, x, y)
    fijar(r.puntos)
    enfocar(r.indice)
    return r.indice
  }

  function quitar(k: number) {
    fijar(quitarPunto(puntos, k))
    enfocar(Math.max(0, k - 1))
  }

  function teclado(e: React.KeyboardEvent, k: number) {
    const n = e.shiftKey ? 10 : 1
    const d: Record<string, [number, number]> = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, n], ArrowDown: [0, -n] }
    if (d[e.key]) fijar(moverPunto(puntos, k, puntos[k][0] + d[e.key][0], puntos[k][1] + d[e.key][1]))
    else if (e.key === 'Delete' || e.key === 'Backspace') quitar(k)
    else if (e.key === 'Insert' || e.key === '+') anadir(huecoMayor(puntos), tabla[huecoMayor(puntos)])
    else return
    e.preventDefault()
  }

  return (
    <>
      <SelectorCanal canal={canal} alCambiar={(c) => { setCanal(c); setElegido(0) }} />
      <svg
        ref={svg}
        className="grafico curvas"
        viewBox="-8 -8 272 272"
        role="group"
        aria-label="Editor de la curva. Flechas mueven el punto, Supr lo quita, la tecla más añade otro."
        onPointerDown={(e) => {
          e.preventDefault()
          const { x, y } = coordenadas(e)
          const cerca = puntos.findIndex((p) => Math.abs(p[0] - x) < 9 && Math.abs(p[1] - y) < 9)
          e.currentTarget.setPointerCapture(e.pointerId)
          if (cerca >= 0) {
            arrastrando.current = cerca
            enfocar(cerca)
          } else arrastrando.current = anadir(x, y)
        }}
        onPointerMove={(e) => {
          const k = arrastrando.current
          if (k === null) return
          const { x, y } = coordenadas(e)
          fijar(moverPunto(puntos, k, x, y))
        }}
        onPointerUp={() => { arrastrando.current = null }}
        onPointerCancel={() => { arrastrando.current = null }}
        onDoubleClick={(e) => {
          const { x, y } = coordenadas(e as unknown as React.PointerEvent)
          const cerca = puntos.findIndex((p) => Math.abs(p[0] - x) < 9 && Math.abs(p[1] - y) < 9)
          if (cerca > 0 && cerca < puntos.length - 1) quitar(cerca)
        }}
      >
        <rect className="fondo" x={0} y={0} width={256} height={256} />
        {histograma && (
          <g transform="scale(1 2.56)"><GraficoHistograma cuentas={histograma[canal]} /></g>
        )}
        <path className="guias" d="M64 0V256M128 0V256M192 0V256M0 64H256M0 128H256M0 192H256M0 256L256 0" />
        <polyline className="linea-curva" points={Array.from(tabla, (v, x) => `${x},${255 - v}`).join(' ')} />
        {puntos.map((p, k) => (
          <circle
            key={k}
            cx={p[0]}
            cy={255 - p[1]}
            r={6}
            className={k === i ? 'elegido' : undefined}
            tabIndex={k === i ? 0 : -1}
            role="button"
            aria-label={`Punto ${k + 1} de ${puntos.length}: entrada ${p[0]}, salida ${p[1]}`}
            onFocus={() => setElegido(k)}
            onKeyDown={(e) => teclado(e, k)}
          />
        ))}
      </svg>
      <div className="punto-curva">
        <label>
          Punto
          <select value={i} onChange={(e) => setElegido(Number(e.target.value))}>
            {puntos.map((_, k) => <option key={k} value={k}>{k + 1}</option>)}
          </select>
        </label>
        <label>
          Entrada
          <input type="number" min={0} max={255} value={puntos[i][0]} onChange={(e) => e.target.value !== '' && fijar(moverPunto(puntos, i, Number(e.target.value), puntos[i][1]))} />
        </label>
        <label>
          Salida
          <input type="number" min={0} max={255} value={puntos[i][1]} onChange={(e) => e.target.value !== '' && fijar(moverPunto(puntos, i, puntos[i][0], Number(e.target.value)))} />
        </label>
      </div>
      <div className="acciones-curva">
        <button type="button" className="boton" onClick={() => anadir(huecoMayor(puntos), tabla[huecoMayor(puntos)])}>Añadir punto</button>
        <button type="button" className="boton" disabled={i <= 0 || i >= puntos.length - 1} onClick={() => quitar(i)}>Quitar punto</button>
      </div>
    </>
  )
}

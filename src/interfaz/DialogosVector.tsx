// Medidas de una forma, trazado desde la selección y color de una capa de forma.
import { useState, type FormEvent } from 'react'
import { Ventana } from './Ventana.tsx'
import { ControlesDeRelleno } from './OpcionesVector.tsx'
import { DEFINICIONES, crearFigura, figuraDe } from '../herramientas/vector/formas.ts'
import { seleccionATrazado } from '../trazado/acciones.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto } from '../nucleo/tipos.ts'

const ultimas: Record<string, [string, string]> = {}

export function Medidas({ editor, herramienta, en }: { editor: Editor; herramienta: string; en: Punto }) {
  const def = DEFINICIONES.find((d) => d.id === herramienta)!
  const linea = def.tipo === 'linea'
  const [ancho, setAncho] = useState(ultimas[herramienta]?.[0] ?? '100')
  const [alto, setAlto] = useState(ultimas[herramienta]?.[1] ?? (linea ? '0' : '100'))
  const [centro, setCentro] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cerrar = () => editor.abrirDialogo(null)

  function crear(e: FormEvent) {
    e.preventDefault()
    const w = Number(ancho), h = Number(alto)
    const valido = linea ? Math.abs(w) <= 30000 && Math.abs(h) <= 30000 && Math.hypot(w, h) >= 1 : w >= 1 && h >= 1 && w <= 30000 && h <= 30000
    if (!valido) return setError(linea ? 'Escribe un desplazamiento de al menos 1 px.' : 'Escribe medidas entre 1 y 30000 px.')
    ultimas[herramienta] = [ancho, alto]
    cerrar()
    const caja = { x: en.x - (centro ? w / 2 : 0), y: en.y - (centro ? h / 2 : 0), ancho: w, alto: h }
    const a = { x: caja.x, y: caja.y }
    crearFigura(editor, herramienta, def.nombre, figuraDe(editor, herramienta, def.tipo, caja, a, { x: a.x + w, y: a.y + h }))
  }

  return (
    <Ventana titulo={`Crear ${def.nombre.toLowerCase()}`} alCerrar={cerrar}>
      <form onSubmit={crear} noValidate>
        <label>{linea ? 'Desplazamiento horizontal (px)' : 'Anchura (px)'}<input type="number" autoFocus value={ancho} onChange={(e) => setAncho(e.target.value)} /></label>
        <label>{linea ? 'Desplazamiento vertical (px)' : 'Altura (px)'}<input type="number" value={alto} onChange={(e) => setAlto(e.target.value)} /></label>
        <label className="opcion">
          <input type="checkbox" checked={centro} onChange={(e) => setCentro(e.target.checked)} />
          Desde el centro
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Crear</button>
        </div>
      </form>
    </Ventana>
  )
}

export function TrazadoDeSeleccion({ editor }: { editor: Editor }) {
  const [tolerancia, setTolerancia] = useState('2')
  const [error, setError] = useState<string | null>(null)
  const cerrar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const n = Number(tolerancia)
    if (!(n >= 0.5 && n <= 10)) return setError('Escribe una tolerancia entre 0,5 y 10 px.')
    cerrar()
    seleccionATrazado(editor, n)
  }

  return (
    <Ventana titulo="Crear trazado desde la selección" alCerrar={cerrar}>
      <form onSubmit={aplicar} noValidate>
        <label>Tolerancia (px)<input type="number" autoFocus min={0.5} max={10} step={0.5} value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} /></label>
        {!editor.documento.seleccion && <p className="nota">No hay ninguna selección.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal" disabled={!editor.documento.seleccion}>Crear trazado</button>
        </div>
      </form>
    </Ventana>
  )
}

export function ColorForma({ editor, capaId }: { editor: Editor; capaId: string }) {
  const [antes] = useState(() => editor.documento.capas.find((c) => c.id === capaId)?.forma?.relleno)
  const actual = editor.visible.capas.find((c) => c.id === capaId)?.forma?.relleno
  if (!actual || !antes) return null
  const aceptar = () => {
    editor.confirmarAjuste()
    editor.dialogo = null
    editor.notificar()
  }
  const cancelar = () => {
    editor.descartarPrevia()
    editor.dialogo = null
    editor.notificar()
  }
  return (
    <Ventana titulo="Relleno de la forma" alCerrar={cancelar}>
      <form onSubmit={(e) => { e.preventDefault(); aceptar() }}>
        <ControlesDeRelleno editor={editor} relleno={actual} fijar={(relleno) => editor.fijarAspecto({ relleno }, true)} />
        <div className="botones">
          <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
          <button type="submit" className="boton-principal">Aceptar</button>
        </div>
      </form>
    </Ventana>
  )
}

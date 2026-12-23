import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { buscarFiltro } from '../filtros/indice.ts'
import { abrirSesion, type SesionFiltro } from '../filtros/sesion.ts'
import { valoresIniciales, type DefParametro, type Parametros } from '../filtros/tipos.ts'
import type { Histograma } from '../filtros/proceso.ts'
import type { Niveles as ValorNiveles } from '../filtros/niveles.filtro.ts'
import type { Curvas as ValorCurvas } from '../filtros/curvas.filtro.ts'
import { Niveles } from './Niveles.tsx'
import { Curvas } from './Curvas.tsx'

interface PropsControl {
  def: DefParametro
  valor: unknown
  histograma: Histograma | null
  alCambiar: (v: unknown) => void
}

export function Control({ def, valor, histograma, alCambiar }: PropsControl) {
  if (def.tipo === 'niveles') return <Niveles valor={valor as ValorNiveles} histograma={histograma} alCambiar={alCambiar} />
  if (def.tipo === 'curvas') return <Curvas valor={valor as ValorCurvas} histograma={histograma} alCambiar={alCambiar} />
  const n = valor as number
  const fijar = (texto: string) => {
    const v = Number(texto)
    if (texto !== '' && Number.isFinite(v)) alCambiar(Math.min(def.max, Math.max(def.min, v)))
  }
  const comunes = { min: def.min, max: def.max, step: def.paso ?? 1, value: n }
  return (
    <div className="parametro">
      <span>{def.etiqueta}{def.sufijo ? ` (${def.sufijo})` : ''}</span>
      <input type="range" {...comunes} aria-label={def.etiqueta} onChange={(e) => fijar(e.target.value)} />
      <input type="number" {...comunes} aria-label={`${def.etiqueta}, valor`} onChange={(e) => fijar(e.target.value)} />
    </div>
  )
}

/** Panel lateral no modal: la imagen sigue a la vista y se puede desplazar y ampliar. */
export function DialogoFiltro({ editor, id }: { editor: Editor; id: string }) {
  const filtro = buscarFiltro(id)
  const [parametros, setParametros] = useState<Parametros>(() => valoresIniciales(filtro))
  const [ver, setVer] = useState(true)
  const [histograma, setHistograma] = useState<Histograma | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [sesion, setSesion] = useState<SesionFiltro | null>(null)
  const panel = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const s = abrirSesion(editor, filtro, { alHistograma: setHistograma, alOcupado: setOcupado })
    if (!s) {
      editor.abrirDialogo(null)
      editor.avisar('La capa está demasiado lejos del lienzo. Acércala con la herramienta Mover.')
      return
    }
    setSesion(s)
    panel.current?.querySelector<HTMLElement>('input, select, [tabindex="0"]')?.focus()
    return () => s.cerrar()
  }, [editor, filtro])

  useEffect(() => {
    if (!sesion || aplicando) return
    if (ver) sesion.previsualizar(parametros)
    else sesion.quitarVista()
  }, [sesion, parametros, ver, aplicando])

  const cancelar = () => editor.abrirDialogo(null)

  async function aplicar(e: FormEvent) {
    e.preventDefault()
    if (!sesion || aplicando) return
    setAplicando(true)
    try {
      await sesion.aplicar(parametros)
      if (editor.dialogo?.tipo === 'filtro') editor.abrirDialogo(null)
    } catch (err) {
      editor.avisar(err instanceof Error ? err.message : 'No se pudo aplicar el filtro.')
      setAplicando(false)
    }
  }

  return (
    <form
      ref={panel}
      className="panel-filtro"
      role="dialog"
      aria-label={filtro.nombre}
      onSubmit={aplicar}
      noValidate
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelar()
        } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault()
          e.currentTarget.requestSubmit()
        }
      }}
    >
      <h2>{filtro.nombre}</h2>
      <fieldset disabled={aplicando}>
        {filtro.parametros.map((def) => (
          <Control
            key={def.clave}
            def={def}
            valor={parametros[def.clave]}
            histograma={histograma}
            alCambiar={(v) => setParametros((p) => ({ ...p, [def.clave]: v }))}
          />
        ))}
        <label className="opcion">
          <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
          Vista previa
        </label>
        {sesion && sesion.factor < 1 && <p className="nota">Vista previa a resolución reducida; al aplicar se procesa a tamaño completo.</p>}
      </fieldset>
      <p className="estado-filtro" role="status">{aplicando ? 'Aplicando…' : ocupado ? 'Calculando…' : ''}</p>
      <div className="botones">
        <button type="button" className="boton" disabled={aplicando} onClick={() => setParametros(valoresIniciales(filtro))}>Restablecer</button>
        <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
        <button type="submit" className="boton-principal" disabled={aplicando || !sesion}>Aplicar</button>
      </div>
    </form>
  )
}

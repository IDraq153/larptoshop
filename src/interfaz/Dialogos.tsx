import { lazy, Suspense, useState, type FormEvent } from 'react'
import { documentoNuevo, type Editor } from '../nucleo/editor.ts'
import { errorDeMedidas } from '../nucleo/lienzo.ts'
import { redimensionarDocumento, rotarDocumento } from '../imagen/operaciones.ts'
import { Ventana } from './Ventana.tsx'

// Solo se descarga al usarlo.
const RellenoContenido = lazy(() => import('./DialogoRellenoContenido.tsx').then((m) => ({ default: m.DialogoRellenoContenido })))

const perezoso = <P,>(cargar: () => Promise<React.ComponentType<P>>) => lazy(() => cargar().then((componente) => ({ default: componente })))
const Exportar = perezoso(() => import('./DialogoExportar.tsx').then((m) => m.Exportar))
const DialogoFiltro = perezoso(() => import('./DialogoFiltro.tsx').then((m) => m.DialogoFiltro))
const DialogoAjuste = perezoso(() => import('./DialogoAjuste.tsx').then((m) => m.DialogoAjuste))
const DialogoEstilos = perezoso(() => import('./DialogoEstilos.tsx').then((m) => m.DialogoEstilos))
const DialogoAtajos = perezoso(() => import('./DialogoAtajos.tsx').then((m) => m.DialogoAtajos))
const Modificar = perezoso(() => import('./DialogosSeleccion.tsx').then((m) => m.Modificar))
const GamaDeColores = perezoso(() => import('./DialogosSeleccion.tsx').then((m) => m.GamaDeColores))
const GuardarSeleccion = perezoso(() => import('./DialogosSeleccion.tsx').then((m) => m.GuardarSeleccion))
const CargarSeleccion = perezoso(() => import('./DialogosSeleccion.tsx').then((m) => m.CargarSeleccion))
const Rellenar = perezoso(() => import('./DialogosSeleccion.tsx').then((m) => m.Rellenar))
const Medidas = lazy(() => import('./DialogosVector.tsx').then((m) => ({ default: m.Medidas })))
const TrazadoDeSeleccion = lazy(() => import('./DialogosVector.tsx').then((m) => ({ default: m.TrazadoDeSeleccion })))
const ColorForma = lazy(() => import('./DialogosVector.tsx').then((m) => ({ default: m.ColorForma })))

const Degradados = lazy(() => import('./DialogoDegradado.tsx'))

function Nuevo({ editor }: { editor: Editor }) {
  const [ancho, setAncho] = useState('1280')
  const [alto, setAlto] = useState('800')
  const [fondo, setFondo] = useState<'blanco' | 'transparente'>('blanco')
  const [error, setError] = useState<string | null>(null)
  const cerrar = () => editor.abrirDialogo(null)

  function crear(e: FormEvent) {
    e.preventDefault()
    const w = Number(ancho), h = Number(alto)
    const fallo = errorDeMedidas(w, h)
    if (fallo) return setError(fallo)
    cerrar()
    editor.siSePuedeDescartar(() => editor.reemplazarDocumento(documentoNuevo(w, h, fondo), 'Lienzo nuevo'))
  }

  return (
    <Ventana titulo="Nuevo lienzo" alCerrar={cerrar}>
      <form onSubmit={crear} noValidate>
        <label>Ancho (px)<input type="number" autoFocus value={ancho} onChange={(e) => setAncho(e.target.value)} /></label>
        <label>Alto (px)<input type="number" value={alto} onChange={(e) => setAlto(e.target.value)} /></label>
        <label>
          Fondo
          <select value={fondo} onChange={(e) => setFondo(e.target.value as typeof fondo)}>
            <option value="blanco">Blanco</option>
            <option value="transparente">Transparente</option>
          </select>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Crear lienzo</button>
        </div>
      </form>
    </Ventana>
  )
}

function Redimensionar({ editor }: { editor: Editor }) {
  const { ancho: w0, alto: h0 } = editor.documento
  const [ancho, setAncho] = useState(String(w0))
  const [alto, setAlto] = useState(String(h0))
  const [proporcion, setProporcion] = useState(true)
  const [suave, setSuave] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const cerrar = () => editor.abrirDialogo(null)

  function cambiar(lado: 'ancho' | 'alto', texto: string) {
    ;(lado === 'ancho' ? setAncho : setAlto)(texto)
    const n = Number(texto)
    if (!proporcion || !(n > 0)) return
    if (lado === 'ancho') setAlto(String(Math.max(1, Math.round((n * h0) / w0))))
    else setAncho(String(Math.max(1, Math.round((n * w0) / h0))))
  }

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const w = Number(ancho), h = Number(alto)
    const fallo = errorDeMedidas(w, h)
    if (fallo) return setError(fallo)
    cerrar()
    if (w !== w0 || h !== h0) editor.operarImagen('Redimensionar imagen', (d) => redimensionarDocumento(d, w, h, suave))
  }

  return (
    <Ventana titulo="Redimensionar imagen" alCerrar={cerrar}>
      <form onSubmit={aplicar} noValidate>
        <label>Ancho (px)<input type="number" autoFocus value={ancho} onChange={(e) => cambiar('ancho', e.target.value)} /></label>
        <label>Alto (px)<input type="number" value={alto} onChange={(e) => cambiar('alto', e.target.value)} /></label>
        <label className="casilla">
          <input
            type="checkbox"
            checked={proporcion}
            onChange={(e) => {
              setProporcion(e.target.checked)
              if (e.target.checked && Number(ancho) > 0) setAlto(String(Math.max(1, Math.round((Number(ancho) * h0) / w0))))
            }}
          />
          Mantener la proporción
        </label>
        <label>
          Remuestreo
          <select value={suave ? 'suave' : 'nitido'} onChange={(e) => setSuave(e.target.value === 'suave')}>
            <option value="suave">Suavizado</option>
            <option value="nitido">Píxel nítido</option>
          </select>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Redimensionar</button>
        </div>
      </form>
    </Ventana>
  )
}

function Rotar({ editor }: { editor: Editor }) {
  const [grados, setGrados] = useState('15')
  const [error, setError] = useState<string | null>(null)
  const cerrar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const g = Number(grados)
    if (grados === '' || !Number.isFinite(g) || Math.abs(g) > 360) return setError('Escribe un ángulo entre -360 y 360 grados.')
    cerrar()
    if (g % 360) editor.operarImagen('Rotar imagen', (d) => rotarDocumento(d, g))
  }

  return (
    <Ventana titulo="Rotar en ángulo libre" alCerrar={cerrar}>
      <form onSubmit={aplicar} noValidate>
        <label>Ángulo en grados (positivo: a la derecha)<input type="number" step="0.1" autoFocus value={grados} onChange={(e) => setGrados(e.target.value)} /></label>
        <p className="nota">El lienzo crece para que quepa toda la imagen.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Rotar</button>
        </div>
      </form>
    </Ventana>
  )
}

export function Dialogos({ editor }: { editor: Editor }) {
  const d = editor.dialogo
  if (!d) return null
  return <Suspense fallback={null}><Elegido editor={editor} d={d} /></Suspense>
}

function Elegido({ editor, d }: { editor: Editor; d: NonNullable<Editor['dialogo']> }) {
  switch (d.tipo) {
    case 'nuevo': return <Nuevo editor={editor} />
    case 'exportar': return <Exportar editor={editor} />
    case 'atajos': return <DialogoAtajos editor={editor} />
    case 'redimensionar': return <Redimensionar editor={editor} />
    case 'rotar': return <Rotar editor={editor} />
    case 'filtro': return <DialogoFiltro key={d.id} editor={editor} id={d.id} />
    case 'ajuste': return <DialogoAjuste key={d.capaId ?? d.filtro} editor={editor} filtroId={d.filtro} capaId={d.capaId} />
    case 'estilos': return <DialogoEstilos key={d.capaId} editor={editor} capaId={d.capaId} />
    case 'modificar': return <Modificar key={d.como} editor={editor} como={d.como} />
    case 'gama': return <GamaDeColores editor={editor} />
    case 'guardarSeleccion': return <GuardarSeleccion editor={editor} />
    case 'cargarSeleccion': return <CargarSeleccion editor={editor} />
    case 'rellenar': return <Rellenar editor={editor} />
    case 'degradado': return <Degradados editor={editor} />
    case 'rellenarContenido': return <RellenoContenido editor={editor} />
    case 'medidas': return <Medidas editor={editor} herramienta={d.herramienta} en={d.en} />
    case 'trazadoDeSeleccion': return <TrazadoDeSeleccion editor={editor} />
    case 'colorForma': return <ColorForma editor={editor} capaId={d.capaId} />
    case 'confirmar':
      return (
        <Ventana titulo={d.titulo} alCerrar={() => editor.abrirDialogo(null)}>
          <p>{d.mensaje}</p>
          <div className="botones">
            <button className="boton" autoFocus onClick={() => editor.abrirDialogo(null)}>Cancelar</button>
            <button className="boton-principal" onClick={() => { editor.abrirDialogo(null); d.alAceptar() }}>{d.aceptar}</button>
          </div>
        </Ventana>
      )
  }
}

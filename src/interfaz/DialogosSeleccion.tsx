// Diálogos del menú Selección y «Rellenar».
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Editor, Modificacion } from '../nucleo/editor.ts'
import { aplanar } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { gamaDeColores, type Color } from '../seleccion/color.ts'
import { RADIO_MAXIMO } from '../seleccion/modificar.ts'
import { combinar, type ModoSeleccion } from '../seleccion/mascara.ts'
import { OpcionMotivo } from './OpcionMotivo.tsx'
import { BotonColor } from './CampoColor.tsx'
import { Ventana } from './Ventana.tsx'

const TITULOS: Record<Modificacion, [string, string]> = {
  borde: ['Borde', 'Anchura (px)'], suavizar: ['Suavizar selección', 'Radio de muestra (px)'],
  expandir: ['Expandir selección', 'Expandir (px)'], contraer: ['Contraer selección', 'Contraer (px)'],
  calar: ['Calar selección', 'Radio de calado (px)'],
}
const ultimos: Record<Modificacion, number> = { borde: 4, suavizar: 4, expandir: 4, contraer: 4, calar: 5 }

export function Modificar({ editor, como }: { editor: Editor; como: Modificacion }) {
  const [valor, setValor] = useState(String(ultimos[como]))
  const [error, setError] = useState<string | null>(null)
  const [titulo, etiqueta] = TITULOS[como]
  const cerrar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const n = Number(valor)
    if (!Number.isInteger(n) || n < 1 || n > RADIO_MAXIMO) return setError(`Escribe un número entero entre 1 y ${RADIO_MAXIMO}.`)
    ultimos[como] = n
    cerrar()
    editor.modificarSeleccion(como, n)
  }

  return (
    <Ventana titulo={titulo} alCerrar={cerrar}>
      <form onSubmit={aplicar} noValidate>
        <label>{etiqueta}<input type="number" autoFocus min={1} max={RADIO_MAXIMO} value={valor} onChange={(e) => setValor(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Aceptar</button>
        </div>
      </form>
    </Ventana>
  )
}

const LADO_VISTA = 320
/** La vista previa trabaja a tamaño reducido; al aceptar se calcula entera. */
const PIXELES_PREVIOS = 500_000

export function GamaDeColores({ editor }: { editor: Editor }) {
  const doc = editor.documento
  const [muestras, setMuestras] = useState<Color[]>([])
  const [tolerancia, setTolerancia] = useState(40)
  const [ver, setVer] = useState<'seleccion' | 'imagen'>('imagen')
  const vista = useRef<HTMLCanvasElement>(null)
  const cerrar = () => editor.abrirDialogo(null)

  const { entera, reducida } = useMemo(() => {
    const todo = aplanar(doc)
    const k = Math.min(1, Math.sqrt(PIXELES_PREVIOS / (doc.ancho * doc.alto)))
    const l = crearLienzo(Math.max(1, Math.round(doc.ancho * k)), Math.max(1, Math.round(doc.alto * k)))
    contexto(l, true).drawImage(todo, 0, 0, l.width, l.height)
    return { entera: todo, reducida: l }
  }, [doc])
  const datos = useMemo(() => contexto(reducida, true).getImageData(0, 0, reducida.width, reducida.height), [reducida])

  const escala = Math.min(LADO_VISTA / reducida.width, LADO_VISTA / reducida.height, 1)
  const ancho = Math.max(1, Math.round(reducida.width * escala)), alto = Math.max(1, Math.round(reducida.height * escala))

  useEffect(() => {
    const g = contexto(vista.current!)
    g.clearRect(0, 0, ancho, alto)
    if (ver === 'imagen') return void g.drawImage(reducida, 0, 0, ancho, alto)
    const s = muestras.length ? gamaDeColores(datos, muestras, tolerancia) : null
    const l = crearLienzo(reducida.width, reducida.height)
    const img = contexto(l).createImageData(l.width, l.height)
    for (let i = 0; i < l.width * l.height; i++) {
      const v = s?.datos[i] ?? 0
      img.data.set([v, v, v, 255], i * 4)
    }
    contexto(l).putImageData(img, 0, 0)
    g.drawImage(l, 0, 0, ancho, alto)
  }, [ver, muestras, tolerancia, datos, reducida, ancho, alto])

  function tomar(e: React.PointerEvent) {
    const r = vista.current!.getBoundingClientRect()
    const x = Math.min(datos.width - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * datos.width)))
    const y = Math.min(datos.height - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * datos.height)))
    const i = (y * datos.width + x) * 4
    const color: Color = [datos.data[i], datos.data[i + 1], datos.data[i + 2]]
    setMuestras((m) => (e.shiftKey ? [...m, color] : e.altKey ? m.filter((c) => c.some((v, k) => Math.abs(v - color[k]) > 8)) : [color]))
    setVer('seleccion')
  }

  function aplicar(e: FormEvent) {
    e.preventDefault()
    if (!muestras.length) return
    const imagen = contexto(entera, true).getImageData(0, 0, doc.ancho, doc.alto)
    const s = gamaDeColores(imagen, muestras, tolerancia)
    cerrar()
    const nueva = s && combinar(null, s, 'reemplazar')
    if (!nueva) return editor.avisar('Ningún píxel entra en esa gama.')
    editor.fijarSeleccion(nueva, 'Gama de colores')
  }

  return (
    <Ventana titulo="Gama de colores" alCerrar={cerrar}>
      <form onSubmit={aplicar} noValidate>
        <canvas ref={vista} className="vista-gama" width={ancho} height={alto} onPointerDown={tomar} aria-label="Vista previa. Clic toma una muestra; con Mayús añade y con Alt quita." />
        <p className="nota">Clic toma una muestra; Mayús+clic añade y Alt+clic quita. Muestras: {muestras.length}</p>
        <label>
          Vista
          <select value={ver} onChange={(e) => setVer(e.target.value as typeof ver)}>
            <option value="imagen">Imagen</option>
            <option value="seleccion">Selección (blanco = seleccionado)</option>
          </select>
        </label>
        <label>Color primario
          <button type="button" className="boton" onClick={() => {
            const n = parseInt(editor.primario.slice(1), 16)
            setMuestras([[(n >> 16) & 255, (n >> 8) & 255, n & 255]])
            setVer('seleccion')
          }}>Usar como muestra</button>
        </label>
        <label>Tolerancia: {tolerancia}<input type="range" autoFocus min={0} max={200} value={tolerancia} onChange={(e) => setTolerancia(Number(e.target.value))} /></label>
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal" disabled={!muestras.length}>Aceptar</button>
        </div>
      </form>
    </Ventana>
  )
}

export function GuardarSeleccion({ editor }: { editor: Editor }) {
  const guardadas = editor.documento.selecciones ?? []
  const [nombre, setNombre] = useState(`Selección ${guardadas.length + 1}`)
  const cerrar = () => editor.abrirDialogo(null)
  return (
    <Ventana titulo="Guardar selección" alCerrar={cerrar}>
      <form onSubmit={(e) => { e.preventDefault(); if (!nombre.trim()) return; cerrar(); editor.guardarSeleccion(nombre.trim()) }}>
        <label>Nombre<input autoFocus onFocus={(e) => e.target.select()} maxLength={200} value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
        {guardadas.some((g) => g.nombre === nombre.trim()) && <p className="nota">Se sustituirá la guardada con ese nombre.</p>}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal" disabled={!nombre.trim()}>Guardar</button>
        </div>
      </form>
    </Ventana>
  )
}

export function CargarSeleccion({ editor }: { editor: Editor }) {
  const guardadas = editor.documento.selecciones ?? []
  const [nombre, setNombre] = useState(guardadas[0]?.nombre ?? '')
  const [modo, setModo] = useState<ModoSeleccion>('reemplazar')
  const [invertida, setInvertida] = useState(false)
  const cerrar = () => editor.abrirDialogo(null)
  return (
    <Ventana titulo="Cargar selección" alCerrar={cerrar}>
      <form onSubmit={(e) => { e.preventDefault(); cerrar(); editor.cargarSeleccion(nombre, modo, invertida) }}>
        <label>Selección<select autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)}>{guardadas.map((g) => <option key={g.nombre}>{g.nombre}</option>)}</select></label>
        <label>
          Operación
          <select value={modo} onChange={(e) => setModo(e.target.value as ModoSeleccion)}>
            <option value="reemplazar">Nueva selección</option>
            <option value="sumar">Sumar</option>
            <option value="restar">Restar</option>
            <option value="intersecar">Intersecar</option>
          </select>
        </label>
        <label className="casilla"><input type="checkbox" checked={invertida} onChange={(e) => setInvertida(e.target.checked)} />Invertir</label>
        <div className="botones">
          <button type="button" className="boton" onClick={() => { cerrar(); editor.eliminarSeleccionGuardada(nombre) }}>Eliminar</button>
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Cargar</button>
        </div>
      </form>
    </Ventana>
  )
}

export function Rellenar({ editor }: { editor: Editor }) {
  const [contenido, setContenido] = useState('primario')
  const [color, setColor] = useState(editor.primario)
  const [opacidad, setOpacidad] = useState(100)
  const [conservar, setConservar] = useState(false)
  const [motivo, setMotivo] = useState('ajedrez')
  const cerrar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const colores: Record<string, string> = {
      primario: editor.primario, secundario: editor.secundario, negro: '#000000', blanco: '#ffffff', gris: '#808080', color,
    }
    cerrar()
    if (contenido === 'segun') return editor.abrirDialogo({ tipo: 'rellenarContenido' })
    editor.rellenar(colores[contenido] ?? editor.primario, Math.min(1, Math.max(0.01, opacidad / 100)), conservar, contenido === 'motivo' ? editor.motivo(motivo).lienzo : undefined)
  }

  return (
    <Ventana titulo="Rellenar" alCerrar={cerrar}>
      <form onSubmit={aplicar}>
        <label>
          Contenido
          <select autoFocus value={contenido} onChange={(e) => setContenido(e.target.value)}>
            <option value="segun" disabled={!editor.documento.seleccion}>Según el contenido</option>
            <option value="primario">Color primario</option>
            <option value="secundario">Color secundario</option>
            <option value="color">Color…</option>
            <option value="negro">Negro</option>
            <option value="gris">50 % gris</option>
            <option value="blanco">Blanco</option>
            <option value="motivo">Motivo</option>
          </select>
        </label>
        {contenido === 'motivo' && <OpcionMotivo editor={editor} etiqueta="Motivo" valor={motivo} alCambiar={setMotivo} />}
        {contenido === 'color' && <BotonColor color={color} etiqueta="Color" alCambiar={setColor} />}
        {contenido === 'segun' ? <p className="nota">Rellena la selección con parches parecidos de la capa activa. Para zonas pequeñas y medianas (hasta 300 000 píxeles).</p> : (
          <>
          <label>Opacidad: {opacidad} %<input type="range" min={1} max={100} value={opacidad} onChange={(e) => setOpacidad(Number(e.target.value))} /></label>
          <label className="casilla"><input type="checkbox" checked={conservar} onChange={(e) => setConservar(e.target.checked)} />Conservar transparencia</label>
          </>
        )}
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal">Rellenar</button>
        </div>
      </form>
    </Ventana>
  )
}

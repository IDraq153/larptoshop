// Opciones de las herramientas vectoriales: tipo de resultado, combinación,
// relleno, contorno y radios del rectángulo.
import { Desplegable } from './Desplegable.tsx'
import { CampoNumero } from './CampoNumero.tsx'
import { CampoColor } from './CampoColor.tsx'
import { OpcionMotivo } from './OpcionMotivo.tsx'
import { fondoDegradado } from './muestraDegradado.ts'
import { PREAJUSTES_DEGRADADO, type Degradado } from '../nucleo/degradado.ts'
import { CONTORNO_INICIAL, type Contorno, type FormaDeRelleno, type Relleno } from '../trazado/tipos.ts'
import { conRadios, rectanguloVivo } from '../herramientas/vector/radios.ts'
import { rellenoElegido, type Combinar, type ModoVector } from '../herramientas/vector/comun.ts'
import { ES_FORMA } from '../herramientas/vector/formas.ts'
import { destinoActual } from '../trazado/vectores.ts'
import type { Radios } from '../trazado/figuras.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Pieza } from './BarraAjustable.tsx'

const COMBINACIONES: [Combinar, string][] = [
  ['nueva', 'Capa nueva'], ['unir', 'Unir'], ['restar', 'Restar'], ['intersecar', 'Intersecar'], ['excluir', 'Excluir solapamiento'],
]

/** El degradado con «frontal» y «fondo» convertidos en colores fijos. */
export const concretar = (d: Degradado, frontal: string, fondo: string): Degradado => ({
  ...d, colores: d.colores.map((p) => ({ pos: p.pos, color: p.color === 'frontal' ? frontal : p.color === 'fondo' ? fondo : p.color })),
})

function muestra(editor: Editor, r: Relleno): React.CSSProperties {
  if (r.tipo === 'color') return { background: r.color }
  if (r.tipo === 'degradado') return { background: fondoDegradado(r.degradado, editor.primario, editor.secundario) }
  if (r.tipo === 'motivo') return { background: `url(${r.lienzo.toDataURL()})` }
  return { background: 'linear-gradient(to top right, transparent 45%, #e04848 45%, #e04848 55%, transparent 55%)' }
}

export function ControlesDeRelleno({ editor, relleno, fijar }: { editor: Editor; relleno: Relleno; fijar: (r: Relleno, continuo?: boolean) => void }) {
  const tipo = (t: Relleno['tipo']): Relleno => {
    if (t === 'ninguno') return { tipo: 'ninguno' }
    if (t === 'color') return { tipo: 'color', color: editor.primario }
    if (t === 'degradado') return { tipo: 'degradado', degradado: concretar(editor.degradado, editor.primario, editor.secundario), forma: 'lineal', angulo: 90 }
    const m = editor.motivos[0]
    return { tipo: 'motivo', lienzo: m.lienzo, nombre: m.nombre }
  }
  return (
    <>
      <label className="opcion">
        Tipo de relleno
        <select value={relleno.tipo} onChange={(e) => fijar(tipo(e.target.value as Relleno['tipo']))}>
          <option value="ninguno">Ninguno</option>
          <option value="color">Color</option>
          <option value="degradado">Degradado</option>
          <option value="motivo">Motivo</option>
        </select>
      </label>
      {relleno.tipo === 'color' && <CampoColor color={relleno.color} alCambiar={(color) => fijar({ tipo: 'color', color }, true)} />}
      {relleno.tipo === 'degradado' && (
        <>
          <label className="opcion">
            Degradado
            <select
              value={relleno.degradado.nombre}
              onChange={(e) => {
                const d = [editor.degradado, ...PREAJUSTES_DEGRADADO].find((x) => x.nombre === e.target.value)
                if (d) fijar({ ...relleno, degradado: concretar(d, editor.primario, editor.secundario) })
              }}
            >
              {[...new Set([relleno.degradado.nombre, editor.degradado.nombre, ...PREAJUSTES_DEGRADADO.map((d) => d.nombre)])].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <label className="opcion">
            Estilo
            <select value={relleno.forma} onChange={(e) => fijar({ ...relleno, forma: e.target.value as FormaDeRelleno })}>
              <option value="lineal">Lineal</option>
              <option value="radial">Radial</option>
              <option value="angular">Angular</option>
              <option value="reflejado">Reflejado</option>
            </select>
          </label>
          <div className="opcion">
            Ángulo
            <CampoNumero valor={relleno.angulo} min={-360} max={360} etiqueta="Ángulo del degradado" alCambiar={(angulo) => fijar({ ...relleno, angulo })} />
          </div>
        </>
      )}
      {relleno.tipo === 'motivo' && (
        <OpcionMotivo
          editor={editor} etiqueta="Motivo" valor={editor.motivos.find((m) => m.lienzo === relleno.lienzo)?.id ?? editor.motivos[0].id}
          alCambiar={(id) => {
            const m = editor.motivo(id)
            fijar({ tipo: 'motivo', lienzo: m.lienzo, nombre: m.nombre })
          }}
        />
      )}
    </>
  )
}

function ControlesDeContorno({ contorno, fijar }: { contorno: Contorno | null; fijar: (c: Contorno | null, continuo?: boolean) => void }) {
  const c = contorno ?? CONTORNO_INICIAL
  const cambiar = (cambios: Partial<Contorno>, continuo?: boolean) => fijar({ ...c, ...cambios }, continuo)
  const lista = <K extends 'posicion' | 'guiones' | 'remate' | 'union'>(clave: K, etiqueta: string, valores: [Contorno[K], string][]) => (
    <label className="opcion">
      {etiqueta}
      <select value={c[clave]} disabled={!contorno} onChange={(e) => cambiar({ [clave]: e.target.value } as Partial<Contorno>)}>
        {valores.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </label>
  )
  return (
    <>
      <label className="opcion">
        <input type="checkbox" checked={!!contorno} onChange={(e) => fijar(e.target.checked ? c : null)} />
        Con contorno
      </label>
      <div className="opcion">
        Grosor
        <CampoNumero valor={c.grosor} min={0.1} max={1000} decimales={1} etiqueta="Grosor del contorno" alCambiar={(grosor) => cambiar({ grosor })} />
        <span className="sufijo">px</span>
      </div>
      {lista('posicion', 'Posición', [['interior', 'Interior'], ['centro', 'Centro'], ['exterior', 'Exterior']])}
      {lista('guiones', 'Línea', [['continuo', 'Continua'], ['guiones', 'Guiones'], ['puntos', 'Puntos']])}
      {lista('remate', 'Remates', [['butt', 'Planos'], ['round', 'Redondos'], ['square', 'Cuadrados']])}
      {lista('union', 'Uniones', [['miter', 'En inglete'], ['round', 'Redondas'], ['bevel', 'Biseladas']])}
      {contorno && <CampoColor color={c.color} alCambiar={(color) => cambiar({ color }, true)} />}
    </>
  )
}

/** El modo vigente de una herramienta vectorial. */
export function modoDe(editor: Editor): ModoVector | null {
  const id = editor.herramientaId
  if (ES_FORMA.has(id)) return editor.vector.modo
  return ['pluma', 'pluma-libre', 'pluma-curvatura'].includes(id) ? editor.opcion<'forma' | 'trazado'>('modo') : null
}

export function piezasVector(editor: Editor): { antes: Pieza[]; despues: Pieza[] } {
  const id = editor.herramientaId
  const modo = modoDe(editor)
  const seleccion = id === 'seleccion-trazado' || id === 'seleccion-directa'
  const antes: Pieza[] = [], despues: Pieza[] = []
  if (ES_FORMA.has(id)) {
    antes.push({
      clave: 'vector.modo',
      nodo: (
        <label className="opcion">
          Tipo
          <select aria-label="Tipo de resultado" value={editor.vector.modo} onChange={(e) => editor.fijarAspecto({ modo: e.target.value as ModoVector })}>
            <option value="forma">Forma</option>
            <option value="trazado">Trazado</option>
            <option value="pixeles">Píxeles</option>
          </select>
        </label>
      ),
    })
  }
  const activa = editor.visible.capas.find((c) => c.id === editor.documento.activaId)
  const destino = destinoActual(editor.documento)
  const forma = destino?.tipo === 'forma' ? activa?.forma : undefined
  if (modo === 'forma' || (seleccion && forma)) {
    const relleno = forma?.relleno ?? rellenoElegido(editor)
    const contorno = forma ? forma.contorno : editor.vector.contorno
    const fijarRelleno = (r: Relleno, continuo?: boolean) => editor.fijarAspecto({ relleno: r }, continuo)
    const fijarContorno = (c: Contorno | null, continuo?: boolean) => editor.fijarAspecto({ contorno: c }, continuo)
    despues.push(
      {
        clave: 'vector.relleno',
        nodo: (
          <Desplegable etiqueta="Relleno de la forma" titulo="Relleno de la forma" clase="boton" boton={<><span className="muestra-info" style={muestra(editor, relleno)} /> Relleno</>}>
            <div className="panel-vector" onPointerUp={() => editor.confirmarAjuste()} onKeyUp={() => editor.confirmarAjuste()}>
              <ControlesDeRelleno editor={editor} relleno={relleno} fijar={fijarRelleno} />
            </div>
          </Desplegable>
        ),
      },
      {
        clave: 'vector.contorno',
        nodo: (
          <Desplegable
            etiqueta="Contorno de la forma" titulo="Contorno de la forma" clase="boton"
            boton={<><span className="muestra-info" style={contorno ? { background: contorno.color } : muestra(editor, { tipo: 'ninguno' })} /> Contorno{contorno ? ` ${contorno.grosor} px` : ''}</>}
          >
            <div className="panel-vector" onPointerUp={() => editor.confirmarAjuste()} onKeyUp={() => editor.confirmarAjuste()}>
              <ControlesDeContorno contorno={contorno} fijar={fijarContorno} />
            </div>
          </Desplegable>
        ),
      },
    )
  }
  if (modo === 'forma' || modo === 'trazado') {
    despues.unshift({
      clave: 'vector.combinar',
      nodo: (
        <label className="opcion">
          Combinar
          <select aria-label="Combinar formas" value={editor.vector.combinar} onChange={(e) => editor.fijarAspecto({ combinar: e.target.value as Combinar })}>
            {COMBINACIONES.map(([v, n]) => <option key={v} value={v}>{modo === 'trazado' && v === 'nueva' ? 'Añadir' : n}</option>)}
          </select>
        </label>
      ),
    })
  }
  const vivo = (ES_FORMA.has(id) || seleccion) && rectanguloVivo(editor.visible)
  if (vivo) {
    const { capa, figura } = vivo
    despues.push({
      clave: 'vector.radios',
      nodo: (
        <Desplegable etiqueta="Radios de las esquinas" titulo="Radios de las esquinas de la forma activa" clase="boton" boton="Radios">
          <div className="panel-vector">
            {['Arriba izquierda', 'Arriba derecha', 'Abajo derecha', 'Abajo izquierda'].map((nombre, i) => (
              <div key={nombre} className="opcion">
                {nombre}
                <CampoNumero
                  valor={figura.radios[i]} min={0} max={5000} etiqueta={`Radio: ${nombre.toLowerCase()}`}
                  alCambiar={(r) => {
                    const radios = figura.radios.map((x, k) => (k === i ? r : x)) as unknown as Radios
                    editor.confirmar('Redondear esquinas', conRadios(editor.documento, capa.id, radios))
                  }}
                />
              </div>
            ))}
          </div>
        </Desplegable>
      ),
    })
  }
  return { antes, despues }
}

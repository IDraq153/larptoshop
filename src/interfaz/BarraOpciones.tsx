import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter,
} from 'lucide-react'
import type { Editor } from '../nucleo/editor.ts'
import type { Alineacion } from '../imagen/alinear.ts'
import { medir } from '../herramientas/cuentagotas.ts'
import { NOMBRES_MODO } from '../herramientas/transformar.ts'
import { preajuste } from '../pincel/puntas.ts'
import type { DefOpcion } from '../herramientas/tipos.ts'
import { fondoDegradado } from './muestraDegradado.ts'
import { OpcionMotivo } from './OpcionMotivo.tsx'
import { FUENTES, fuenteDeSistema } from '../nucleo/texto.ts'
import { CampoNumero } from './CampoNumero.tsx'
import { BarraAjustable, type Pieza } from './BarraAjustable.tsx'
import { transformar } from '../herramientas/transformar.ts'
import { modoDe, piezasVector } from './OpcionesVector.tsx'
import { ES_FORMA } from '../herramientas/vector/formas.ts'
import type { Libre } from '../imagen/transformacion.ts'

function Opcion({ editor, def }: { editor: Editor; def: DefOpcion }) {
  const fijar = (v: number | string | boolean) => editor.fijarOpcion(def.clave, v)
  switch (def.tipo) {
    case 'numero': {
      const valor = editor.opcion<number>(def.clave)
      return (
        <div className="opcion">
          <span>{def.etiqueta}</span>
          <input type="range" min={def.min} max={def.max} value={valor} aria-label={def.etiqueta} onChange={(e) => fijar(Number(e.target.value))} />
          <CampoNumero valor={valor} min={def.min} max={def.max} etiqueta={`${def.etiqueta}, valor`} alCambiar={fijar} />
          {def.sufijo && <span className="sufijo">{def.sufijo}</span>}
        </div>
      )
    }
    case 'punta':
      return (
        <button
          className="boton boton-punta"
          aria-haspopup="dialog"
          aria-expanded={editor.selectorPunta !== null}
          title="Elegir punta (también con clic derecho en el lienzo)"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            editor.abrirSelectorPunta(editor.selectorPunta ? null : { x: r.left, y: r.bottom + 4 })
          }}
        >
          {preajuste(editor.opcion<string>(def.clave)).nombre}
        </button>
      )
    case 'degradado':
      return (
        <button
          className="muestra-degradado" aria-label={`Editar degradado: ${editor.degradado.nombre}`} title={`${editor.degradado.nombre}. Clic para editar`}
          style={{ background: fondoDegradado(editor.degradado, editor.primario, editor.secundario) }}
          onClick={() => editor.abrirDialogo({ tipo: 'degradado' })}
        />
      )
    case 'motivo':
      return <OpcionMotivo editor={editor} etiqueta={def.etiqueta} valor={editor.opcion<string>(def.clave)} alCambiar={fijar} />
    case 'casilla':
      return (
        <label className="opcion">
          <input type="checkbox" checked={editor.opcion<boolean>(def.clave)} onChange={(e) => fijar(e.target.checked)} />
          {def.etiqueta}
        </label>
      )
    case 'botones': {
      const actual = editor.opcion<string>(def.clave)
      return (
        <div className="opcion botones-opcion" role="group" aria-label={def.etiqueta}>
          {def.valores.map((v) => (
            <button key={v.valor} className="boton-icono" aria-label={v.nombre} title={v.nombre} aria-pressed={actual === v.valor} onClick={() => fijar(v.valor)}>
              <v.icono size={16} />
            </button>
          ))}
        </div>
      )
    }
    case 'lista':
      return (
        <label className="opcion">
          {def.etiqueta}
          <select value={editor.opcion<string>(def.clave)} onChange={(e) => fijar(e.target.value)}>
            {(def.clave === 'fuente' ? fuentesDisponibles(editor) : def.valores).map((v) => <option key={v.valor} value={v.valor}>{v.nombre}</option>)}
          </select>
        </label>
      )
  }
}

/** Las fuentes de siempre, las del sistema si se concedieron y la que ya esté puesta. */
function fuentesDisponibles(editor: Editor): { valor: string; nombre: string }[] {
  const lista = [...FUENTES, ...editor.fuentesSistema.map((f) => ({ valor: fuenteDeSistema(f), nombre: f }))]
  const actual = editor.opciones.texto.fuente as string
  return lista.some((f) => f.valor === actual) ? lista : [...lista, { valor: actual, nombre: actual.split(',')[0].replace(/'/g, '') }]
}

const ALINEACIONES: [Alineacion, string, typeof AlignStartVertical][] = [
  ['izquierda', 'Alinear bordes izquierdos', AlignStartVertical], ['centroH', 'Alinear centros horizontales', AlignCenterVertical],
  ['derecha', 'Alinear bordes derechos', AlignEndVertical], ['arriba', 'Alinear bordes superiores', AlignStartHorizontal],
  ['centroV', 'Alinear centros verticales', AlignCenterHorizontal], ['abajo', 'Alinear bordes inferiores', AlignEndHorizontal],
]

function OpcionesAlinear({ editor }: { editor: Editor }) {
  const n = editor.seleccionadas.length
  const sinMarco = n < 2 && !editor.documento.seleccion
  return (
    <div className="opcion botones-opcion" role="group" aria-label="Alinear y distribuir">
      {ALINEACIONES.map(([como, nombre, Icono]) => (
        <button key={como} className="boton-icono" aria-label={nombre} title={sinMarco ? `${nombre} (respecto al lienzo)` : nombre} onClick={() => editor.alinearCapas(como)}>
          <Icono size={16} />
        </button>
      ))}
      <button className="boton-icono" aria-label="Distribuir en horizontal" title="Distribuir en horizontal (3 capas o más)" disabled={n < 3} onClick={() => editor.distribuirCapas('h')}>
        <AlignHorizontalDistributeCenter size={16} />
      </button>
      <button className="boton-icono" aria-label="Distribuir en vertical" title="Distribuir en vertical (3 capas o más)" disabled={n < 3} onClick={() => editor.distribuirCapas('v')}>
        <AlignVerticalDistributeCenter size={16} />
      </button>
    </div>
  )
}

function OpcionesMedidas({ editor }: { editor: Editor }) {
  if (editor.herramientaId === 'regla') {
    const m = editor.regla && medir(editor.regla.a, editor.regla.b)
    return (
      <>
        <span className="cifras">{m ? `Distancia ${m.distancia.toFixed(1)} px · Ángulo ${m.angulo.toFixed(1)}° · An ${Math.round(m.dx)} · Al ${Math.round(m.dy)}` : 'Sin medida'}</span>
        <button className="boton" disabled={!m} onClick={() => editor.enderezarRegla()}>Enderezar</button>
        <button className="boton" disabled={!m} onClick={() => editor.fijarRegla(null)}>Borrar</button>
      </>
    )
  }
  if (editor.herramientaId === 'muestra-color') {
    return <button className="boton" disabled={!editor.muestras.length} onClick={() => editor.fijarMuestras([])}>Borrar todos</button>
  }
  return null
}

function piezasTransformar(editor: Editor): Pieza[] {
  const v = editor.transformacion!.valor
  const campo = (etiqueta: string, nombre: string, valor: number, limite: number, fijar: (n: number) => Libre, sufijo?: string): Pieza => ({
    clave: nombre,
    nodo: (
      <div className="opcion opcion-transformar">
        <span aria-hidden="true">{etiqueta}</span>
        <CampoNumero valor={valor} min={-limite} max={limite} decimales={1} etiqueta={nombre} alCambiar={(n) => editor.fijarTransformacion(fijar(n))} />
        {sufijo && <span className="sufijo">{sufijo}</span>}
      </div>
    ),
  })
  return [
    campo('X', 'Posición X del centro', v.cx, 100000, (cx) => ({ ...v, cx })),
    campo('Y', 'Posición Y del centro', v.cy, 100000, (cy) => ({ ...v, cy })),
    campo('An.', 'Ancho en porcentaje', v.ex * 100, 100000, (n) => ({ ...v, ex: n / 100 }), '%'),
    campo('Al.', 'Alto en porcentaje', v.ey * 100, 100000, (n) => ({ ...v, ey: n / 100 }), '%'),
    campo('Ángulo', 'Ángulo en grados', v.angulo, 360, (angulo) => ({ ...v, angulo }), '°'),
  ]
}

const una = (clave: string, nodo: React.ReactNode): Pieza => ({ clave, nodo })

export function BarraOpciones({ editor }: { editor: Editor }) {
  if (editor.transformacion) {
    const titulo = editor.transformacion.soloSeleccion ? 'Transformar selección' : NOMBRES_MODO[editor.transformacion.modo ?? 'libre']
    return (
      <BarraAjustable
        key="transformar" nombre={transformar.nombre} cabeza={<strong>{titulo}</strong>} piezas={piezasTransformar(editor)} ayuda={transformar.ayuda}
        fijas={<>
          <button className="boton-principal" onClick={() => editor.aplicarTransformacion()}>Aplicar</button>
          <button className="boton" onClick={() => editor.cancelarTransformacion()}>Cancelar</button>
        </>}
      />
    )
  }
  if (editor.documento.mascaraRapida) {
    return (
      <BarraAjustable
        key="mascara-rapida" nombre="Máscara rápida" cabeza={<strong>Máscara rápida</strong>}
        piezas={editor.herramienta.pincel
          ? editor.herramienta.opciones.filter((d) => d.clave === 'tamano' || d.clave === 'dureza').map((def) => una(def.clave, <Opcion editor={editor} def={def} />))
          : []}
        fijas={<button className="boton-principal" onClick={() => editor.alternarMascaraRapida()}>Salir (Q)</button>}
        ayuda="Pinta con pincel o borrador: negro protege, blanco selecciona."
      />
    )
  }
  const h = editor.herramienta
  const vector = piezasVector(editor)
  // La fusión y la opacidad de las formas solo cuentan al pintar píxeles.
  const soloPixeles = ES_FORMA.has(h.id) && modoDe(editor) !== 'pixeles'
  const piezas = [...vector.antes, ...h.opciones
    .filter((def) => (def.visible?.(editor.opciones[editor.idOpciones(h.id)]) ?? true) && !(soloPixeles && (def.clave === 'modo' || def.clave === 'opacidad')))
    .map((def) => una(`${h.id}.${def.clave}`, <Opcion editor={editor} def={def} />)), ...vector.despues]
  let fijas: React.ReactNode = null
  if (h.id === 'mover') piezas.push(una('alinear', <OpcionesAlinear editor={editor} />))
  if (h.id === 'regla' || h.id === 'muestra-color') piezas.push(una('medidas', <div className="opcion"><OpcionesMedidas editor={editor} /></div>))
  if (h.id === 'recorte-perspectiva' && editor.esquinasRecorte.length > 0) {
    fijas = (
      <>
        <span>{editor.esquinasRecorte.length} de 4 esquinas</span>
        <button className="boton-principal" disabled={editor.esquinasRecorte.length !== 4} onClick={() => editor.aplicarRecortePerspectiva()}>Enderezar recorte</button>
        <button className="boton" onClick={() => editor.fijarEsquinas([])}>Cancelar</button>
      </>
    )
  }
  if (h.id === 'recortar' && editor.marcoRecorte) {
    piezas.push(una('marco', <span className="cifras">{editor.marcoRecorte.ancho} × {editor.marcoRecorte.alto} px{editor.anguloRecorte ? ` · ${editor.anguloRecorte.toFixed(1)}°` : ''}</span>))
    fijas = (
      <>
        <button className="boton" aria-pressed={editor.enderezando} onClick={() => { editor.enderezando = !editor.enderezando; editor.notificar() }}>Enderezar</button>
        <button className="boton-principal" onClick={() => editor.aplicarRecorte()}>Aplicar recorte</button>
        <button className="boton" onClick={() => editor.fijarMarco(null)}>Cancelar</button>
      </>
    )
  }
  if (editor.edicionTexto) {
    fijas = (
      <>
        <button className="boton" onClick={() => editor.confirmarTexto()}>Confirmar texto</button>
        <button className="boton" onClick={() => editor.cancelarTexto()}>Cancelar</button>
      </>
    )
  }
  return (
    <BarraAjustable
      key={h.id} nombre={h.nombre} piezas={piezas} fijas={fijas} ayuda={editor.edicionTexto ? undefined : h.ayuda}
      cabeza={<>
        <strong>{h.nombre}</strong>
        <span role="status" className="objetivo">{editor.mascaraObjetivo ? `Editando la máscara de «${editor.capaActiva.nombre}»` : ''}</span>
      </>}
    />
  )
}

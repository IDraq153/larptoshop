import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown, ChevronRight, ChevronUp, Contrast, Copy, Eye, EyeOff, Folder, FolderOpen, FolderPlus, Lock, LockOpen, Plus,
  CornerLeftDown, Shapes, Sparkles, SquareDot, Trash2, Type,
} from 'lucide-react'
import type { Editor } from '../nucleo/editor.ts'
import { actualizarCapa, moverCapas, type Donde } from '../capas/operaciones.ts'
import { arbol, type Nodo } from '../capas/arbol.ts'
import { AJUSTES, nombreDeAjuste } from '../capas/ajustes.ts'
import { tieneEstilos } from '../capas/estilos.ts'
import { buscarComando } from '../comandos/registro.ts'
import { GRUPOS_MODOS, LISTA_MODOS, MODOS, type ModoFusion } from '../capas/modos.ts'
import { conTecla } from '../comandos/configuracion.ts'
import { contexto } from '../nucleo/lienzo.ts'
import type { Capa, Mascara } from '../nucleo/tipos.ts'
import { alternarMascaraVectorial, alternarRecorte, editarMascaraVectorial } from '../trazado/acciones.ts'
import { baseDeRecorte } from '../capas/operaciones.ts'
import { CabeceraPanel } from './CabeceraPanel.tsx'

const ANCHO_MINI = 34
const ALTO_MINI = 28
const ARRASTRE = 'application/x-larptoshop-capa'
const SANGRIA = 10

function Miniatura({ capa, ancho, alto }: { capa: Capa; ancho: number; alto: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const escala = Math.min(ANCHO_MINI / ancho, ALTO_MINI / alto)
  const w = Math.max(1, Math.round(ancho * escala))
  const h = Math.max(1, Math.round(alto * escala))

  useEffect(() => {
    const g = contexto(ref.current!)
    const f = ref.current!.width / ancho
    g.clearRect(0, 0, ref.current!.width, ref.current!.height)
    g.drawImage(capa.lienzo, capa.x * f, capa.y * f, capa.lienzo.width * f, capa.lienzo.height * f)
  }, [capa.lienzo, capa.x, capa.y, ancho, alto, w])

  return (
    <span className="hueco-miniatura">
      <canvas ref={ref} className="miniatura" width={w * 2} height={h * 2} style={{ width: w, height: h }} aria-hidden="true" />
    </span>
  )
}

/** La máscara en grises sobre el área del documento; tachada si está desactivada. */
function MiniaturaMascara({ mascara: m, ancho, alto }: { mascara: Mascara; ancho: number; alto: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const escala = Math.min(ANCHO_MINI / ancho, ALTO_MINI / alto)
  const w = Math.max(1, Math.round(ancho * escala))
  const h = Math.max(1, Math.round(alto * escala))

  useEffect(() => {
    const l = ref.current!
    const g = contexto(l)
    const f = l.width / ancho
    const rect = [m.x * f, m.y * f, m.lienzo.width * f, m.lienzo.height * f] as const
    g.fillStyle = m.fondo ? '#ffffff' : '#000000'
    g.fillRect(0, 0, l.width, l.height)
    g.fillStyle = '#000000'
    g.fillRect(...rect)
    g.drawImage(m.lienzo, ...rect)
    if (m.activa) return
    g.strokeStyle = '#e04848'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(l.width, l.height)
    g.moveTo(l.width, 0)
    g.lineTo(0, l.height)
    g.stroke()
  }, [m, ancho, alto, w])

  return (
    <span className="hueco-miniatura">
      <canvas ref={ref} width={w * 2} height={h * 2} style={{ width: w, height: h }} aria-hidden="true" />
    </span>
  )
}

interface Fila { capa: Capa; nivel: number; hijos: number; oculta: boolean; posicion: number; hermanas: number }

/** Las filas del panel, de arriba abajo, sin el contenido de los grupos plegados. */
function filasDe(nodos: readonly Nodo[], plegadas: ReadonlySet<string>, nivel = 0, oculta = false, salida: Fila[] = []): Fila[] {
  for (let i = nodos.length - 1; i >= 0; i--) {
    const { capa, hijos } = nodos[i]
    const tapada = oculta || !capa.visible
    salida.push({ capa, nivel, hijos: hijos.length, oculta: tapada, posicion: nodos.length - i, hermanas: nodos.length })
    if (!plegadas.has(capa.id)) filasDe(hijos, plegadas, nivel + 1, tapada, salida)
  }
  return salida
}

/** Menú de tipos de ajuste que abre el botón del panel. */
function BotonAjuste({ editor }: { editor: Editor }) {
  const [sitio, setSitio] = useState<{ left: number; bottom: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sitio) return
    menu.current?.querySelector('button')?.focus()
    const fuera = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !boton.current?.contains(e.target as Node)) setSitio(null)
    }
    window.addEventListener('pointerdown', fuera, true)
    return () => window.removeEventListener('pointerdown', fuera, true)
  }, [sitio])

  const cerrar = () => {
    setSitio(null)
    boton.current?.focus()
  }

  return (
    <>
      <button
        ref={boton}
        className="boton-icono"
        aria-label="Nueva capa de ajuste"
        title="Nueva capa de ajuste"
        aria-haspopup="menu"
        aria-expanded={!!sitio}
        onClick={() => {
          const r = boton.current!.getBoundingClientRect()
          setSitio(sitio ? null : { left: Math.max(4, r.right - 200), bottom: window.innerHeight - r.top + 2 })
        }}
      >
        <Contrast size={16} />
      </button>
      {sitio && (
        <div
          ref={menu}
          className="menu menu-ajustes"
          role="menu"
          aria-label="Nueva capa de ajuste"
          style={sitio}
          onKeyDown={(e) => {
            const botones = [...menu.current!.querySelectorAll('button')]
            const i = botones.indexOf(document.activeElement as HTMLButtonElement)
            if (e.key === 'Escape') cerrar()
            else if (e.key === 'ArrowDown') botones[(i + 1) % botones.length].focus()
            else if (e.key === 'ArrowUp') botones[(i - 1 + botones.length) % botones.length].focus()
            else if (e.key === 'Tab') return setSitio(null)
            else return
            e.preventDefault()
          }}
        >
          {AJUSTES.map((id) => (
            <button key={id} role="menuitem" onClick={() => { setSitio(null); editor.nuevoAjuste(id) }}>
              <span />
              <span>{nombreDeAjuste(id)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export function PanelCapas({ editor }: { editor: Editor }) {
  // Durante una transformación las miniaturas muestran el documento sin la vista previa.
  const doc = editor.transformacion || editor.dialogo?.tipo === 'ajuste' ? editor.documento : editor.visible
  const activa = doc.capas.find((c) => c.id === doc.activaId) ?? doc.capas[doc.capas.length - 1]
  const enMascara = !!editor.mascaraObjetivo
  const elegidas = new Set(editor.seleccionadas)
  const [renombrando, setRenombrando] = useState<{ id: string; nombre: string } | null>(null)
  const [sobre, setSobre] = useState<{ id: string | null; donde: Donde } | null>(null)
  const [plegado, setPlegado] = useState(false)
  const [foco, setFoco] = useState<string | null>(null)
  const arrastrada = useRef<string | null>(null)
  const lista = useRef<HTMLUListElement>(null)
  const filas = filasDe(arbol(doc.capas), editor.plegadas)
  const orden = filas.map((f) => f.capa.id)
  const enFoco = foco && orden.includes(foco) ? foco : activa.id

  // La fila con el foco del teclado lo conserva al moverse de sitio.
  const teniaFoco = useRef(false)
  useEffect(() => {
    const fila = lista.current?.querySelector<HTMLElement>(`[data-id="${enFoco}"]`)
    if (teniaFoco.current && fila && (document.activeElement === document.body || !document.activeElement)) fila.focus()
  })
  useEffect(() => setFoco(null), [activa.id])
  useEffect(() => {
    lista.current?.querySelector(`[data-id="${activa.id}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activa.id, filas.length])

  function terminarNombre(guardar: boolean) {
    if (!renombrando) return
    const { id, nombre } = renombrando
    setRenombrando(null)
    const capa = editor.documento.capas.find((c) => c.id === id)
    if (guardar && capa && nombre.trim() && nombre.trim() !== capa.nombre) {
      editor.cambiarCapa(id, { nombre: nombre.trim() }, 'Renombrar capa')
    }
  }

  const accion = (id: string, etiqueta: string, icono: React.ReactNode) => {
    const c = buscarComando(id)
    return (
      <button className="boton-icono" aria-label={etiqueta} title={conTecla(etiqueta, id)} disabled={c.habilitado ? !c.habilitado(editor) : false} onClick={() => c.ejecutar(editor)}>
        {icono}
      </button>
    )
  }

  const enfocarFila = (id: string) => {
    setFoco(id)
    lista.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus()
  }

  function teclado(e: React.KeyboardEvent, f: Fila, i: number) {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    const { capa } = f
    const ir = (destino: Fila | undefined) => {
      if (!destino) return
      const id = destino.capa.id
      if (e.shiftKey) editor.marcarCapa(id, 'rango', orden)
      else editor.seleccionarCapa(id)
      // Tras el cambio de capa activa, que el foco siga a la fila elegida.
      setTimeout(() => enfocarFila(id))
    }
    if (e.key === 'ArrowUp') ir(filas[i - 1])
    else if (e.key === 'ArrowDown') ir(filas[i + 1])
    else if (e.key === 'Home') ir(filas[0])
    else if (e.key === 'End') ir(filas[filas.length - 1])
    else if (e.key === 'ArrowRight' && capa.tipo === 'grupo') {
      if (editor.plegadas.has(capa.id)) editor.alternarPlegado(capa.id)
      else if (f.hijos) ir(filas[i + 1])
    } else if (e.key === 'ArrowLeft') {
      if (capa.tipo === 'grupo' && !editor.plegadas.has(capa.id)) editor.alternarPlegado(capa.id)
      else ir(filas.find((x) => x.capa.id === capa.padre))
    } else if (e.key === ' ') editor.marcarCapa(capa.id, 'alternar', orden)
    else if (e.key === 'F2') setRenombrando({ id: capa.id, nombre: capa.nombre })
    else if (e.key === 'Enter') {
      if (capa.ajuste) editor.editarAjuste(capa.id)
      else setRenombrando({ id: capa.id, nombre: capa.nombre })
    } else return
    e.preventDefault()
  }

  /** Dónde caería lo arrastrado según la altura del puntero en la fila. */
  function zonaDeCaida(e: React.DragEvent, f: Fila): Donde {
    const r = e.currentTarget.getBoundingClientRect()
    const p = (e.clientY - r.top) / r.height
    if (f.capa.tipo !== 'grupo') return p < 0.5 ? 'encima' : 'debajo'
    if (p < 0.3) return 'encima'
    // Debajo de un grupo desplegado está su contenido.
    return p > 0.7 && (editor.plegadas.has(f.capa.id) || !f.hijos) ? 'debajo' : 'dentro'
  }

  function sobreDestino(e: React.DragEvent, id: string | null, donde: Donde) {
    const origen = arrastrada.current
    if (!origen || !e.dataTransfer.types.includes(ARRASTRE)) return
    e.stopPropagation()
    const ids = elegidas.has(origen) ? [...elegidas] : [origen]
    if (moverCapas(editor.documento, ids, id, donde) === editor.documento) return setSobre(null)
    e.preventDefault()
    if (sobre?.id !== id || sobre.donde !== donde) setSobre({ id, donde })
  }

  function soltar(e: React.DragEvent) {
    const id = e.dataTransfer.getData(ARRASTRE)
    const destino = sobre
    setSobre(null)
    arrastrada.current = null
    if (!id || !destino) return
    e.preventDefault()
    e.stopPropagation()
    editor.moverCapas(id, destino.id, destino.donde)
  }

  const esGrupo = activa.tipo === 'grupo'

  return (
    <section className={`panel-capas${plegado ? ' plegado' : ''}`} aria-label="Capas">
      <CabeceraPanel titulo="Capas" plegado={plegado} alPulsar={() => setPlegado(!plegado)} />
      <div className="cuerpo-panel" hidden={plegado}>
        <label className="fusion">
          Modo
          <select
            aria-label="Modo de fusión de la capa"
            value={esGrupo && activa.pasar !== false ? 'pasar' : activa.modo}
            onChange={(e) => {
              const v = e.target.value
              const cambios = v === 'pasar' ? { pasar: true, modo: 'normal' as const } : { modo: v as ModoFusion, ...(esGrupo && { pasar: false }) }
              editor.cambiarCapa(activa.id, cambios, 'Modo de fusión')
            }}
          >
            {esGrupo && <option value="pasar">Pasar a través</option>}
            {GRUPOS_MODOS.map((grupo) => (
              <optgroup key={grupo} label={grupo}>
                {LISTA_MODOS.filter((m) => MODOS[m].grupo === grupo).map((m) => <option key={m} value={m}>{MODOS[m].nombre}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="opacidad">
          Opacidad
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(activa.opacidad * 100)}
            onChange={(e) => {
              const opacidad = Number(e.target.value) / 100
              if (editor.transformacion) editor.confirmarPendiente()
              editor.ajustar('Opacidad de capa', actualizarCapa(editor.visible, activa.id, { opacidad }))
            }}
            onPointerUp={() => editor.confirmarAjuste()}
            onPointerCancel={() => editor.confirmarAjuste()}
            onKeyUp={() => editor.confirmarAjuste()}
            onBlur={() => editor.confirmarAjuste()}
          />
          <output>{Math.round(activa.opacidad * 100)} %</output>
        </label>

        <ul
          className={`lista-capas${sobre && sobre.id === null ? ' destino-fondo' : ''}`}
          ref={lista}
          role="tree"
          aria-label="Árbol de capas"
          aria-multiselectable="true"
          onFocus={() => { teniaFoco.current = true }}
          onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) teniaFoco.current = false }}
          onDragOver={(e) => sobreDestino(e, null, 'debajo')}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(null) }}
          onDrop={soltar}
        >
          {filas.map((f, i) => {
            const { capa } = f
            const grupo = capa.tipo === 'grupo'
            const abierta = grupo && !editor.plegadas.has(capa.id)
            const activaFila = capa.id === doc.activaId
            const base = capa.recorte ? baseDeRecorte(doc.capas, capa) : null
            const esBase = !capa.recorte && doc.capas.some((c) => c.recorte && baseDeRecorte(doc.capas, c)?.id === capa.id)
            const elegir = (e: React.MouseEvent) => {
              // Alt+clic entre dos capas: la mitad de abajo de una fila es la unión con la de debajo.
              if (e.altKey && !grupo) {
                const r = e.currentTarget.getBoundingClientRect()
                const abajo = e.clientY > r.top + r.height / 2
                const arriba = filas[i - 1]?.capa
                const destino = !abajo && arriba && arriba.padre === capa.padre ? arriba.id : capa.id
                return alternarRecorte(editor, destino)
              }
              if (e.ctrlKey || e.metaKey) editor.marcarCapa(capa.id, 'alternar', orden)
              else if (e.shiftKey) editor.marcarCapa(capa.id, 'rango', orden)
              else editor.seleccionarCapa(capa.id)
            }
            const conModificador = (e: React.MouseEvent) => e.ctrlKey || e.metaKey || e.shiftKey
            const boton = (etiqueta: string, clase: string, contenido: React.ReactNode, alPulsar: () => void, extra?: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
              <button className={clase} aria-label={etiqueta} tabIndex={capa.id === enFoco ? 0 : -1} onClick={(e) => { e.stopPropagation(); alPulsar() }} {...extra}>
                {contenido}
              </button>
            )
            return (
              <li
                key={capa.id}
                data-id={capa.id}
                role="treeitem"
                aria-level={f.nivel + 1}
                aria-posinset={f.posicion}
                aria-setsize={f.hermanas}
                aria-selected={elegidas.has(capa.id)}
                aria-current={activaFila || undefined}
                aria-expanded={grupo ? abierta : undefined}
                aria-label={`${capa.nombre}${grupo ? ', grupo' : capa.ajuste ? ', capa de ajuste' : ''}${capa.forma ? ', capa de forma' : ''}${base ? `, recortada contra ${base.nombre}` : ''}${capa.visible ? '' : ', oculta'}${capa.bloqueada ? ', bloqueada' : ''}`}
                tabIndex={capa.id === enFoco ? 0 : -1}
                className={`capa${capa.recorte ? ' recortada' : ''}${esBase ? ' base-recorte' : ''}${activaFila ? ' activa' : elegidas.has(capa.id) ? ' marcada' : ''}${f.oculta ? ' oculta' : ''}${sobre?.id === capa.id ? ` destino-${sobre.donde}` : ''}`}
                style={{ '--sangria': `${f.nivel * SANGRIA}px` } as React.CSSProperties}
                draggable={renombrando === null}
                onFocus={(e) => { if (e.target === e.currentTarget) setFoco(capa.id) }}
                onKeyDown={(e) => teclado(e, f, i)}
                onClick={elegir}
                onDragStart={(e) => {
                  e.dataTransfer.setData(ARRASTRE, capa.id)
                  e.dataTransfer.effectAllowed = 'move'
                  arrastrada.current = capa.id
                }}
                onDragEnter={(e) => sobreDestino(e, capa.id, zonaDeCaida(e, f))}
                onDragOver={(e) => sobreDestino(e, capa.id, zonaDeCaida(e, f))}
                onDragEnd={() => { setSobre(null); arrastrada.current = null }}
                onDrop={soltar}
              >
                {boton(capa.visible ? `Ocultar ${capa.nombre}` : `Mostrar ${capa.nombre}`, 'boton-icono',
                  capa.visible ? <Eye size={16} /> : <EyeOff size={16} />,
                  () => editor.cambiarCapa(capa.id, { visible: !capa.visible }, capa.visible ? 'Ocultar capa' : 'Mostrar capa'))}
                <span className="sangria" />
                {grupo ? (
                  <>
                    {boton(abierta ? `Plegar ${capa.nombre}` : `Desplegar ${capa.nombre}`, 'plegar',
                      abierta ? <ChevronDown size={14} /> : <ChevronRight size={14} />, () => editor.alternarPlegado(capa.id))}
                    <span className="icono-capa">{abierta ? <FolderOpen size={16} /> : <Folder size={16} />}</span>
                  </>
                ) : capa.ajuste ? (
                  boton(`Editar el ajuste ${capa.nombre}`, 'icono-capa', <Contrast size={16} />, () => {}, {
                    title: 'Doble clic para cambiar el ajuste',
                    onClick: (e) => { e.stopPropagation(); if (conModificador(e)) elegir(e); else editor.seleccionarCapa(capa.id) },
                    onDoubleClick: (e) => { e.stopPropagation(); editor.editarAjuste(capa.id) },
                  })
                ) : capa.forma ? (
                  boton(`Capa de forma ${capa.nombre}: doble clic para cambiar el color`, 'boton-miniatura', <Miniatura capa={capa} ancho={doc.ancho} alto={doc.alto} />, () => {}, {
                    title: 'Doble clic para cambiar el relleno',
                    onClick: (e) => { e.stopPropagation(); if (conModificador(e) || e.altKey) elegir(e); else editor.elegirObjetivo(capa.id, false) },
                    onDoubleClick: (e) => {
                      e.stopPropagation()
                      editor.seleccionarCapa(capa.id)
                      if (editor.puedeCambiarActiva()) editor.abrirDialogo({ tipo: 'colorForma', capaId: capa.id })
                    },
                  })
                ) : capa.mascara ? (
                  boton(`Editar los píxeles de ${capa.nombre}`, 'boton-miniatura', <Miniatura capa={capa} ancho={doc.ancho} alto={doc.alto} />,
                    () => editor.elegirObjetivo(capa.id, false), { 'aria-pressed': activaFila && !enMascara, title: 'Editar los píxeles de la capa' })
                ) : (
                  <Miniatura capa={capa} ancho={doc.ancho} alto={doc.alto} />
                )}
                {capa.mascara && boton(
                  `Editar la máscara de ${capa.nombre}${capa.mascara.activa ? '' : ' (desactivada)'}`, 'boton-miniatura',
                  <MiniaturaMascara mascara={capa.mascara} ancho={doc.ancho} alto={doc.alto} />, () => {},
                  {
                    'aria-pressed': activaFila && enMascara,
                    title: 'Editar la máscara. Mayús+clic la activa o desactiva.',
                    onClick: (e) => {
                      e.stopPropagation()
                      if (e.shiftKey) editor.alternarMascara(capa.id)
                      else editor.elegirObjetivo(capa.id, true)
                    },
                  },
                )}
                {capa.mascaraVectorial && boton(
                  `Máscara vectorial de ${capa.nombre}${capa.mascaraVectorial.activa ? '' : ' (desactivada)'}`, 'boton-miniatura',
                  <Shapes size={16} />, () => {},
                  {
                    'aria-pressed': activaFila && doc.trazadoActivo === `mascara:${capa.id}`,
                    title: 'Editar el trazado de la máscara vectorial. Mayús+clic la activa o desactiva.',
                    onClick: (e) => {
                      e.stopPropagation()
                      if (e.shiftKey) alternarMascaraVectorial(editor, capa.id)
                      else editarMascaraVectorial(editor, capa.id)
                    },
                  },
                )}
                {renombrando?.id === capa.id ? (
                  <input
                    className="nombre-capa"
                    aria-label="Nombre de la capa"
                    autoFocus
                    value={renombrando.nombre}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenombrando({ id: capa.id, nombre: e.target.value })}
                    onBlur={() => terminarNombre(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') terminarNombre(true)
                      if (e.key === 'Escape') terminarNombre(false)
                    }}
                  />
                ) : (
                  <span
                    className="nombre"
                    title="Doble clic para cambiar el nombre (o F2)"
                    onDoubleClick={() => setRenombrando({ id: capa.id, nombre: capa.nombre })}
                  >
                    {capa.nombre}
                  </span>
                )}
                {capa.recorte && <CornerLeftDown size={14} className="marca-recorte" aria-label="Máscara de recorte" />}
                {capa.texto && <Type size={14} aria-label="Capa de texto" />}
                {capa.estilos && boton(`Estilos de ${capa.nombre}${tieneEstilos(capa.estilos) ? '' : ' (desactivados)'}`,
                  `indicador-estilos${tieneEstilos(capa.estilos) ? '' : ' apagado'}`, 'fx',
                  () => { editor.seleccionarCapa(capa.id); editor.abrirEstilos() }, { title: 'Estilos de capa' })}
                {boton(capa.bloqueada ? `Desbloquear ${capa.nombre}` : `Bloquear ${capa.nombre}`,
                  `boton-icono candado${capa.bloqueada ? ' puesto' : ''}`,
                  capa.bloqueada ? <Lock size={16} /> : <LockOpen size={16} />,
                  () => editor.cambiarCapa(capa.id, { bloqueada: !capa.bloqueada }, capa.bloqueada ? 'Desbloquear capa' : 'Bloquear capa'),
                  { 'aria-pressed': capa.bloqueada })}
              </li>
            )
          })}
        </ul>

        <div className="acciones-capas">
          <button
            className="boton-icono"
            aria-label="Añadir máscara"
            title="Añadir máscara (desde la selección si la hay). Alt+clic: ocultar todo."
            disabled={!!activa.mascara}
            onClick={(e) => editor.anadirMascara(e.altKey ? 'nada' : doc.seleccion ? 'seleccion' : 'todo')}
          >
            <SquareDot size={16} />
          </button>
          <button className="boton-icono" aria-label="Estilos de capa" title="Estilos de capa" disabled={!!activa.tipo} onClick={() => editor.abrirEstilos()}>
            <Sparkles size={16} />
          </button>
          <BotonAjuste editor={editor} />
          <button
            className="boton-icono"
            aria-label={elegidas.size > 1 ? 'Agrupar capas' : 'Nuevo grupo'}
            title={elegidas.size > 1 ? conTecla('Agrupar capas', 'grupo.agrupar') : 'Nuevo grupo'}
            onClick={() => (elegidas.size > 1 ? editor.agrupar() : editor.nuevoGrupo())}
          >
            <FolderPlus size={16} />
          </button>
          {accion('capa.nueva', 'Nueva capa', <Plus size={16} />)}
          {accion('capa.duplicar', 'Duplicar capa', <Copy size={16} />)}
          {accion('capa.subir', 'Subir capa', <ChevronUp size={16} />)}
          {accion('capa.bajar', 'Bajar capa', <ChevronDown size={16} />)}
          {accion('capa.borrar', 'Borrar capa', <Trash2 size={16} />)}
        </div>
      </div>
    </section>
  )
}

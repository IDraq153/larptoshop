import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Check } from 'lucide-react'
import { esPanelLateral, type Editor } from '../nucleo/editor.ts'
import { buscarHerramienta, herramientas } from '../herramientas/indice.ts'
import { grupoDe, type Grupo } from '../herramientas/grupos.ts'
import type { Herramienta } from '../herramientas/tipos.ts'
import { atajoLegible } from '../comandos/atajos.ts'
import { conTecla, teclasDe } from '../comandos/configuracion.ts'

/** Herramientas delante de las que va una línea separadora. */
const INICIO_DE_GRUPO = new Set(['sel-rect', 'corrector-puntual', 'texto', 'mano'])
/** Pulsación a partir de la cual se abren las variantes. */
const PULSACION_LARGA = 450

function Boton({ editor, herramienta: h }: { editor: Editor; herramienta: Herramienta }) {
  return (
    <button
      className="boton-herramienta"
      aria-label={h.nombre}
      aria-pressed={editor.herramientaId === h.id}
      aria-keyshortcuts={teclasDe(`herramienta.${h.id}`).join(' ') || undefined}
      title={conTecla(h.nombre, `herramienta.${h.id}`)}
      onClick={() => editor.elegirHerramienta(h.id)}
      onDoubleClick={() => dobleClic(editor, h.id)}
    >
      <h.icono size={16} />
    </button>
  )
}

/** Doble clic en el botón, como en Photoshop: Zoom a 100 %, Mano ajusta, Rotar vista endereza. */
function dobleClic(editor: Editor, id: string) {
  if (id === 'zoom') editor.zoom(1)
  else if (id === 'mano') editor.ajustarAVentana()
  else if (id === 'rotar-vista') editor.enderezarVista()
}

/** Un botón para varias herramientas: muestra la última usada. */
function BotonGrupo({ editor, grupo }: { editor: Editor; grupo: Grupo }) {
  const [sitio, setSitio] = useState<{ left: number; top: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const espera = useRef(0)
  const larga = useRef(false)
  const h = buscarHerramienta(editor.ultimaVariante[grupo.id] ?? grupo.herramientas[0])

  const abrir = () => {
    const r = boton.current!.getBoundingClientRect()
    const alto = grupo.herramientas.length * 26 + 8 + (grupo.letra ? 22 : 0)
    setSitio({ left: r.right + 4, top: Math.max(4, Math.min(r.top, window.innerHeight - alto - 4)) })
  }
  const cerrar = (devolverFoco: boolean) => {
    setSitio(null)
    if (devolverFoco) boton.current?.focus()
  }

  useEffect(() => {
    if (!sitio) return
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"], button')?.focus()
    const fuera = (e: PointerEvent) => {
      if (menu.current?.contains(e.target as Node)) return
      setSitio(null)
      // Cerrar el menú pulsando el lienzo no debe además pintar.
      if (e.target instanceof HTMLCanvasElement) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('pointerdown', fuera, true)
    return () => window.removeEventListener('pointerdown', fuera, true)
  }, [sitio])
  useEffect(() => () => clearTimeout(espera.current), [])

  function teclado(e: React.KeyboardEvent) {
    const elementos = [...menu.current!.querySelectorAll<HTMLButtonElement>('button')]
    const i = elementos.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape' || e.key === 'ArrowLeft') cerrar(true)
    else if (e.key === 'ArrowDown') elementos[(i + 1) % elementos.length].focus()
    else if (e.key === 'ArrowUp') elementos[(i - 1 + elementos.length) % elementos.length].focus()
    else if (e.key === 'Tab') return setSitio(null)
    else return
    e.preventDefault()
  }

  return (
    <>
      <button
        ref={boton}
        className="boton-herramienta con-variantes"
        data-grupo={grupo.id}
        aria-label={h.nombre}
        aria-description={`Grupo ${grupo.nombre}. Flecha derecha para ver las variantes.`}
        aria-pressed={editor.herramientaId === h.id}
        aria-haspopup="menu"
        aria-expanded={sitio !== null}
        aria-keyshortcuts={teclasDe(`herramienta.${h.id}`).join(' ') || undefined}
        title={`${conTecla(h.nombre, `herramienta.${h.id}`)}. Clic largo o derecho: más herramientas.`}
        onPointerDown={(e) => {
          larga.current = false
          if (e.button !== 0) return
          espera.current = window.setTimeout(() => {
            larga.current = true
            abrir()
          }, PULSACION_LARGA)
        }}
        onDoubleClick={() => dobleClic(editor, h.id)}
        onPointerUp={() => clearTimeout(espera.current)}
        onPointerLeave={() => clearTimeout(espera.current)}
        onContextMenu={(e) => {
          e.preventDefault()
          clearTimeout(espera.current)
          abrir()
        }}
        onClick={(e) => {
          // El clic que cierra una pulsación larga no cambia de herramienta.
          if (larga.current && e.detail !== 0) return void (larga.current = false)
          editor.elegirHerramienta(h.id)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight') return
          e.preventDefault()
          abrir()
        }}
      >
        <h.icono size={16} />
      </button>
      {sitio && (
        <div ref={menu} className="menu variantes" role="menu" aria-label={grupo.nombre} style={sitio} onKeyDown={teclado}>
          {grupo.herramientas.map((id) => {
            const v = buscarHerramienta(id)
            const tecla = teclasDe(`herramienta.${id}`)[0]
            const recorrer = grupo.letra && teclasDe(`variantes.${grupo.id}`)[0]
            return (
              <button
                key={id}
                role="menuitemradio"
                aria-checked={id === h.id}
                onClick={() => {
                  cerrar(true)
                  editor.elegirHerramienta(id)
                }}
              >
                <span className="marca-menu">{id === h.id ? <Check size={14} /> : <v.icono size={14} />}</span>
                <span>{v.nombre}</span>
                {tecla && <kbd title={recorrer ? `${atajoLegible(recorrer)} recorre las variantes` : undefined}>{atajoLegible(tecla)}</kbd>}
              </button>
            )
          })}
          {grupo.letra && teclasDe(`variantes.${grupo.id}`)[0] && (
            <p className="nota-menu">{atajoLegible(teclasDe(`variantes.${grupo.id}`)[0])} recorre las variantes</p>
          )}
        </div>
      )}
    </>
  )
}

export function BarraHerramientas({ editor }: { editor: Editor }) {
  return (
    <div className="barra-herramientas" role="toolbar" aria-label="Herramientas" aria-orientation="vertical" inert={esPanelLateral(editor.dialogo)}>
      {herramientas.map((h) => {
        const grupo = grupoDe(h.id)
        // Un grupo ocupa un solo botón, en el sitio de su primera herramienta.
        if (grupo && grupo.herramientas[0] !== h.id) return null
        return (
          <Fragment key={h.id}>
            {INICIO_DE_GRUPO.has(h.id) && <span className="separador" role="separator" />}
            {grupo ? <BotonGrupo editor={editor} grupo={grupo} /> : <Boton editor={editor} herramienta={h} />}
          </Fragment>
        )
      })}
      <span className="separador" role="separator" />
      <div className="colores">
        {(['primario', 'secundario'] as const).map((cual) => (
          <button
            key={cual}
            className={`muestra ${cual === 'primario' ? 'primaria' : 'secundaria'}`}
            style={{ background: editor[cual] }}
            aria-label={`Color ${cual}: ${editor[cual]}`}
            aria-haspopup="dialog"
            aria-expanded={editor.selectorColor?.cual === cual}
            title={`Color ${cual}`}
            onClick={() => (editor.selectorColor?.cual === cual ? editor.cerrarSelectorColor(true) : editor.abrirSelectorColor(cual))}
          />
        ))}
        <button className="boton-icono intercambiar" aria-label="Intercambiar colores" title={conTecla('Intercambiar colores', 'edicion.colores')} onClick={() => editor.intercambiarColores()}>
          <ArrowLeftRight size={16} />
        </button>
      </div>
    </div>
  )
}

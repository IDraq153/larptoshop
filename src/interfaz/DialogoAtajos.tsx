import { useState, type KeyboardEvent } from 'react'
import { atajoDeEvento, atajoLegible } from '../comandos/atajos.ts'
import * as config from '../comandos/configuracion.ts'
import { buscarComando, comandos, MENUS, type Comando } from '../comandos/registro.ts'
import type { Editor } from '../nucleo/editor.ts'
import { Ventana } from './Ventana.tsx'

const grupoDe = (c: Comando) => c.menu ?? (/^(herramienta|variantes)\./.test(c.id) ? 'Herramientas' : 'Pincel')
const GRUPOS = [...MENUS, 'Herramientas', 'Pincel']
const SOLO_MODIFICADOR = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Dead', 'Process', 'Unidentified']
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function DialogoAtajos({ editor }: { editor: Editor }) {
  const [busqueda, setBusqueda] = useState('')
  const [capturando, setCapturando] = useState<string | null>(null)
  const [conflicto, setConflicto] = useState<{ id: string; tecla: string; otros: string[] } | null>(null)
  const [mensaje, setMensaje] = useState('')
  const cerrar = () => editor.abrirDialogo(null)
  const nombre = (id: string) => `«${buscarComando(id).nombre.replace('…', '')}»`

  function fijar(pers: config.Personalizados, texto: string) {
    const guardado = config.fijarAtajos(pers)
    setMensaje(guardado ? texto : `${texto} El navegador no permite guardarlo: solo valdrá hasta que cierres la página.`)
    setConflicto(null)
    editor.notificar()
  }

  function asignar(id: string, tecla: string) {
    const aviso = config.avisoReservado(tecla)
    fijar(config.asignar(comandos, config.atajosPersonalizados(), id, [tecla]),
      `${atajoLegible(tecla)} asignado a ${nombre(id)}.${aviso ? ` ${aviso}` : ''}`)
  }

  function restablecer(id: string) {
    const pers = config.atajosPersonalizados()
    const otros = [...new Set((buscarComando(id).teclas ?? []).flatMap((t) => config.conflictos(comandos, pers, id, t)))]
    fijar(config.restablecer(comandos, pers, id),
      `${nombre(id)} restablecido.${otros.length ? ` Se le quitó el atajo a ${otros.map(nombre).join(', ')}.` : ''}`)
  }

  function capturar(e: KeyboardEvent, id: string) {
    if (capturando !== id) return
    // Tab sigue moviendo el foco: la captura no atrapa el teclado.
    if (e.key === 'Tab') return setCapturando(null)
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') {
      setCapturando(null)
      return setMensaje('Captura cancelada.')
    }
    if (SOLO_MODIFICADOR.includes(e.key)) return
    const tecla = atajoDeEvento(e.nativeEvent)
    const motivo = config.motivoNoAsignable(e.key === ' ' ? 'Space' : tecla)
    if (motivo) return setMensaje(motivo)
    setCapturando(null)
    const otros = config.conflictos(comandos, config.atajosPersonalizados(), id, tecla)
    if (otros.length) {
      setMensaje('')
      return setConflicto({ id, tecla, otros })
    }
    asignar(id, tecla)
  }

  const filtro = sinTildes(busqueda.trim())
  const visibles = comandos.filter((c) => !c.nativo && (!filtro || sinTildes(
    `${c.nombre} ${grupoDe(c)} ${config.teclasDe(c.id).map(atajoLegible).join(' ')}`,
  ).includes(filtro)))

  return (
    <Ventana titulo="Atajos de teclado" alCerrar={cerrar} clase="dialogo-atajos">
      <input type="search" autoFocus placeholder="Buscar comando o tecla" aria-label="Buscar comando o tecla" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <p className="nota">El navegador reserva Ctrl+N, Ctrl+T y Ctrl+W y no siempre los entrega a la página. Fijos: Ctrl+V pega, Esc cancela, Espacio desplaza la vista y las flechas mueven la capa. Como Ctrl+T abre una pestaña, Transformación libre usa Ctrl+Alt+T. Las variantes de un grupo comparten letra: Mayús+letra las recorre. Fijos también: Tab oculta los paneles (tras pulsar el lienzo) y los números fijan la opacidad.</p>
      <div className="lista-atajos">
        {GRUPOS.map((grupo) => {
          const delGrupo = visibles.filter((c) => grupoDe(c) === grupo)
          if (!delGrupo.length) return null
          return (
            <section key={grupo} aria-label={grupo}>
              <h3>{grupo}</h3>
              <ul>
                {delGrupo.map((c) => {
                  const teclas = config.teclasDe(c.id)
                  const cambiado = Object.hasOwn(config.atajosPersonalizados(), c.id)
                  const reservado = teclas.map(config.avisoReservado).find(Boolean)
                  return (
                    <li key={c.id} data-comando={c.id}>
                      <div className="fila-atajo">
                        <span className="nombre">{c.nombre.replace('…', '')}</span>
                        <span className="teclas">{teclas.length ? teclas.map((t) => <kbd key={t}>{atajoLegible(t)}</kbd>) : <kbd>sin atajo</kbd>}</span>
                        <button
                          className={capturando === c.id ? 'boton-principal' : 'boton'}
                          aria-label={capturando === c.id ? `Pulsa el atajo para ${c.nombre}; Esc cancela` : `Cambiar el atajo de ${c.nombre}`}
                          onClick={() => { setCapturando(c.id); setConflicto(null); setMensaje(`Pulsa el nuevo atajo para ${nombre(c.id)}. Esc cancela.`) }}
                          onKeyDown={(e) => capturar(e, c.id)}
                          onBlur={() => setCapturando((actual) => (actual === c.id ? null : actual))}
                        >
                          {capturando === c.id ? 'Pulsa…' : 'Cambiar'}
                        </button>
                        <button className="boton" aria-label={`Quitar el atajo de ${c.nombre}`} disabled={!teclas.length}
                          onClick={() => fijar(config.asignar(comandos, config.atajosPersonalizados(), c.id, []), `${nombre(c.id)} se queda sin atajo.`)}>
                          Quitar
                        </button>
                        <button className="boton" aria-label={`Restablecer el atajo de ${c.nombre}`} disabled={!cambiado} onClick={() => restablecer(c.id)}>Restablecer</button>
                      </div>
                      {reservado && <p className="nota">{reservado}</p>}
                      {conflicto?.id === c.id && (
                        <div className="conflicto" role="alert">
                          <p>{atajoLegible(conflicto.tecla)} ya lo usa {conflicto.otros.map(nombre).join(', ')}.</p>
                          <button className="boton-principal" autoFocus onClick={() => asignar(c.id, conflicto.tecla)}>Reasignar</button>
                          <button className="boton" onClick={() => { setConflicto(null); setMensaje('No se ha cambiado nada.') }}>Cancelar</button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
        {!visibles.length && <p className="nota">No hay comandos que coincidan.</p>}
      </div>
      <p className="estado-atajos" role="status">{mensaje}</p>
      <div className="botones">
        <button className="boton" onClick={() => fijar({}, 'Se han restablecido todos los atajos.')}>Restablecer todos</button>
        <button className="boton-principal" onClick={cerrar}>Cerrar</button>
      </div>
    </Ventana>
  )
}

import { Fragment, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Download, Redo2, Undo2 } from 'lucide-react'
import { esPanelLateral, type Editor } from '../nucleo/editor.ts'
import { comandos, buscarComando, MENUS, type Comando, type Menu } from '../comandos/registro.ts'
import { atajoLegible } from '../comandos/atajos.ts'
import { conTecla, teclasDe } from '../comandos/configuracion.ts'

export function BarraSuperior({ editor }: { editor: Editor }) {
  const [abierto, setAbierto] = useState<Menu | null>(null)
  const [submenu, setSubmenu] = useState<string | null>(null)
  const barra = useRef<HTMLElement>(null)
  useEffect(() => setSubmenu(null), [abierto])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (!barra.current?.contains(e.target as Node)) setAbierto(null)
    }
    window.addEventListener('pointerdown', fuera, true)
    barra.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]')?.focus()
    return () => window.removeEventListener('pointerdown', fuera, true)
  }, [abierto])

  const cerrar = (devolverFoco: boolean) => {
    if (devolverFoco) barra.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus()
    setAbierto(null)
  }

  function teclado(e: React.KeyboardEvent) {
    if (!abierto) return
    const elementos = [...barra.current!.querySelectorAll<HTMLButtonElement>('.menu button:not(:disabled)')]
    const i = elementos.indexOf(document.activeElement as HTMLButtonElement)
    const menu = MENUS.indexOf(abierto)
    const actual = document.activeElement as HTMLElement | null
    const cabecera = actual?.dataset.submenu
    const hijo = actual?.dataset.de
    if (e.key === 'Escape') cerrar(true)
    else if (e.key === 'ArrowRight' && cabecera) {
      setSubmenu(cabecera)
      setTimeout(() => barra.current?.querySelector<HTMLButtonElement>(`[data-de="${cabecera}"]:not(:disabled)`)?.focus())
    } else if (e.key === 'ArrowLeft' && hijo) {
      barra.current?.querySelector<HTMLButtonElement>(`[data-submenu="${hijo}"]`)?.focus()
      setSubmenu(null)
    }
    else if (e.key === 'ArrowDown') elementos[(i + 1) % elementos.length]?.focus()
    else if (e.key === 'ArrowUp') elementos[(i - 1 + elementos.length) % elementos.length]?.focus()
    else if (e.key === 'ArrowRight') setAbierto(MENUS[(menu + 1) % MENUS.length])
    else if (e.key === 'ArrowLeft') setAbierto(MENUS[(menu + MENUS.length - 1) % MENUS.length])
    else if (e.key === 'Tab') return setAbierto(null)
    else return
    e.preventDefault()
  }

  const elemento = (c: Comando) => (
    <button
      key={c.id}
      data-de={c.submenu}
      className={c.submenu ? 'en-submenu' : undefined}
      role={c.marcado ? 'menuitemcheckbox' : 'menuitem'}
      aria-checked={c.marcado?.(editor)}
      disabled={c.habilitado ? !c.habilitado(editor) : false}
      onClick={() => {
        cerrar(false)
        ;(document.activeElement as HTMLElement | null)?.blur()
        c.ejecutar(editor)
      }}
    >
      <span className="marca-menu">{c.marcado?.(editor) && <Check size={16} />}</span>
      <span>{c.nombre}</span>
      {teclasDe(c.id).length > 0 && <kbd>{atajoLegible(teclasDe(c.id)[0])}</kbd>}
    </button>
  )

  /** Los comandos de un menú, juntando los de cada submenú bajo su cabecera. */
  const contenido = (menu: Menu) => {
    const lista = comandos.filter((c) => c.menu === menu)
    return lista.map((c, i) => {
      if (!c.submenu) return elemento(c)
      if (lista[i - 1]?.submenu === c.submenu) return null
      const desplegado = submenu === c.submenu
      return (
        <Fragment key={c.submenu}>
          <button role="menuitem" aria-haspopup="menu" aria-expanded={desplegado} data-submenu={c.submenu} onClick={() => setSubmenu(desplegado ? null : c.submenu!)}>
            <span className="marca-menu">{desplegado ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
            <span>{c.submenu}</span>
          </button>
          {desplegado && lista.filter((x) => x.submenu === c.submenu).map(elemento)}
        </Fragment>
      )
    })
  }

  const deshacer = buscarComando('edicion.deshacer')
  const rehacer = buscarComando('edicion.rehacer')

  return (
    <header className="barra-superior" ref={barra} onKeyDown={teclado} inert={esPanelLateral(editor.dialogo)}>
      <div className="marca">
        <img src="./icono.svg" alt="" width={16} height={16} />
        <h1>LarpToshop</h1>
      </div>
      <nav aria-label="Menú principal">
        {MENUS.map((menu) => (
          <div className="contenedor-menu" key={menu}>
            <button
              className="boton-menu"
              aria-haspopup="menu"
              aria-expanded={abierto === menu}
              onClick={() => setAbierto(abierto === menu ? null : menu)}
              onPointerEnter={() => abierto && setAbierto(menu)}
            >
              {menu}
            </button>
            {abierto === menu && (
              <div className="menu" role="menu" aria-label={menu}>
                {contenido(menu)}
              </div>
            )}
          </div>
        ))}
      </nav>
      <div className="acciones">
        <button className="boton-icono" aria-label="Deshacer" title={conTecla('Deshacer', deshacer.id)} disabled={!deshacer.habilitado!(editor)} onClick={() => deshacer.ejecutar(editor)}>
          <Undo2 size={16} />
        </button>
        <button className="boton-icono" aria-label="Rehacer" title={conTecla('Rehacer', rehacer.id)} disabled={!rehacer.habilitado!(editor)} onClick={() => rehacer.ejecutar(editor)}>
          <Redo2 size={16} />
        </button>
        <button className="boton" aria-label="Exportar" title={conTecla('Exportar', 'archivo.exportar')} onClick={() => buscarComando('archivo.exportar').ejecutar(editor)}>
          <Download size={16} /> <span className="texto-exportar">Exportar</span>
        </button>
      </div>
    </header>
  )
}

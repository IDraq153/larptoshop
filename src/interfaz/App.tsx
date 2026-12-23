import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { PanelRight } from 'lucide-react'
import { esPanelLateral, type Editor } from '../nucleo/editor.ts'
import { atajoDeEvento } from '../comandos/atajos.ts'
import { comandoDeAtajo, moverConFlecha } from '../comandos/registro.ts'
import { abrirArchivo, pegarComoCapa } from '../archivo/abrir.ts'
import { AreaLienzo } from './AreaLienzo.tsx'
import { BarraSuperior } from './BarraSuperior.tsx'
import { BarraOpciones } from './BarraOpciones.tsx'
import { BarraHerramientas } from './BarraHerramientas.tsx'
import { PanelCapas } from './PanelCapas.tsx'
import { PanelTrazados } from './PanelTrazados.tsx'
import { PanelHistorial } from './PanelHistorial.tsx'
import { PanelTexto } from './PanelTexto.tsx'
import { PanelMuestras } from './PanelMuestras.tsx'
import { SelectorColor } from './SelectorColor.tsx'
import { PanelInfo } from './PanelInfo.tsx'
import { BarraEstado } from './BarraEstado.tsx'
import { Dialogos } from './Dialogos.tsx'
import { Avisos } from './Avisos.tsx'

function esCampoDeTexto(el: EventTarget | null): boolean {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['range', 'checkbox', 'radio', 'color', 'button', 'file'].includes(el.type)
  return el instanceof HTMLElement && el.isContentEditable
}

export function App({ editor }: { editor: Editor }) {
  useSyncExternalStore(editor.suscribir, () => editor.version)
  const [espacio, setEspacio] = useState(false)
  const [panelesAbiertos, setPanelesAbiertos] = useState(false)
  const [soltando, setSoltando] = useState(false)
  const selector = useRef<HTMLInputElement>(null)
  /** Lo último fue un clic en el lienzo: entonces Tab oculta paneles en vez de navegar. */
  const enLienzo = useRef(false)
  const cifra = useRef({ texto: '', hora: 0 })

  useEffect(() => {
    editor.pedirArchivo = () => selector.current?.click()

    const bajar = (e: KeyboardEvent) => {
      // Los menús y los diálogos gestionan su propio teclado.
      if (e.defaultPrevented) return
      const atajo = atajoDeEvento(e)
      if (editor.dialogo) {
        // Con un ajuste o filtro abierto se puede cancelar y manejar la vista.
        if (!esPanelLateral(editor.dialogo)) return
        if (e.key === 'Escape') editor.abrirDialogo(null)
        else if (e.ctrlKey || e.metaKey) {
          const comando = comandoDeAtajo(atajo, editor)
          if (!comando) return
          e.preventDefault()
          if (comando.id.startsWith('ver.')) comando.ejecutar(editor)
        }
        return
      }
      if (e.key === 'Escape') {
        if (editor.selectorPunta) return editor.abrirSelectorPunta(null)
        if (editor.selectorColor) return editor.cerrarSelectorColor(false)
        if (!editor.enGesto && !editor.transformacion && !editor.edicionTexto && editor.herramientaLienzo.alTecla?.(editor, e)) return
        if (editor.enGesto) editor.cancelarGesto()
        else if (editor.transformacion) editor.cancelarTransformacion()
        else if (editor.edicionTexto) editor.cancelarTexto()
        else if (editor.ajustePendiente) {
          editor.descartarPrevia()
          editor.notificar()
        } else if (editor.marcoRecorte) editor.fijarMarco(null)
        return
      }
      if (e.key === 'Tab') {
        // Solo sin nada enfocado y tras usar el lienzo: la navegación con teclado no cambia.
        if (enLienzo.current && !e.shiftKey && !e.ctrlKey && !e.altKey && document.activeElement === document.body) {
          e.preventDefault()
          editor.alternarPaneles()
        } else enLienzo.current = false
        return
      }
      // Durante un arrastre no se ejecuta ningún atajo.
      if (editor.enGesto) {
        if (e.ctrlKey || e.metaKey || e.code === 'Space') e.preventDefault()
        return
      }
      const destino = e.target instanceof HTMLElement ? e.target : document.body
      // Un contorno o un marco a medias atiende Intro, Esc y Retroceso antes que nadie.
      if (!esCampoDeTexto(destino) && !e.ctrlKey && !e.altKey && !(e.key === 'Enter' && destino.matches('button:focus-visible'))
        && editor.herramientaLienzo.alTecla?.(editor, e)) {
        e.preventDefault()
        return
      }
      // Una lista desplegable enfocada (p. ej. el modo de fusión) no bloquea los atajos con Ctrl.
      if (esCampoDeTexto(destino) && !(destino instanceof HTMLSelectElement && (e.ctrlKey || e.metaKey))) {
        // En un campo solo se atienden los que, si no, activarían funciones del navegador.
        const comando = comandoDeAtajo(atajo)
        if (comando && (e.ctrlKey || e.metaKey) && /^(ver\.|archivo\.)/.test(comando.id)) {
          e.preventDefault()
          comando.ejecutar(editor)
        }
        return
      }
      if (/^(Control|Meta)$/.test(e.key)) return
      if (e.code === 'Space') {
        // Un botón enfocado con el teclado conserva su comportamiento normal.
        if (destino.matches('button, input') && destino.matches(':focus-visible')) return
        e.preventDefault()
        setEspacio(true)
        return
      }
      if (e.key === 'Enter' && (editor.marcoRecorte || editor.transformacion)) {
        if (destino.matches('button') && destino.matches(':focus-visible')) return
        e.preventDefault()
        if (editor.transformacion) editor.aplicarTransformacion()
        else editor.aplicarRecorte()
        return
      }
      if (e.key === 'Alt') e.preventDefault()
      const enDeslizador = destino instanceof HTMLInputElement && destino.type === 'range'
      if (e.key.startsWith('Arrow') && !e.ctrlKey && !e.altKey) {
        if (!enDeslizador && moverConFlecha(editor, e.key, e.shiftKey)) e.preventDefault()
        return
      }
      // Borrar a media transformación la aplicaría y borraría algo por sorpresa.
      if (editor.transformacion && (e.key === 'Delete' || e.key === 'Backspace')) return
      const comando = comandoDeAtajo(atajo, editor)
      if (!comando) {
        // Números: opacidad del pincel (o de la capa con Mover). Dos seguidos, el valor exacto.
        if (/^\d$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.repeat && !editor.transformacion) {
          const ahora = performance.now()
          const seguida = ahora - cifra.current.hora < 600 && cifra.current.texto.length === 1
          const texto = seguida ? cifra.current.texto + e.key : e.key
          cifra.current = { texto, hora: ahora }
          const valor = seguida ? Number(texto) || 100 : texto === '0' ? 100 : Number(texto) * 10
          const h = editor.herramienta
          if (h.opciones.some((o) => o.clave === 'opacidad')) editor.fijarOpcion('opacidad', Math.max(1, valor))
          else if (h.id === 'mover') editor.cambiarCapa(editor.capaActiva.id, { opacidad: valor / 100 }, 'Opacidad de capa')
        }
        return
      }
      e.preventDefault()
      if (e.repeat && /^(herramienta\.|variantes\.|archivo\.|transformar\.)/.test(comando.id)) return
      if (!comando.habilitado || comando.habilitado(editor)) comando.ejecutar(editor)
    }

    const subir = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (!esCampoDeTexto(e.target)) e.preventDefault()
        setEspacio(false)
      }
      if (e.key === 'Alt') {
        e.preventDefault()
        if (!editor.enGesto) editor.herramientaLienzo.alSoltarTecla?.(editor, e)
      }
      if (e.key.startsWith('Arrow')) editor.confirmarAjuste()
    }

    const puntero = (e: PointerEvent) => { enLienzo.current = e.target instanceof HTMLCanvasElement }
    const foco = () => { if (document.activeElement !== document.body) enLienzo.current = false }

    const perderFoco = () => {
      setEspacio(false)
      editor.cancelarGesto()
      editor.confirmarAjuste()
    }

    const pegar = (e: ClipboardEvent) => {
      if (editor.dialogo || editor.enGesto || esCampoDeTexto(e.target)) return
      const archivo = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))?.getAsFile()
      if (!archivo) return
      e.preventDefault()
      void pegarComoCapa(editor, archivo)
    }

    const salir = (e: BeforeUnloadEvent) => {
      if (editor.hayCambios || editor.edicionTexto?.contenido || editor.transformacion) e.preventDefault()
    }

    const conArchivos = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false
    const arrastrar = (e: DragEvent) => {
      if (!conArchivos(e)) return
      e.preventDefault()
      setSoltando(true)
    }
    const salirArrastre = (e: DragEvent) => {
      if (!e.relatedTarget) setSoltando(false)
    }
    const soltar = (e: DragEvent) => {
      if (!conArchivos(e)) return
      e.preventDefault()
      setSoltando(false)
      const archivo = e.dataTransfer?.files[0]
      if (archivo && !editor.dialogo) void abrirArchivo(editor, archivo)
    }

    window.addEventListener('pointerdown', puntero, true)
    window.addEventListener('focusin', foco)
    window.addEventListener('keydown', bajar)
    window.addEventListener('keyup', subir)
    window.addEventListener('blur', perderFoco)
    window.addEventListener('paste', pegar)
    window.addEventListener('beforeunload', salir)
    window.addEventListener('dragover', arrastrar)
    window.addEventListener('dragleave', salirArrastre)
    window.addEventListener('drop', soltar)
    return () => {
      window.removeEventListener('pointerdown', puntero, true)
      window.removeEventListener('focusin', foco)
      window.removeEventListener('keydown', bajar)
      window.removeEventListener('keyup', subir)
      window.removeEventListener('blur', perderFoco)
      window.removeEventListener('paste', pegar)
      window.removeEventListener('beforeunload', salir)
      window.removeEventListener('dragover', arrastrar)
      window.removeEventListener('dragleave', salirArrastre)
      window.removeEventListener('drop', soltar)
    }
  }, [editor])

  // Con un ajuste o filtro abierto solo se usan su panel y la vista.
  const bloqueado = esPanelLateral(editor.dialogo)

  return (
    <div className={`aplicacion${editor.panelesOcultos ? ' sin-paneles' : ''}`}>
      <BarraSuperior editor={editor} />
      <div className="fila-opciones" inert={bloqueado}>
        <BarraOpciones editor={editor} />
        <button
          className="boton-icono solo-estrecho"
          aria-label="Mostrar u ocultar capas e historial"
          aria-expanded={panelesAbiertos}
          onClick={() => setPanelesAbiertos(!panelesAbiertos)}
        >
          <PanelRight size={16} />
        </button>
      </div>
      <BarraHerramientas editor={editor} />
      <AreaLienzo editor={editor} espacio={espacio} />
      <aside className={`paneles${panelesAbiertos ? ' abiertos' : ''}`} inert={bloqueado}>
        <PanelInfo editor={editor} />
        <PanelTexto editor={editor} />
        <PanelMuestras editor={editor} />
        <PanelCapas editor={editor} />
        <PanelTrazados editor={editor} />
        <PanelHistorial editor={editor} />
      </aside>
      <BarraEstado editor={editor} />
      {editor.selectorColor && <SelectorColor editor={editor} />}
      <input
        ref={selector}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/json,.json"
        hidden
        onChange={(e) => {
          const archivo = e.target.files?.[0]
          e.target.value = ''
          if (archivo) void abrirArchivo(editor, archivo)
        }}
      />
      <Dialogos editor={editor} />
      <Avisos editor={editor} />
      {soltando && <div className="capa-soltar">Suelta la imagen o el proyecto para abrirlo</div>}
    </div>
  )
}

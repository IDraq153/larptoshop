import { useEffect, useRef, useState } from 'react'
import { esPanelLateral, type Editor } from '../nucleo/editor.ts'
import { Compositor } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { buscarHerramienta } from '../herramientas/indice.ts'
import type { EventoPuntero, Herramienta } from '../herramientas/tipos.ts'
import { aDocumento, girar } from '../nucleo/vista.ts'
import { dibujarMedidas } from '../herramientas/cuentagotas.ts'
import { dibujarVelo } from '../herramientas/mascaraRapida.ts'
import { arrastrarGuia, empezarGuia, guiaEn, guiasVisibles, REGLA } from '../herramientas/guias.ts'
import { mover, rectDeMovimiento } from '../herramientas/mover.ts'
import type { Punto, Vista } from '../nucleo/tipos.ts'
import { dibujarVectores } from '../herramientas/vector/capaVisual.ts'
import { EditorTexto } from './EditorTexto.tsx'
import { Hormigas } from './Hormigas.tsx'
import { SelectorPunta } from './SelectorPunta.tsx'

const CASILLA = 8

/** Herramientas en las que Ctrl no se convierte en Mover. */
const SIN_MOVER_TEMPORAL = new Set(['transformar', 'mover', 'mano', 'zoom', 'rotar-vista', 'recortar', 'recorte-perspectiva', 'mascara-rapida', 'guia', 'texto', 'texto-vertical', 'mascara-texto', 'mascara-texto-vertical',
  // La pluma usa Ctrl para seleccionar puntos.
  'pluma', 'pluma-libre', 'pluma-curvatura', 'anadir-ancla', 'eliminar-ancla', 'convertir-ancla', 'seleccion-trazado', 'seleccion-directa'])
const DOBLE_CLIC = 400

/** Guías sobre la imagen, en el marco de la vista (que ya puede venir girado). */
function dibujarGuias(g: CanvasRenderingContext2D, editor: Editor, escala: number): void {
  // Solo lo que se ve, en coordenadas del marco: con líneas enormes Chrome no las pinta.
  const { x, y, angulo = 0 } = editor.vista
  const { ancho, alto } = editor.tamanoVista
  const visibles = [{ x: 0, y: 0 }, { x: ancho, y: 0 }, { x: ancho, y: alto }, { x: 0, y: alto }]
    .map((p) => girar({ x: p.x - x, y: p.y - y }, -angulo))
  const xs = visibles.map((p) => p.x), ys = visibles.map((p) => p.y)
  g.save()
  g.strokeStyle = '#3fd6c8'
  g.lineWidth = 1
  g.beginPath()
  for (const guia of guiasVisibles(editor)) {
    const p = Math.round(guia.posicion * escala) + 0.5
    if (guia.eje === 'v') {
      g.moveTo(p, Math.min(...ys))
      g.lineTo(p, Math.max(...ys))
    } else {
      g.moveTo(Math.min(...xs), p)
      g.lineTo(Math.max(...xs), p)
    }
  }
  g.stroke()
  g.restore()
}

/** Reglas en los bordes superior e izquierdo. Las marcas solo con la vista derecha. */
function dibujarReglas(g: CanvasRenderingContext2D, v: Vista, ancho: number, alto: number, cursor: Punto | null): void {
  g.save()
  g.fillStyle = '#0d1a2d'
  g.fillRect(0, 0, ancho, REGLA)
  g.fillRect(0, 0, REGLA, alto)
  g.strokeStyle = '#2a3d5c'
  g.fillStyle = '#9db0cc'
  g.font = '9px system-ui'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(0, REGLA - 0.5)
  g.lineTo(ancho, REGLA - 0.5)
  g.moveTo(REGLA - 0.5, 0)
  g.lineTo(REGLA - 0.5, alto)
  if (!v.angulo) {
    // Separación «redonda» de al menos 50 px en pantalla.
    const base = 10 ** Math.floor(Math.log10(50 / v.escala))
    const paso = [1, 2, 5, 10].map((k) => k * base).find((p) => p * v.escala >= 50) ?? base * 10
    const menor = paso / 5
    for (const horizontal of [true, false]) {
      const origen = horizontal ? v.x : v.y
      const largo = horizontal ? ancho : alto
      for (let i = Math.ceil((REGLA - origen) / v.escala / menor); origen + i * menor * v.escala <= largo; i++) {
        const p = Math.round(origen + i * menor * v.escala) + 0.5
        const grande = i % 5 === 0
        const desde = grande ? 0 : REGLA - 4
        if (horizontal) {
          g.moveTo(p, desde)
          g.lineTo(p, REGLA)
          if (grande) g.fillText(String(Math.round(i * menor)), p + 2, 9)
        } else {
          g.moveTo(desde, p)
          g.lineTo(REGLA, p)
          if (grande) {
            g.save()
            g.translate(9, p + 2)
            g.rotate(Math.PI / 2)
            g.fillText(String(Math.round(i * menor)), 0, 0)
            g.restore()
          }
        }
      }
    }
    if (cursor) {
      g.moveTo(v.x + cursor.x * v.escala, 0)
      g.lineTo(v.x + cursor.x * v.escala, REGLA)
      g.moveTo(0, v.y + cursor.y * v.escala)
      g.lineTo(REGLA, v.y + cursor.y * v.escala)
    }
  }
  g.stroke()
  g.restore()
}

/** ¿El punto está sobre un tirador (o junto a una esquina) de los controles de Mover? */
function sobreControles(editor: Editor, p: Punto): boolean {
  if (editor.herramientaLienzo !== mover || !editor.opcion<boolean>('controles', 'mover')) return false
  const r = rectDeMovimiento(editor.documento, editor.seleccionadas)
  if (!r) return false
  const t = 8 / editor.vista.escala
  const tirador = [0, 0.5, 1].some((u) => [0, 0.5, 1].some((v) =>
    (u !== 0.5 || v !== 0.5) && Math.abs(p.x - r.x - u * r.ancho) <= t && Math.abs(p.y - r.y - v * r.alto) <= t))
  const fuera = p.x < r.x || p.y < r.y || p.x > r.x + r.ancho || p.y > r.y + r.alto
  const junto = [0, 1].some((u) => [0, 1].some((v) => Math.hypot(p.x - r.x - u * r.ancho, p.y - r.y - v * r.alto) <= t * 3))
  return tirador || (fuera && junto)
}

/** La herramienta que tomaría el lienzo mientras se mantiene Ctrl o Alt. */
function temporalDe(editor: Editor, ctrl: boolean, alt: boolean): Herramienta | null {
  const actual = editor.herramientaLienzo
  if (editor.enGesto || actual.enCurso?.()) return null
  if (ctrl && !SIN_MOVER_TEMPORAL.has(actual.id)) return mover
  if (alt && !ctrl && actual.altToma) return buscarHerramienta('cuentagotas')
  return null
}

function tablero(g: CanvasRenderingContext2D): CanvasPattern {
  const t = crearLienzo(CASILLA * 2, CASILLA * 2)
  const c = contexto(t)
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, t.width, t.height)
  c.fillStyle = '#cccccc'
  c.fillRect(0, 0, CASILLA, CASILLA)
  c.fillRect(CASILLA, CASILLA, CASILLA, CASILLA)
  return g.createPattern(t, 'repeat')!
}

export function AreaLienzo({ editor, espacio }: { editor: Editor; espacio: boolean }) {
  const caja = useRef<HTMLDivElement>(null)
  const pantalla = useRef<HTMLCanvasElement>(null)
  const boton = useRef<number | null>(null)
  const ultimo = useRef<EventoPuntero | null>(null)
  const clic = useRef({ hora: 0, x: 0, y: 0, n: 0 })
  /** Espacio pulsado, también durante un arrastre (cuando App no atiende teclas). */
  const barraEspacio = useRef(false)
  const [teclas, setTeclas] = useState({ ctrl: false, alt: false })
  const modificadores = useRef(teclas)

  useEffect(() => {
    const fijar = (ctrl: boolean, alt: boolean) => {
      const m = modificadores.current
      if (m.ctrl === ctrl && m.alt === alt) return
      modificadores.current = { ctrl, alt }
      setTeclas(modificadores.current)
      editor.repintarVista()
    }
    const tecla = (e: KeyboardEvent) => fijar(e.ctrlKey || e.metaKey, e.altKey)
    const soltar = () => fijar(false, false)
    window.addEventListener('keydown', tecla)
    window.addEventListener('keyup', tecla)
    window.addEventListener('blur', soltar)
    return () => {
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('keyup', tecla)
      window.removeEventListener('blur', soltar)
    }
  }, [editor])

  // Pulsar o soltar Mayús, Alt, Ctrl o Espacio durante un arrastre actúa sin esperar a mover el ratón.
  useEffect(() => {
    const teclas = (e: KeyboardEvent) => {
      if (e.code === 'Space') barraEspacio.current = e.type === 'keydown'
      const clave = e.key === 'Shift' ? 'mayus' : e.key === 'Alt' ? 'alt' : e.key === 'Control' || e.key === 'Meta' ? 'ctrl' : e.code === 'Space' ? 'espacio' : null
      if (!clave || !editor.enGesto || !ultimo.current) return
      ultimo.current = { ...ultimo.current, [clave]: e.type === 'keydown' }
      editor.moverGesto(ultimo.current)
    }
    const soltar = () => { barraEspacio.current = false }
    window.addEventListener('keydown', teclas)
    window.addEventListener('keyup', teclas)
    window.addEventListener('blur', soltar)
    return () => {
      window.removeEventListener('blur', soltar)
      window.removeEventListener('keydown', teclas)
      window.removeEventListener('keyup', teclas)
    }
  }, [editor])

  useEffect(() => {
    const lienzo = pantalla.current!
    const g = contexto(lienzo)
    const patron = tablero(g)
    const compuesto = crearLienzo(1, 1)
    const compositor = new Compositor()
    let cuadro = 0

    function pintar() {
      cuadro = 0
      const doc = editor.visible
      let sucio = editor.tomarSucio()
      if (compuesto.width !== doc.ancho || compuesto.height !== doc.alto) {
        compuesto.width = doc.ancho
        compuesto.height = doc.alto
        sucio = 'todo'
      }
      if (sucio) compositor.componer(contexto(compuesto), doc, sucio === 'todo' ? undefined : sucio)

      const dpr = window.devicePixelRatio || 1
      const { ancho, alto } = editor.tamanoVista
      const { escala, x, y, angulo = 0 } = editor.vista
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, ancho, alto)

      const w = doc.ancho * escala
      const h = doc.alto * escala
      // Con la vista girada todo se dibuja en el marco girado, con origen en la imagen.
      const marco: Vista = angulo ? { escala, x: 0, y: 0, angulo } : editor.vista
      g.save()
      if (angulo) {
        g.translate(x, y)
        g.rotate((angulo * Math.PI) / 180)
      }
      const ox = marco.x, oy = marco.y
      g.save()
      g.translate(ox, oy)
      g.fillStyle = patron
      g.fillRect(0, 0, w, h)
      g.restore()

      g.imageSmoothingEnabled = escala < 2
      g.imageSmoothingQuality = 'high'
      g.drawImage(compuesto, ox, oy, w, h)
      dibujarVelo(g, editor, ox, oy, escala)

      const paso = editor.pasoCuadricula
      if (editor.cuadricula && paso * escala >= 4) {
        g.beginPath()
        const desdeX = angulo ? 1 : Math.max(1, Math.floor(-x / escala / paso))
        const desdeY = angulo ? 1 : Math.max(1, Math.floor(-y / escala / paso))
        for (let i = desdeX * paso; i < doc.ancho && (angulo || ox + i * escala <= ancho); i += paso) {
          const px = Math.round(ox + i * escala) + 0.5
          g.moveTo(px, oy)
          g.lineTo(px, oy + h)
        }
        for (let i = desdeY * paso; i < doc.alto && (angulo || oy + i * escala <= alto); i += paso) {
          const py = Math.round(oy + i * escala) + 0.5
          g.moveTo(ox, py)
          g.lineTo(ox + w, py)
        }
        g.lineWidth = 1
        g.strokeStyle = 'rgba(128,128,128,0.75)'
        g.stroke()
      }

      g.strokeStyle = '#000000'
      g.lineWidth = 1
      g.strokeRect(Math.round(ox) - 0.5, Math.round(oy) - 0.5, Math.round(w) + 1, Math.round(h) + 1)

      g.save()
      g.translate(ox, oy)
      dibujarGuias(g, editor, escala)
      g.restore()
      dibujarMedidas(g, editor, marco)
      dibujarVectores(g, editor, marco)
      // Con una herramienta temporal no se dibujan las ayudas de la actual.
      if (!editor.edicionTexto && (editor.enGesto || !temporalDe(editor, modificadores.current.ctrl, modificadores.current.alt))) {
        editor.herramientaLienzo.dibujarGuia?.(g, editor, marco, editor.cursor)
      }
      g.restore()
      if (editor.reglas) dibujarReglas(g, editor.vista, ancho, alto, editor.cursor)
    }

    const pedir = () => { cuadro ||= requestAnimationFrame(pintar) }

    let primera = true
    function medir() {
      const { width, height } = caja.current!.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      lienzo.width = Math.max(1, Math.round(width * dpr))
      lienzo.height = Math.max(1, Math.round(height * dpr))
      if (width > 0 && height > 0) {
        if (primera) {
          primera = false
          editor.tamanoVista = { ancho: width, alto: height }
          editor.ajustarAVentana()
        } else if (width !== editor.tamanoVista.ancho || height !== editor.tamanoVista.alto) {
          editor.redimensionarVista(width, height)
        }
      }
      pedir()
    }

    const observador = new ResizeObserver(medir)
    observador.observe(caja.current!)
    // Cambia al mover la ventana entre pantallas o al usar el zoom del navegador.
    window.addEventListener('resize', medir)
    const quitarPintura = editor.suscribirPintura(pedir)
    const quitarCursor = editor.suscribirCursor(pedir)
    editor.invalidar()

    function rueda(e: WheelEvent) {
      e.preventDefault()
      const unidad = e.deltaMode === 1 ? 32 : 1
      if (e.ctrlKey || e.metaKey) {
        const r = lienzo.getBoundingClientRect()
        const factor = Math.exp(-Math.max(-100, Math.min(100, e.deltaY * unidad)) * 0.0022)
        editor.zoom(editor.vista.escala * factor, { x: e.clientX - r.left, y: e.clientY - r.top })
      } else if (e.shiftKey && !e.deltaX) {
        editor.desplazar(-e.deltaY * unidad, 0)
      } else {
        editor.desplazar(-e.deltaX * unidad, -e.deltaY * unidad)
      }
    }
    lienzo.addEventListener('wheel', rueda, { passive: false })

    return () => {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      window.removeEventListener('resize', medir)
      lienzo.removeEventListener('wheel', rueda)
      quitarPintura()
      quitarCursor()
    }
  }, [editor])

  function evento(e: PointerEvent): EventoPuntero {
    const r = pantalla.current!.getBoundingClientRect()
    const sx = e.clientX - r.left
    const sy = e.clientY - r.top
    return {
      sx, sy,
      ...aDocumento(editor.vista, { x: sx, y: sy }),
      mayus: e.shiftKey,
      alt: e.altKey,
      ctrl: e.ctrlKey || e.metaKey,
      espacio: barraEspacio.current || espacio,
      clics: clic.current.n,
      // Solo un lápiz óptico da una presión útil.
      presion: e.pointerType === 'pen' ? e.pressure : undefined,
      boton: e.button,
    }
  }

  /** Qué herramienta atiende una pulsación y con qué evento (temporales de Photoshop). */
  function elegir(ev: EventoPuntero, soloVista: boolean): { herramienta: Herramienta; ev: EventoPuntero } | null {
    const actual = editor.herramientaLienzo
    if (ev.boton === 1) return { herramienta: buscarHerramienta('mano'), ev: { ...ev, boton: 0 } }
    if (ev.boton === 2) return actual.id === 'cuentagotas' ? { herramienta: actual, ev } : null
    if (ev.boton !== 0) return null
    // Con el selector de color abierto, el clic toma el color para él.
    if (editor.selectorColor && !ev.espacio) {
      return { herramienta: buscarHerramienta('cuentagotas'), ev: { ...ev, alt: editor.selectorColor.cual === 'secundario' } }
    }
    // Ctrl+Espacio acerca; con Alt además, aleja. Espacio solo es la mano.
    if (ev.espacio && ev.ctrl) return { herramienta: buscarHerramienta('zoom'), ev }
    if (ev.espacio || soloVista) return { herramienta: buscarHerramienta('mano'), ev }
    if (editor.reglas && (ev.sx < REGLA || ev.sy < REGLA)) {
      empezarGuia(editor, -1, ev.sy < REGLA ? 'h' : 'v', ev)
      return { herramienta: arrastrarGuia, ev }
    }
    if (ev.alt && !ev.ctrl && actual.altToma) {
      return { herramienta: buscarHerramienta('cuentagotas'), ev: { ...ev, alt: false } }
    }
    const moviendo = actual === mover || (ev.ctrl && !SIN_MOVER_TEMPORAL.has(actual.id) && !actual.enCurso?.())
    const guia = moviendo ? guiaEn(editor, ev) : -1
    if (guia >= 0) {
      empezarGuia(editor, guia, 'v', ev)
      return { herramienta: arrastrarGuia, ev }
    }
    if (moviendo && actual !== mover) return { herramienta: mover, ev: { ...ev, ctrl: false } }
    if (sobreControles(editor, ev)) {
      editor.iniciarTransformacion()
      return { herramienta: editor.herramientaLienzo, ev }
    }
    return { herramienta: actual, ev }
  }

  // Con un ajuste o filtro abierto, el lienzo solo permite desplazar la vista.
  const soloVista = esPanelLateral(editor.dialogo)
  const [sobre, setSobre] = useState<string | null>(null)
  // Con Ctrl mantenido se ve el cursor de Mover, y con Alt el del cuentagotas.
  const temporal = temporalDe(editor, teclas.ctrl, teclas.alt)
  const cursor = editor.enGesto && espacio ? 'grabbing' : espacio || soloVista ? 'grab'
    : editor.selectorColor ? 'crosshair'
    : temporal?.cursor ?? ((editor.herramientaLienzo.cursorEn && sobre) || editor.herramientaLienzo.cursor)

  return (
    <main className="area-lienzo" ref={caja}>
      <canvas
        ref={pantalla}
        aria-label={`Lienzo de ${editor.documento.ancho} por ${editor.documento.alto} píxeles`}
        style={{ cursor }}
        onContextMenu={(e) => {
          e.preventDefault()
          // Clic derecho con un pincel: el selector de puntas junto al cursor.
          const h = editor.herramientaLienzo
          if (!editor.enGesto && !soloVista && h.opciones.some((o) => o.tipo === 'punta')) editor.abrirSelectorPunta({ x: e.clientX, y: e.clientY })
        }}
        onPointerDown={(e) => {
          e.preventDefault()
          if (editor.enGesto) return
          // Pulsar el lienzo con el selector abierto solo lo cierra.
          if (editor.selectorPunta) {
            editor.abrirSelectorPunta(null)
            if (e.button !== 1) return
          }
          ;(document.activeElement as HTMLElement | null)?.blur()
          const c = clic.current
          const seguido = e.timeStamp - c.hora < DOBLE_CLIC && Math.hypot(e.clientX - c.x, e.clientY - c.y) <= 5
          clic.current = { hora: e.timeStamp, x: e.clientX, y: e.clientY, n: seguido ? c.n + 1 : 1 }
          const elegido = elegir(evento(e.nativeEvent), soloVista)
          if (!elegido) return
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* puntero ya suelto */ }
          boton.current = e.button
          ultimo.current = elegido.ev
          editor.iniciarGesto(elegido.ev, elegido.herramienta)
        }}
        onPointerMove={(e) => {
          const ev = evento(e.nativeEvent)
          editor.moverCursor({ x: ev.x, y: ev.y })
          ultimo.current = ev
          const h = editor.herramientaLienzo
          setSobre(h.cursorEn?.(editor, ev) ?? null)
          if (!editor.enGesto) return h.alPasar?.(editor, ev)
          const juntos = e.nativeEvent.getCoalescedEvents?.() ?? []
          if (juntos.length > 1) juntos.forEach((c) => editor.moverGesto({ ...evento(c), mayus: e.shiftKey, ctrl: ev.ctrl, alt: e.altKey }))
          else editor.moverGesto(ev)
        }}
        onPointerUp={(e) => {
          if (e.button !== boton.current) return
          boton.current = null
          editor.terminarGesto(evento(e.nativeEvent))
        }}
        onPointerCancel={() => editor.cancelarGesto()}
        onPointerLeave={() => editor.moverCursor(null)}
      />
      <Hormigas editor={editor} />
      {editor.selectorPunta && <SelectorPunta editor={editor} />}
      {editor.edicionTexto && <EditorTexto editor={editor} />}
    </main>
  )
}

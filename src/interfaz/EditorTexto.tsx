import { useEffect, useRef } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { altoDeLinea, desdeAncla, escalaHorizontal, fuenteCss, maquetar, medidorDe, separacionLetras } from '../nucleo/texto.ts'
import { aPantalla, girar } from '../nucleo/vista.ts'

const ALINEADO = { izquierda: 'start', centro: 'center', derecha: 'end', justificada: 'justify' } as const

/** Cuadro de escritura colocado sobre el lienzo, a la misma escala. */
export function EditorTexto({ editor }: { editor: Editor }) {
  const campo = useRef<HTMLTextAreaElement>(null)
  const t = editor.edicionTexto!
  const datos = editor.datosTexto(t.contenido, t.color)
  const { escala, angulo = 0 } = editor.vista
  const sx = escalaHorizontal(datos)

  const medir = medidorDe(datos)
  const maqueta = maquetar(datos, medir)
  // Holgura para que el texto de punto no salte de línea mientras se escribe.
  const holgura = datos.caja ? 0 : datos.tamano
  const ancho = maqueta.ancho + (datos.vertical ? 0 : holgura * sx)
  const alto = maqueta.alto + (datos.vertical ? holgura : 0)
  const d = desdeAncla(datos, ancho, alto)
  const giro = girar({ x: d.x * escala, y: d.y * escala }, angulo)
  const ancla = aPantalla(editor.vista, t)

  useEffect(() => {
    campo.current?.focus({ preventScroll: true })
  }, [t.capaId])

  return (
    <textarea
      ref={campo}
      className={`editor-texto${datos.caja ? ' parrafo' : ''}`}
      aria-label="Texto de la capa. Ctrl+Intro confirma, Escape cancela."
      value={t.contenido}
      spellCheck={false}
      wrap={datos.caja ? 'soft' : 'off'}
      onChange={(e) => editor.escribirTexto(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          editor.cancelarTexto()
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          editor.confirmarTexto()
        }
      }}
      style={{
        left: ancla.x + giro.x,
        top: ancla.y + giro.y,
        width: ancho / sx,
        height: alto,
        font: fuenteCss(datos),
        lineHeight: `${altoDeLinea(datos)}px`,
        letterSpacing: separacionLetras(datos),
        textAlign: ALINEADO[datos.alineacion ?? 'izquierda'],
        textDecoration: [datos.subrayado && 'underline', datos.tachado && 'line-through'].filter(Boolean).join(' ') || undefined,
        writingMode: datos.vertical ? 'vertical-rl' : undefined,
        textOrientation: datos.vertical ? 'upright' : undefined,
        color: t.mascara ? '#e63c3c' : datos.color,
        transform: `rotate(${angulo}deg) scale(${escala * sx}, ${escala})`,
      }}
    />
  )
}

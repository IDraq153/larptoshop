import { useEffect, useRef } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { contornoEnPantalla } from '../seleccion/contorno.ts'
import { aPantalla } from '../nucleo/vista.ts'
import type { Seleccion } from '../seleccion/mascara.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'

const TRAMO = 4

/**
 * Contorno animado de la selección. El borde se calcula solo cuando cambian la
 * máscara o la vista; la animación únicamente desplaza una trama de rayas.
 */
export function Hormigas({ editor }: { editor: Editor }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const lienzo = ref.current!
    const g = contexto(lienzo)
    const bordes = crearLienzo(1, 1)
    const trama = crearLienzo(TRAMO * 2, TRAMO * 2)
    const gt = contexto(trama)
    gt.fillStyle = '#000000'
    gt.fillRect(0, 0, trama.width, trama.height)
    // Rayas blancas y negras: se distinguen sobre cualquier fondo.
    gt.fillStyle = '#ffffff'
    for (let y = 0; y < trama.height; y++) {
      for (let x = 0; x < trama.width; x++) if ((x + y) % (TRAMO * 2) < TRAMO) gt.fillRect(x, y, 1, 1)
    }
    const patron = g.createPattern(trama, 'repeat')!
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)')
    let fase = 0
    let cuadro = 0
    let clave = ''
    let anterior: Seleccion | null = null

    function trazar(s: Seleccion) {
      const dpr = window.devicePixelRatio || 1
      const d = editor.desfaseSeleccion
      const { escala, angulo = 0 } = editor.vista
      // El desfase va en el documento: se gira con la vista.
      const origen = aPantalla(editor.vista, d ?? { x: 0, y: 0 })
      const borde = contornoEnPantalla(s, escala * dpr, origen.x * dpr, origen.y * dpr, bordes.width, bordes.height, angulo)
      const gb = contexto(bordes)
      const imagen = gb.createImageData(bordes.width, bordes.height)
      for (let i = 0; i < borde.length; i++) if (borde[i]) imagen.data[i * 4 + 3] = 255
      gb.putImageData(imagen, 0, 0)
    }

    function pintar() {
      cuadro = 0
      const s = editor.visible.seleccion ?? null
      const dpr = window.devicePixelRatio || 1
      const ancho = Math.max(1, Math.round(editor.tamanoVista.ancho * dpr))
      const alto = Math.max(1, Math.round(editor.tamanoVista.alto * dpr))
      if (lienzo.width !== ancho || lienzo.height !== alto) {
        lienzo.width = bordes.width = ancho
        lienzo.height = bordes.height = alto
        clave = ''
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = 'source-over'
      g.clearRect(0, 0, ancho, alto)
      if (!s) {
        anterior = null
        clave = ''
        return
      }
      const { x, y, escala, angulo } = editor.vista
      const d = editor.desfaseSeleccion
      const nueva = `${x}|${y}|${escala}|${angulo}|${d?.x}|${d?.y}|${dpr}`
      if (s !== anterior || nueva !== clave) {
        anterior = s
        clave = nueva
        trazar(s)
      }
      g.drawImage(bordes, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.translate(fase, 0)
      g.fillStyle = patron
      g.fillRect(-fase, 0, ancho, alto)
    }

    const pedir = () => { cuadro ||= requestAnimationFrame(pintar) }
    const reloj = setInterval(() => {
      if (quieto.matches || !editor.visible.seleccion) return
      fase = (fase + 1) % (TRAMO * 2)
      pedir()
    }, 90)
    const quitar = editor.suscribirPintura(pedir)
    pedir()
    return () => {
      clearInterval(reloj)
      cancelAnimationFrame(cuadro)
      quitar()
    }
  }, [editor])

  return <canvas ref={ref} className="hormigas" aria-hidden="true" />
}

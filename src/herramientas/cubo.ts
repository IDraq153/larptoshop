import { PaintBucket } from 'lucide-react'
import { conDestino } from '../capas/operaciones.ts'
import { aplanar, aplanarCapa, copiaEditable } from '../capas/composicion.ts'
import { alfaAGris, grisDeColor, mascaraEditable } from '../capas/mascara.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { aValoresDeMascara, extender } from '../nucleo/motivos.ts'
import { coberturaSuave, pintarRelleno, premultiplicado, regionSimilar } from '../nucleo/relleno.ts'
import { hexARgb } from '../nucleo/color.ts'
import type { Herramienta } from './tipos.ts'

export const cubo: Herramienta = {
  id: 'cubo',
  nombre: 'Cubo de pintura',
  tecla: 'G',
  icono: PaintBucket,
  cursor: 'crosshair',
  altToma: true,
  ayuda: 'Haz clic para rellenar la zona con el color primario.',
  opciones: [
    { tipo: 'lista', clave: 'relleno', etiqueta: 'Relleno', porDefecto: 'color', valores: [{ valor: 'color', nombre: 'Color frontal' }, { valor: 'motivo', nombre: 'Motivo' }] },
    { tipo: 'motivo', clave: 'motivo', etiqueta: 'Motivo', porDefecto: 'ajedrez', visible: (o) => o.relleno === 'motivo' },
    { tipo: 'numero', clave: 'tolerancia', etiqueta: 'Tolerancia', min: 0, max: 255, porDefecto: 32 },
    { tipo: 'casilla', clave: 'contiguo', etiqueta: 'Solo píxeles contiguos', porDefecto: true },
    { tipo: 'casilla', clave: 'todas', etiqueta: 'Muestrear todas las capas', porDefecto: false },
    { tipo: 'casilla', clave: 'suavizar', etiqueta: 'Suavizar bordes', porDefecto: true },
  ],
  alBajar(editor, e) {
    if (e.boton !== 0 || !editor.puedeEditarActiva()) return
    const doc = editor.documento
    if (e.x < 0 || e.y < 0 || e.x >= doc.ancho || e.y >= doc.alto) return
    const seleccion = doc.seleccion
    // Un clic fuera de la selección no rellena nada.
    if (seleccion && !seleccion.datos[Math.floor(e.y) * doc.ancho + Math.floor(e.x)]) return
    const capa = editor.capaActiva
    const mascara = editor.mascaraObjetivo
    const destino = mascara ? mascaraEditable(mascara, doc) : copiaEditable(capa, doc)
    if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo. Acércala con la herramienta Mover.')

    // En la máscara se muestrea y se rellena su versión en gris; «todas las capas» no aplica.
    const todas = !mascara && editor.opcion<boolean>('todas')
    const gd = contexto(destino.lienzo, true)
    const pixeles = gd.getImageData(-destino.x, -destino.y, doc.ancho, doc.alto)
    if (mascara) alfaAGris(pixeles.data)
    const imagen = mascara
      ? new ImageData(new Uint8ClampedArray(pixeles.data), doc.ancho, doc.alto)
      : contexto(todas ? aplanar(doc) : aplanarCapa(doc, capa), true).getImageData(0, 0, doc.ancho, doc.alto)
    const region = regionSimilar(imagen, e.x, e.y, editor.opcion<number>('tolerancia'), editor.opcion<boolean>('contiguo'))
    const cobertura = editor.opcion<boolean>('suavizar')
      ? coberturaSuave(imagen, region, e.x, e.y)
      : region.map((v) => v * 255)

    if (editor.opcion<string>('relleno') === 'motivo') {
      // El motivo se recorta por la cobertura (y la selección) y se pinta encima.
      const pieza = crearLienzo(doc.ancho, doc.alto)
      const forma = new ImageData(doc.ancho, doc.alto)
      for (let i = 0; i < cobertura.length; i++) {
        forma.data[i * 4 + 3] = seleccion ? (cobertura[i] * seleccion.datos[i]) / 255 : cobertura[i]
      }
      const p = contexto(pieza)
      p.putImageData(forma, 0, 0)
      p.globalCompositeOperation = 'source-in'
      let dibujo = extender(editor.motivo(editor.opcion<string>('motivo')).lienzo, doc.ancho, doc.alto)
      if (mascara) dibujo = aValoresDeMascara(dibujo)
      p.drawImage(dibujo, 0, 0)
      if (mascara) {
        gd.globalCompositeOperation = 'destination-out'
        const hueco = crearLienzo(doc.ancho, doc.alto)
        contexto(hueco).putImageData(forma, 0, 0)
        gd.drawImage(hueco, -destino.x, -destino.y)
        gd.globalCompositeOperation = 'lighter'
      }
      gd.drawImage(pieza, -destino.x, -destino.y)
      gd.globalCompositeOperation = 'source-over'
      editor.confirmar('Rellenar', conDestino(doc, capa, destino, !!mascara))
      if (capa.texto && !mascara) editor.avisar(avisoTextoPixeles())
      return
    }

    const semilla = todas ? null : premultiplicado(imagen.data, (Math.floor(e.y) * doc.ancho + Math.floor(e.x)) * 4)
    const gris = grisDeColor(editor.primario)
    pintarRelleno(pixeles.data, cobertura, mascara ? [gris, gris, gris] : hexARgb(editor.primario), semilla, seleccion?.datos)
    if (mascara) {
      const d = pixeles.data
      for (let p = 0; p < d.length; p += 4) {
        d[p + 3] = d[p]
        d[p] = d[p + 1] = d[p + 2] = 255
      }
    }
    gd.putImageData(pixeles, -destino.x, -destino.y)
    editor.confirmar('Rellenar', conDestino(doc, capa, destino, !!mascara))
    if (capa.texto && !mascara) editor.avisar(avisoTextoPixeles())
  },
  alMover() {},
  alSubir() {},
  alCancelar() {},
}

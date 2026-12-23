// Pincel de historia: recupera los píxeles del paso fijado en el panel Historial.
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { dureza, flujo, opacidad, opcionModoPincel, opcionesPresion, opcionesPunta, suavizado, tamano } from '../pincel/opciones.ts'
import { IconoHistoria } from './iconos.ts'
import { crearSustitucion, herramientaDePincel, pintarFuente } from './trazo.ts'

export const pincelHistoria = herramientaDePincel(
  { id: 'pincel-historia', nombre: 'Pincel de historia', tecla: 'Y', icono: IconoHistoria, ayuda: 'Pinta para recuperar el estado del paso fijado como origen en el Historial.' },
  {
    opciones: [tamano(), dureza(), ...opcionesPunta, opcionModoPincel(), opacidad, flujo, suavizado, ...opcionesPresion],
    preparar(editor, t) {
      const { doc: origen, etiqueta } = editor.fuenteHistoria
      if (origen.ancho !== t.doc.ancho || origen.alto !== t.doc.alto) {
        editor.avisar(`El origen («${etiqueta}») tiene otras medidas (${origen.ancho} × ${origen.alto}). Fija otro paso como origen.`)
        return null
      }
      const capa = origen.capas.find((c) => c.id === t.capa.id)
      const mascara = capa?.mascara
      if (!capa || capa.tipo === 'grupo' || (t.enMascara ? !mascara : capa.tipo)) {
        editor.avisar(`En «${etiqueta}» no existía ${t.enMascara ? 'esta máscara' : 'esta capa'}. Fija otro paso como origen.`)
        return null
      }
      const fuente = crearLienzo(t.original.width, t.original.height)
      const g = contexto(fuente)
      if (t.enMascara) {
        const m = mascara!
        if (m.fondo) {
          g.fillStyle = '#ffffff'
          g.fillRect(0, 0, fuente.width, fuente.height)
          g.clearRect(m.x - t.destino.x, m.y - t.destino.y, m.lienzo.width, m.lienzo.height)
        }
        g.drawImage(m.lienzo, m.x - t.destino.x, m.y - t.destino.y)
      } else g.drawImage(capa.lienzo, capa.x - t.destino.x, capa.y - t.destino.y)
      const modo = editor.opcion<string>('modo', 'pincel-historia') as GlobalCompositeOperation
      return { mezclar: modo === 'source-over' || t.enMascara ? crearSustitucion(t, fuente) : pintarFuente(t, fuente, modo) }
    },
  },
)

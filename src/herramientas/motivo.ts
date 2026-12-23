import { dureza, flujo, opacidad, opcionModoPincel, opcionesPresion, opcionesPunta, suavizado, tamano, casilla } from '../pincel/opciones.ts'
import { aValoresDeMascara, extender } from '../nucleo/motivos.ts'
import { IconoTamponMotivo } from './iconos.ts'
import { crearSustitucion, herramientaDePincel, pintarFuente } from './trazo.ts'

export const tamponMotivo = herramientaDePincel(
  { id: 'tampon-motivo', nombre: 'Tampón de motivo', tecla: 'S', icono: IconoTamponMotivo, ayuda: 'Arrastra para pintar con el motivo elegido.' },
  {
    opciones: [
      tamano(60), dureza(), ...opcionesPunta, { tipo: 'motivo', clave: 'motivo', etiqueta: 'Motivo', porDefecto: 'ajedrez' },
      casilla('alineado', 'Alineado', true), opcionModoPincel(), opacidad, flujo, suavizado, ...opcionesPresion,
    ],
    preparar(editor, t, e) {
      const motivo = editor.motivo(editor.opcion<string>('motivo', 'tampon-motivo'))
      // Alineado: el dibujo sigue la rejilla del documento; si no, empieza en cada trazo.
      const alineado = editor.opcion<boolean>('alineado', 'tampon-motivo')
      const ox = (alineado ? 0 : Math.round(e.x)) - t.destino.x, oy = (alineado ? 0 : Math.round(e.y)) - t.destino.y
      const fuente = extender(motivo.lienzo, t.original.width, t.original.height, ox, oy)
      if (t.enMascara) return { mezclar: crearSustitucion(t, aValoresDeMascara(fuente)) }
      return { mezclar: pintarFuente(t, fuente, editor.opcion<string>('modo', 'tampon-motivo') as GlobalCompositeOperation) }
    },
  },
)

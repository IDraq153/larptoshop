// Registro de herramientas: el orden es el de la barra lateral.
import { mover } from './mover.ts'
import { lapiz, mezclador, pincel, sustitucionColor } from './pincel.ts'
import { borrador, borradorFondos, borradorMagico } from './borrador.ts'
import { cubo } from './cubo.ts'
import { degradado } from './degradado.ts'
import { cuentagotas, muestraColor, reglaMedir } from './cuentagotas.ts'
import { mascaraTexto, mascaraTextoVertical, texto, textoVertical } from './texto.ts'
import { elipse, formaPersonalizada, linea, poligono, rectangulo, triangulo } from './vector/formas.ts'
import { anadirAncla, convertirAncla, eliminarAncla, pluma, plumaCurvatura, plumaLibre } from './vector/pluma.ts'
import { seleccionDirecta, seleccionTrazado } from './vector/seleccionTrazado.ts'
import { mano } from './mano.ts'
import { seleccionColumna, seleccionEliptica, seleccionFila, seleccionRectangular } from './seleccion.ts'
import { lazo, lazoMagnetico, lazoPoligonal } from './lazo.ts'
import { rapida } from './rapida.ts'
import { varita } from './varita.ts'
import { recortar } from './recortar.ts'
import { recortePerspectiva } from './recortePerspectiva.ts'
import { pincelHistoria } from './historia.ts'
import { tamponMotivo } from './motivo.ts'
import { corrector, tampon } from './clonar.ts'
import { correctorPuntual, ojosRojos, parche } from './correctores.ts'
import { dedo } from './dedo.ts'
import { desenfocar, enfocar, esponja, sobreexponer, subexponer } from './retoque.ts'
import { rotarVista, zoom } from './vistas.ts'
import type { Herramienta } from './tipos.ts'

export const herramientas: Herramienta[] = [
  mover, seleccionRectangular, seleccionEliptica, seleccionFila, seleccionColumna, lazo, lazoPoligonal, lazoMagnetico,
  rapida, varita, recortar, recortePerspectiva, cuentagotas, muestraColor, reglaMedir,
  correctorPuntual, corrector, parche, ojosRojos, pincel, lapiz, sustitucionColor, mezclador, tampon, tamponMotivo, pincelHistoria, borrador, borradorFondos, borradorMagico, degradado, cubo, desenfocar, enfocar, dedo, sobreexponer, subexponer, esponja,
  texto, textoVertical, mascaraTexto, mascaraTextoVertical,
  pluma, plumaLibre, plumaCurvatura, anadirAncla, eliminarAncla, convertirAncla, seleccionTrazado, seleccionDirecta,
  rectangulo, elipse, triangulo, poligono, linea, formaPersonalizada, mano, rotarVista, zoom,
]

export function buscarHerramienta(id: string): Herramienta {
  return herramientas.find((h) => h.id === id) ?? pincel
}

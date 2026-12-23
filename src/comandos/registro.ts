// Registro único de comandos: alimenta los menús y los atajos de teclado.
import { herramientas } from '../herramientas/indice.ts'
import { GRUPOS, grupoDe } from '../herramientas/grupos.ts'
import { moverContenido, subirBajarCapa } from '../capas/operaciones.ts'
import { AJUSTES, nombreDeAjuste } from '../capas/ajustes.ts'
import { guardarProyecto, pegarDelPortapapeles } from '../archivo/abrir.ts'
import { registrarDefiniciones, teclasDe } from './configuracion.ts'
import { filtros } from '../filtros/indice.ts'
import { rotarDocumento, transformarCapaActiva, transformarDocumento } from '../imagen/operaciones.ts'
import type { OpExacta } from '../imagen/geometria.ts'
import * as vectores from '../trazado/acciones.ts'
import type { Editor, Modificacion } from '../nucleo/editor.ts'

export type Menu = 'Archivo' | 'Edición' | 'Selección' | 'Imagen' | 'Capa' | 'Ajustes' | 'Filtros' | 'Ver'
export const MENUS: Menu[] = ['Archivo', 'Edición', 'Selección', 'Imagen', 'Capa', 'Ajustes', 'Filtros', 'Ver']

export interface Comando {
  id: string
  nombre: string
  menu?: Menu
  /** Los comandos con el mismo submenú se agrupan en el menú. */
  submenu?: string
  teclas?: string[]
  /** El atajo lo gestiona el navegador (p. ej. pegar). */
  nativo?: boolean
  habilitado?: (editor: Editor) => boolean
  marcado?: (editor: Editor) => boolean
  ejecutar: (editor: Editor) => void
}

const puedeSubirBajar = (e: Editor, delta: 1 | -1) =>
  subirBajarCapa(e.documento, e.documento.activaId, delta, e.plegadas) !== e.documento

function dureza(e: Editor, delta: number) {
  if (!e.herramienta.pincel || e.transformacion || !e.herramienta.opciones.some((o) => o.clave === 'dureza')) return
  e.fijarOpcion('dureza', Math.min(100, Math.max(0, e.opcion<number>('dureza') + delta)))
}

/** La siguiente variante del grupo, a partir de la última usada. */
function recorrer(e: Editor, ids: readonly string[], grupo: string) {
  const actual = e.ultimaVariante[grupo] ?? ids[0]
  e.elegirHerramienta(ids[(ids.indexOf(actual) + 1) % ids.length])
}

const modificar = (como: Modificacion, nombre: string, teclas?: string[]): Comando => ({
  id: `seleccion.${como}`, nombre: `${nombre}…`, menu: 'Selección', submenu: 'Modificar', teclas,
  habilitado: (e) => !!e.documento.seleccion,
  ejecutar: (e) => e.abrirDialogo({ tipo: 'modificar', como }),
})

const transformacion = (modo: 'escalar' | 'rotar' | 'sesgar' | 'distorsionar' | 'perspectiva', nombre: string): Comando => ({
  id: `transformar.${modo}`, nombre, menu: 'Edición', submenu: 'Transformar', ejecutar: (e) => e.iniciarTransformacion(modo),
})

const exacta = (op: 'derecha' | 'izquierda' | 'media' | 'horizontal' | 'vertical', nombre: string): Comando => ({
  id: `transformar.${op}`, nombre, menu: 'Edición', submenu: 'Transformar', ejecutar: (e) => e.transformarExacto(op),
})

function pantallaCompleta() {
  if (document.fullscreenElement) void document.exitFullscreen()
  // El navegador puede negarla (p. ej. dentro de un marco): no es un error.
  else void document.documentElement.requestFullscreen?.().catch(() => {})
}

function tamanoTrazo(e: Editor, factor: number) {
  if (!e.herramienta.pincel || e.transformacion) return
  const t = e.opcion<number>('tamano')
  const nuevo = factor > 1 ? Math.max(t + 1, Math.round(t * factor)) : Math.min(t - 1, Math.round(t * factor))
  e.fijarOpcion('tamano', Math.min(500, Math.max(1, nuevo)))
}

const haySeleccion = (e: Editor) => !!e.documento.seleccion
const conMascara = (e: Editor) => !!e.capaActiva.mascara
const conEstilos = (e: Editor) => !!e.capaActiva.estilos
const sinPixeles = (e: Editor) => !!e.capaActiva.tipo
const sinMascara = (e: Editor) => !e.capaActiva.mascara

const deImagen = (id: string, nombre: string, op: OpExacta): Comando => ({
  id: `imagen.${id}`, nombre, menu: 'Imagen',
  ejecutar: (e) => e.operarImagen(nombre, (d) => (op === 'derecha' ? rotarDocumento(d, 90) : transformarDocumento(d, op))),
})

const deCapa = (id: string, nombre: string, op: OpExacta): Comando => ({
  id: `capa.${id}`, nombre, menu: 'Capa', submenu: 'Girar y voltear',
  ejecutar: (e) => {
    if (!e.puedeCambiarActiva()) return
    if (e.capaActiva.tipo === 'ajuste' && !e.capaActiva.mascara) return e.avisar('La capa de ajuste no tiene nada que girar.')
    const bloqueo = e.motivoBloqueo([e.capaActiva.id])
    if (bloqueo) return e.avisar(bloqueo)
    const texto = e.capaActiva.texto
    if (e.operarImagen(nombre, (d) => transformarCapaActiva(d, op)) && texto) {
      e.avisar('La capa de texto se convirtió en píxeles. Puedes deshacerlo con Ctrl+Z.')
    }
  },
})

export const comandos: Comando[] = [
  { id: 'archivo.nuevo', nombre: 'Nuevo lienzo…', menu: 'Archivo', teclas: ['Ctrl+Alt+N'], ejecutar: (e) => e.abrirDialogo({ tipo: 'nuevo' }) },
  { id: 'archivo.abrir', nombre: 'Abrir imagen o proyecto…', menu: 'Archivo', teclas: ['Ctrl+O'], ejecutar: (e) => e.pedirArchivo() },
  { id: 'archivo.guardar', nombre: 'Guardar proyecto', menu: 'Archivo', teclas: ['Ctrl+S'], ejecutar: (e) => void guardarProyecto(e) },
  { id: 'archivo.exportar', nombre: 'Exportar…', menu: 'Archivo', teclas: ['Ctrl+Shift+E'], ejecutar: (e) => e.abrirDialogo({ tipo: 'exportar' }) },

  { id: 'edicion.deshacer', nombre: 'Deshacer', menu: 'Edición', teclas: ['Ctrl+Z'], habilitado: (e) => e.historial.puedeDeshacer || e.edicionTexto !== null || e.transformacion !== null, ejecutar: (e) => e.deshacer() },
  { id: 'edicion.rehacer', nombre: 'Rehacer', menu: 'Edición', teclas: ['Ctrl+Y', 'Ctrl+Shift+Z'], habilitado: (e) => e.historial.puedeRehacer, ejecutar: (e) => e.rehacer() },
  { id: 'edicion.pegar', nombre: 'Pegar como capa', menu: 'Edición', teclas: ['Ctrl+V'], nativo: true, ejecutar: (e) => void pegarDelPortapapeles(e) },
  // El navegador se reserva Ctrl+T y la página no lo recibe: de ahí estos atajos.
  { id: 'edicion.transformar', nombre: 'Transformación libre', menu: 'Edición', teclas: ['Ctrl+Alt+T'], ejecutar: (e) => e.iniciarTransformacion() },
  transformacion('escalar', 'Escalar'),
  transformacion('rotar', 'Rotar'),
  transformacion('sesgar', 'Sesgar'),
  transformacion('distorsionar', 'Distorsionar'),
  transformacion('perspectiva', 'Perspectiva'),
  exacta('media', 'Rotar 180°'),
  exacta('derecha', 'Rotar 90° a la derecha'),
  exacta('izquierda', 'Rotar 90° a la izquierda'),
  exacta('horizontal', 'Voltear en horizontal'),
  exacta('vertical', 'Voltear en vertical'),
  { id: 'transformar.repetir', nombre: 'Repetir transformación', menu: 'Edición', submenu: 'Transformar', teclas: ['Ctrl+Alt+Shift+T'], habilitado: (e) => !!e.ultimaTransformacion, ejecutar: (e) => e.repetirTransformacion() },
  { id: 'edicion.rellenar', nombre: 'Rellenar…', menu: 'Edición', teclas: ['Shift+F5'], ejecutar: (e) => e.abrirDialogo({ tipo: 'rellenar' }) },
  { id: 'edicion.rellenarContenido', nombre: 'Rellenar según el contenido', menu: 'Edición', habilitado: haySeleccion, ejecutar: (e) => e.abrirDialogo({ tipo: 'rellenarContenido' }) },
  { id: 'edicion.origenHistoria', nombre: 'Fijar origen del pincel de historia', menu: 'Edición', ejecutar: (e) => e.fijarOrigenHistoria() },
  { id: 'edicion.definirMotivo', nombre: 'Definir motivo', menu: 'Edición', habilitado: haySeleccion, ejecutar: (e) => e.definirMotivo() },
  { id: 'edicion.rellenarPrimario', nombre: 'Rellenar con el color primario', menu: 'Edición', teclas: ['Alt+Delete', 'Alt+Backspace'], ejecutar: (e) => e.rellenar(e.primario) },
  { id: 'edicion.rellenarSecundario', nombre: 'Rellenar con el color secundario', menu: 'Edición', teclas: ['Ctrl+Delete', 'Ctrl+Backspace'], ejecutar: (e) => e.rellenar(e.secundario) },
  { id: 'edicion.coloresDefecto', nombre: 'Colores por defecto', menu: 'Edición', teclas: ['D'], ejecutar: (e) => { e.fijarColor('primario', '#000000'); e.fijarColor('secundario', '#ffffff') } },
  { id: 'edicion.colores', nombre: 'Intercambiar colores', menu: 'Edición', teclas: ['X'], ejecutar: (e) => e.intercambiarColores() },

  { id: 'seleccion.todo', nombre: 'Seleccionar todo', menu: 'Selección', teclas: ['Ctrl+A'], ejecutar: (e) => e.seleccionarTodo() },
  { id: 'seleccion.quitar', nombre: 'Deseleccionar', menu: 'Selección', teclas: ['Ctrl+D'], habilitado: haySeleccion, ejecutar: (e) => e.deseleccionar() },
  { id: 'seleccion.reseleccionar', nombre: 'Volver a seleccionar', menu: 'Selección', teclas: ['Ctrl+Shift+D'], habilitado: (e) => !!e.seleccionAnterior, ejecutar: (e) => e.volverASeleccionar() },
  { id: 'seleccion.invertir', nombre: 'Invertir selección', menu: 'Selección', teclas: ['Ctrl+Shift+I'], habilitado: haySeleccion, ejecutar: (e) => e.invertirSeleccion() },
  { id: 'seleccion.gama', nombre: 'Gama de colores…', menu: 'Selección', ejecutar: (e) => e.abrirDialogo({ tipo: 'gama' }) },
  modificar('borde', 'Borde'),
  modificar('suavizar', 'Suavizar'),
  modificar('expandir', 'Expandir'),
  modificar('contraer', 'Contraer'),
  modificar('calar', 'Calar', ['Shift+F6']),
  { id: 'seleccion.extender', nombre: 'Extender', menu: 'Selección', habilitado: haySeleccion, ejecutar: (e) => e.ampliarPorColor(true) },
  { id: 'seleccion.similar', nombre: 'Similar', menu: 'Selección', habilitado: haySeleccion, ejecutar: (e) => e.ampliarPorColor(false) },
  { id: 'seleccion.transformar', nombre: 'Transformar selección', menu: 'Selección', habilitado: haySeleccion, ejecutar: (e) => e.transformarSeleccion() },
  { id: 'trazado.seleccionar', nombre: 'Cargar trazado como selección', menu: 'Selección', teclas: ['Ctrl+Enter'], ejecutar: (e) => vectores.trazadoASeleccion(e) },
  { id: 'trazado.desdeSeleccion', nombre: 'Crear trazado desde la selección…', menu: 'Selección', habilitado: haySeleccion, ejecutar: (e) => e.abrirDialogo({ tipo: 'trazadoDeSeleccion' }) },
  { id: 'seleccion.rapida', nombre: 'Máscara rápida', menu: 'Selección', teclas: ['Q'], marcado: (e) => !!e.documento.mascaraRapida, ejecutar: (e) => e.alternarMascaraRapida() },
  { id: 'seleccion.guardar', nombre: 'Guardar selección…', menu: 'Selección', habilitado: haySeleccion, ejecutar: (e) => e.abrirDialogo({ tipo: 'guardarSeleccion' }) },
  { id: 'seleccion.cargar', nombre: 'Cargar selección…', menu: 'Selección', habilitado: (e) => !!e.documento.selecciones?.length, ejecutar: (e) => e.abrirDialogo({ tipo: 'cargarSeleccion' }) },
  // Va antes que «Borrar capa»: con selección, Supr borra su contenido.
  { id: 'seleccion.borrar', nombre: 'Borrar contenido', menu: 'Selección', teclas: ['Delete', 'Backspace'], habilitado: haySeleccion, ejecutar: (e) => e.borrarContenido() },

  { id: 'imagen.recortar', nombre: 'Recortar', menu: 'Imagen', ejecutar: (e) => e.elegirHerramienta('recortar') },
  { id: 'imagen.recortarSeleccion', nombre: 'Recortar a la selección', menu: 'Imagen', habilitado: haySeleccion, ejecutar: (e) => e.recortarASeleccion() },
  { id: 'imagen.redimensionar', nombre: 'Redimensionar imagen…', menu: 'Imagen', teclas: ['Ctrl+Alt+I'], ejecutar: (e) => e.abrirDialogo({ tipo: 'redimensionar' }) },
  deImagen('rotarDerecha', 'Rotar 90° a la derecha', 'derecha'),
  deImagen('rotarIzquierda', 'Rotar 90° a la izquierda', 'izquierda'),
  deImagen('rotarMedia', 'Rotar 180°', 'media'),
  { id: 'imagen.rotar', nombre: 'Rotar en ángulo libre…', menu: 'Imagen', ejecutar: (e) => e.abrirDialogo({ tipo: 'rotar' }) },
  deImagen('voltearH', 'Voltear imagen en horizontal', 'horizontal'),
  deImagen('voltearV', 'Voltear imagen en vertical', 'vertical'),

  { id: 'capa.nueva', nombre: 'Nueva capa', menu: 'Capa', teclas: ['Shift+N', 'Ctrl+Shift+N'], ejecutar: (e) => e.nuevaCapa() },
  { id: 'capa.duplicar', nombre: 'Duplicar capa', menu: 'Capa', teclas: ['Ctrl+J'], ejecutar: (e) => e.duplicarCapa() },
  { id: 'capa.borrar', nombre: 'Borrar capa', menu: 'Capa', teclas: ['Delete'], habilitado: (e) => e.documento.capas.length > 1, ejecutar: (e) => e.borrarCapa() },
  { id: 'capa.subir', nombre: 'Subir capa', menu: 'Capa', teclas: ['Ctrl+ArrowUp'], habilitado: (e) => puedeSubirBajar(e, 1), ejecutar: (e) => e.subirBajar(1) },
  { id: 'capa.bajar', nombre: 'Bajar capa', menu: 'Capa', teclas: ['Ctrl+ArrowDown'], habilitado: (e) => puedeSubirBajar(e, -1), ejecutar: (e) => e.subirBajar(-1) },
  { id: 'capa.visible', nombre: 'Ocultar o mostrar capa', menu: 'Capa', ejecutar: (e) => e.cambiarCapa(e.capaActiva.id, { visible: !e.capaActiva.visible }, e.capaActiva.visible ? 'Ocultar capa' : 'Mostrar capa') },
  { id: 'capa.bloqueo', nombre: 'Bloquear o desbloquear capa', menu: 'Capa', ejecutar: (e) => e.cambiarCapa(e.capaActiva.id, { bloqueada: !e.capaActiva.bloqueada }, e.capaActiva.bloqueada ? 'Desbloquear capa' : 'Bloquear capa') },

  { id: 'grupo.nuevo', nombre: 'Nuevo grupo', menu: 'Capa', ejecutar: (e) => e.nuevoGrupo() },
  { id: 'grupo.agrupar', nombre: 'Agrupar capas', menu: 'Capa', teclas: ['Ctrl+G'], ejecutar: (e) => e.agrupar() },
  { id: 'grupo.desagrupar', nombre: 'Desagrupar', menu: 'Capa', teclas: ['Ctrl+Shift+G'], habilitado: (e) => e.capaActiva.tipo === 'grupo', ejecutar: (e) => e.desagrupar() },

  ...AJUSTES.map((id): Comando => ({
    id: `ajuste.${id}`, nombre: `${nombreDeAjuste(id)}…`, menu: 'Capa', submenu: 'Nueva capa de ajuste', ejecutar: (e) => e.nuevoAjuste(id),
  })),
  { id: 'capa.editarAjuste', nombre: 'Editar ajuste…', menu: 'Capa', habilitado: (e) => !!e.capaActiva.ajuste, ejecutar: (e) => e.editarAjuste(e.capaActiva.id) },

  { id: 'estilos.editar', nombre: 'Editar estilos…', menu: 'Capa', submenu: 'Estilos de capa', habilitado: (e) => !sinPixeles(e), ejecutar: (e) => e.abrirEstilos() },
  { id: 'estilos.copiar', nombre: 'Copiar estilos', menu: 'Capa', submenu: 'Estilos de capa', habilitado: conEstilos, ejecutar: (e) => e.copiarEstilos() },
  { id: 'estilos.pegar', nombre: 'Pegar estilos', menu: 'Capa', submenu: 'Estilos de capa', habilitado: (e) => !sinPixeles(e) && !!e.estilosCopiados, ejecutar: (e) => e.pegarEstilos() },
  { id: 'estilos.borrar', nombre: 'Borrar estilos', menu: 'Capa', submenu: 'Estilos de capa', habilitado: conEstilos, ejecutar: (e) => e.borrarEstilos() },

  { id: 'combinar.abajo', nombre: 'Combinar hacia abajo o grupo', menu: 'Capa', teclas: ['Ctrl+E'], ejecutar: (e) => e.combinarAbajo() },
  { id: 'combinar.visibles', nombre: 'Combinar visibles', menu: 'Capa', ejecutar: (e) => e.combinarVisibles() },
  { id: 'combinar.acoplar', nombre: 'Acoplar imagen', menu: 'Capa', ejecutar: (e) => e.acoplar() },
  { id: 'combinar.rasterizar', nombre: 'Rasterizar capa', menu: 'Capa', habilitado: (e) => !!e.capaActiva.texto || !!e.capaActiva.forma || conEstilos(e), ejecutar: (e) => e.rasterizar() },
  { id: 'capa.recorte', nombre: 'Crear o soltar máscara de recorte', menu: 'Capa', teclas: ['Ctrl+Alt+G'], marcado: (e) => !!e.capaActiva.recorte, ejecutar: (e) => vectores.alternarRecorte(e) },

  { id: 'trazado.nuevo', nombre: 'Nuevo trazado', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.nuevoTrazado(e) },
  { id: 'trazado.guardar', nombre: 'Guardar trazado en uso', menu: 'Capa', submenu: 'Trazados', habilitado: (e) => !!e.documento.trazados?.some((t) => t.enUso), ejecutar: (e) => vectores.guardarTrazadoEnUso(e) },
  { id: 'trazado.duplicar', nombre: 'Duplicar trazado', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.duplicarTrazado(e) },
  { id: 'trazado.eliminar', nombre: 'Eliminar trazado', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.eliminarTrazado(e) },
  { id: 'trazado.rellenar', nombre: 'Rellenar trazado', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.rellenarTrazado(e) },
  { id: 'trazado.pincel', nombre: 'Contornear trazado con el pincel', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.contornearTrazado(e, 'pincel') },
  { id: 'trazado.lapiz', nombre: 'Contornear trazado con el lápiz', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.contornearTrazado(e, 'lapiz') },
  { id: 'trazado.borrador', nombre: 'Contornear trazado con el borrador', menu: 'Capa', submenu: 'Trazados', ejecutar: (e) => vectores.contornearTrazado(e, 'borrador') },

  { id: 'vectorial.trazado', nombre: 'Desde el trazado elegido', menu: 'Capa', submenu: 'Máscara vectorial', habilitado: (e) => !e.capaActiva.mascaraVectorial && !e.capaActiva.tipo, ejecutar: (e) => vectores.anadirMascaraVectorial(e) },
  { id: 'vectorial.alternar', nombre: 'Activar o desactivar', menu: 'Capa', submenu: 'Máscara vectorial', habilitado: (e) => !!e.capaActiva.mascaraVectorial, ejecutar: (e) => vectores.alternarMascaraVectorial(e) },
  { id: 'vectorial.borrar', nombre: 'Borrar máscara vectorial', menu: 'Capa', submenu: 'Máscara vectorial', habilitado: (e) => !!e.capaActiva.mascaraVectorial, ejecutar: (e) => vectores.borrarMascaraVectorial(e) },

  { id: 'mascara.todo', nombre: 'Añadir máscara: mostrar todo', menu: 'Capa', submenu: 'Máscara de capa', habilitado: sinMascara, ejecutar: (e) => e.anadirMascara('todo') },
  { id: 'mascara.nada', nombre: 'Añadir máscara: ocultar todo', menu: 'Capa', submenu: 'Máscara de capa', habilitado: sinMascara, ejecutar: (e) => e.anadirMascara('nada') },
  { id: 'mascara.seleccion', nombre: 'Añadir máscara desde la selección', menu: 'Capa', submenu: 'Máscara de capa', habilitado: (e) => sinMascara(e) && haySeleccion(e), ejecutar: (e) => e.anadirMascara('seleccion') },
  { id: 'mascara.alternar', nombre: 'Activar o desactivar máscara', menu: 'Capa', submenu: 'Máscara de capa', habilitado: conMascara, ejecutar: (e) => e.alternarMascara() },
  { id: 'mascara.invertir', nombre: 'Invertir máscara', menu: 'Capa', submenu: 'Máscara de capa', habilitado: conMascara, ejecutar: (e) => e.invertirMascara() },
  { id: 'mascara.aplicar', nombre: 'Aplicar máscara', menu: 'Capa', submenu: 'Máscara de capa', habilitado: conMascara, ejecutar: (e) => e.aplicarMascara() },
  { id: 'mascara.borrar', nombre: 'Borrar máscara', menu: 'Capa', submenu: 'Máscara de capa', habilitado: conMascara, ejecutar: (e) => e.borrarMascara() },

  deCapa('rotarDerecha', 'Rotar capa 90° a la derecha', 'derecha'),
  deCapa('rotarIzquierda', 'Rotar capa 90° a la izquierda', 'izquierda'),
  deCapa('rotarMedia', 'Rotar capa 180°', 'media'),
  deCapa('voltearH', 'Voltear capa en horizontal', 'horizontal'),
  deCapa('voltearV', 'Voltear capa en vertical', 'vertical'),

  ...filtros.map((f): Comando => ({
    id: `filtro.${f.id}`,
    nombre: `${f.nombre}…`,
    menu: f.menu,
    ejecutar: (e) => {
      if (e.puedeEditarActiva()) e.abrirDialogo({ tipo: 'filtro', id: f.id })
    },
  })),

  { id: 'ver.acercar', nombre: 'Acercar', menu: 'Ver', teclas: ['Ctrl++'], ejecutar: (e) => e.zoom(e.vista.escala * 1.25) },
  { id: 'ver.alejar', nombre: 'Alejar', menu: 'Ver', teclas: ['Ctrl+-'], ejecutar: (e) => e.zoom(e.vista.escala / 1.25) },
  { id: 'ver.ajustar', nombre: 'Ajustar a la ventana', menu: 'Ver', teclas: ['Ctrl+0'], ejecutar: (e) => e.ajustarAVentana() },
  { id: 'ver.real', nombre: 'Tamaño real (100 %)', menu: 'Ver', teclas: ['Ctrl+1'], ejecutar: (e) => e.zoom(1) },
  { id: 'ver.cuadricula', nombre: 'Cuadrícula', menu: 'Ver', teclas: ["Ctrl+'"], marcado: (e) => e.cuadricula, ejecutar: (e) => e.alternarCuadricula() },
  { id: 'ver.reglas', nombre: 'Reglas y guías', menu: 'Ver', teclas: ['Ctrl+R'], marcado: (e) => e.reglas, ejecutar: (e) => e.alternarReglas() },
  { id: 'ver.imanes', nombre: 'Ajustar a guías, capas y lienzo', menu: 'Ver', teclas: ['Ctrl+Shift+;'], marcado: (e) => e.ajusteMagnetico, ejecutar: (e) => e.alternarAjuste() },
  { id: 'ver.borrarGuias', nombre: 'Borrar guías', menu: 'Ver', habilitado: (e) => !!e.documento.guias?.length, ejecutar: (e) => e.confirmar('Borrar guías', { ...e.documento, guias: [] }) },
  { id: 'ver.enderezar', nombre: 'Restablecer rotación de la vista', menu: 'Ver', habilitado: (e) => !!e.vista.angulo, ejecutar: (e) => e.enderezarVista() },
  { id: 'ver.pantalla', nombre: 'Pantalla completa', menu: 'Ver', teclas: ['F'], ejecutar: pantallaCompleta },
  { id: 'ver.paneles', nombre: 'Ocultar o mostrar paneles (Tab)', menu: 'Ver', marcado: (e) => e.panelesOcultos, ejecutar: (e) => e.alternarPaneles() },
  { id: 'ver.atajos', nombre: 'Atajos de teclado…', menu: 'Ver', ejecutar: (e) => e.abrirDialogo({ tipo: 'atajos' }) },

  { id: 'trazo.menor', nombre: 'Reducir pincel', teclas: ['['], ejecutar: (e) => tamanoTrazo(e, 0.8) },
  { id: 'trazo.mayor', nombre: 'Agrandar pincel', teclas: [']'], ejecutar: (e) => tamanoTrazo(e, 1.25) },
  { id: 'trazo.blando', nombre: 'Reducir dureza del pincel', teclas: ['Shift+['], ejecutar: (e) => dureza(e, -25) },
  { id: 'trazo.duro', nombre: 'Aumentar dureza del pincel', teclas: ['Shift+]'], ejecutar: (e) => dureza(e, 25) },

  ...herramientas.map((h): Comando => ({
    id: `herramienta.${h.id}`,
    nombre: h.nombre,
    teclas: h.tecla ? [h.tecla] : [],
    ejecutar: (e) => e.elegirHerramienta(h.id),
  })),

  ...GRUPOS.filter((g) => g.letra).map((g): Comando => ({
    id: `variantes.${g.id}`,
    nombre: `Cambiar variante: ${g.nombre.toLowerCase()}`,
    teclas: [`Shift+${g.letra}`],
    ejecutar: (e) => recorrer(e, g.herramientas, g.id),
  })),
]

registrarDefiniciones(comandos)

export function buscarComando(id: string): Comando {
  const comando = comandos.find((c) => c.id === id)
  if (!comando) throw new Error(`Comando desconocido: ${id}`)
  return comando
}

/** Si varios comandos comparten atajo, gana el primero que esté habilitado. */
export function comandoDeAtajo(atajo: string, editor?: Editor): Comando | undefined {
  const candidatos = comandos.filter((c) => !c.nativo && teclasDe(c.id).includes(atajo))
  const elegido = candidatos.find((c) => !editor || !c.habilitado || c.habilitado(editor)) ?? candidatos[0]
  // Con la letra compartida por un grupo, vale la última variante usada.
  const grupo = elegido?.id.startsWith('herramienta.') ? grupoDe(elegido.id.slice('herramienta.'.length)) : undefined
  if (editor && grupo) {
    const ultima = `herramienta.${editor.ultimaVariante[grupo.id]}`
    return candidatos.find((c) => c.id === ultima) ?? elegido
  }
  return elegido
}

const SELECCION = new Set(['sel-rect', 'sel-elipse', 'sel-fila', 'sel-columna', 'lazo', 'lazo-poligonal', 'lazo-magnetico', 'rapida', 'varita'])

const FLECHAS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

/** Mueve la capa activa con las flechas; se confirma al soltar la tecla. */
export function moverConFlecha(editor: Editor, tecla: string, mayus: boolean): boolean {
  const d = FLECHAS[tecla]
  if (!d || editor.enGesto) return false
  const t = editor.transformacion
  if (t) {
    const paso = mayus ? 10 : 1
    editor.fijarTransformacion({ ...t.valor, cx: t.valor.cx + d[0] * paso, cy: t.valor.cy + d[1] * paso })
    return true
  }
  const n = mayus ? 10 : 1
  // Con una herramienta de selección, las flechas mueven solo el contorno.
  if (SELECCION.has(editor.herramientaId) && editor.documento.seleccion) {
    editor.empujarContorno(d[0] * n, d[1] * n)
    return true
  }
  if (editor.herramientaId !== 'mover') return false
  if (editor.seleccionRecorta ? !editor.puedeEditarActiva() : !editor.puedeMoverActiva()) return true
  if (editor.documento.seleccion) {
    if (editor.mascaraObjetivo) {
      editor.avisar('Para mover lo seleccionado, elige la miniatura de la capa.')
      return true
    }
    editor.empujarSeleccion(d[0] * n, d[1] * n)
    return true
  }
  editor.ajustar('Mover capa', moverContenido(editor.visible, editor.seleccionadas, d[0] * n, d[1] * n))
  return true
}

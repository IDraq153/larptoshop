// Estado central del editor, sin React. La interfaz se suscribe a los cambios.
import { Historial } from '../historial/historial.ts'
import * as ops from '../capas/operaciones.ts'
import { crearMascara, invertirMascara, mascaraEditable, type TipoMascara } from '../capas/mascara.ts'
import { copiaEditable, lienzoConMascara } from '../capas/composicion.ts'
import { ancestros, arbol, subarbol, visibleEfectiva, type Nodo, raices } from '../capas/arbol.ts'
import { nombreDeAjuste, type Ajuste } from '../capas/ajustes.ts'
import { acoplar, avisoCombinar, capasACombinar, combinarAbajo, combinarVisibles, rasterizar } from '../capas/combinar.ts'
import { tieneEstilos, type Estilos } from '../capas/estilos.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { buscarHerramienta, herramientas } from '../herramientas/indice.ts'
import type { EventoPuntero, Herramienta, ValorOpcion } from '../herramientas/tipos.ts'
import { contexto, crearLienzo } from './lienzo.ts'
import { mantenerCentro, unirRect, zoomEnPunto } from './geometria.ts'
import { aValoresDeMascara, extender as cubrir, guardarMotivos, LADO_MOTIVO, MAX_MOTIVOS, motivosGenerados, type Motivo } from './motivos.ts'
import { PREAJUSTES_DEGRADADO, type Degradado } from './degradado.ts'
import { guardarMuestras, leerMuestras } from './muestras.ts'
import { preajuste } from '../pincel/puntas.ts'
import { desdeAncla, dibujarTexto, margenTexto, nombreDeTexto, nombreTrasEditar } from './texto.ts'
import { combinar, crearSeleccion, invertir, limites, seleccionarTodo, desplazar, type ModoSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import { borde, calar, contraer, expandir, suavizar } from '../seleccion/modificar.ts'
import { extender, similar } from '../seleccion/color.ts'
import { aplanar } from '../capas/composicion.ts'
import { grisDeColor } from '../capas/mascara.ts'
import { eliminarFuera } from '../imagen/operaciones.ts'
import { recortarGirado, recortarPerspectiva } from '../imagen/recortarDocumento.ts'
import { marcoConProporcion, marcoEnderezado, anguloDeEnderezado } from '../imagen/recorte.ts'
import { esConvexo, type Cuad } from '../imagen/homografia.ts'
import { razonDeRecorte } from '../herramientas/recortar.ts'
import { rectDeContenido } from '../herramientas/imanes.ts'
import { alinear, distribuir, type Alineacion } from '../imagen/alinear.ts'
import { pincelMascaraRapida } from '../herramientas/mascaraRapida.ts'
import { crearSesionSeleccion } from '../imagen/sesionTransformar.ts'
import { ajustarVista, conAngulo } from './vista.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { crearFlotante, type Flotante } from '../seleccion/flotante.ts'
import { recortarDocumento } from '../imagen/operaciones.ts'
import { conForma, type Destino } from '../trazado/vectores.ts'
import type { OpcionesVector } from '../herramientas/vector/comun.ts'
import type { Contorno } from '../trazado/tipos.ts'
import { crearSesionTransformacion, type SesionTransformacion } from '../imagen/sesionTransformar.ts'
import { inicial, limitar, type Libre, type ModoTransformar } from '../imagen/transformacion.ts'
import { transformar } from '../herramientas/transformar.ts'
import { grupoDe } from '../herramientas/grupos.ts'
import type { Alineado, Capa, DatosTexto, Documento, Mascara, Punto, Rect, Vista } from './tipos.ts'

export interface EdicionTexto {
  /** null si es un texto nuevo. */
  capaId: string | null
  /** Esquina superior izquierda del texto, en píxeles del documento. */
  x: number
  y: number
  contenido: string
  color: string
  vertical?: boolean
  caja?: { ancho: number; alto: number }
  /** Máscara de texto: al confirmar crea una selección con este modo. */
  mascara?: ModoSeleccion
}

export type Dialogo =
  | { tipo: 'nuevo' }
  | { tipo: 'exportar' }
  | { tipo: 'redimensionar' }
  | { tipo: 'rotar' }
  | { tipo: 'filtro'; id: string }
  /** Sin `capaId` se crea una capa de ajuste nueva. */
  | { tipo: 'ajuste'; filtro: string; capaId: string | null }
  | { tipo: 'estilos'; capaId: string }
  | { tipo: 'atajos' }
  /** Selección > Modificar y demás órdenes que piden píxeles. */
  | { tipo: 'modificar'; como: Modificacion }
  | { tipo: 'gama' }
  | { tipo: 'guardarSeleccion' }
  | { tipo: 'cargarSeleccion' }
  | { tipo: 'rellenar' }
  | { tipo: 'rellenarContenido' }
  | { tipo: 'degradado' }
  /** Medidas de una forma al hacer clic sin arrastrar. */
  | { tipo: 'medidas'; herramienta: string; en: Punto }
  | { tipo: 'trazadoDeSeleccion' }
  | { tipo: 'colorForma'; capaId: string }
  | { tipo: 'confirmar'; titulo: string; mensaje: string; aceptar: string; alAceptar: () => void }

export interface Aviso { id: number; texto: string }

export type Modificacion = 'borde' | 'suavizar' | 'expandir' | 'contraer' | 'calar'
const MODIFICACIONES: Record<Modificacion, { fn: (s: Seleccion, n: number) => Seleccion | null; etiqueta: string }> = {
  borde: { fn: borde, etiqueta: 'Borde' },
  suavizar: { fn: suavizar, etiqueta: 'Suavizar selección' },
  expandir: { fn: expandir, etiqueta: 'Expandir selección' },
  contraer: { fn: contraer, etiqueta: 'Contraer selección' },
  calar: { fn: calar, etiqueta: 'Calar selección' },
}

/** Herramientas que siguen funcionando igual en Máscara rápida. */
const DE_VISTA = new Set(['mano', 'zoom', 'rotar-vista', 'cuentagotas', 'regla', 'muestra-color'])

interface Repeticion { dx: number; dy: number; ex: number; ey: number; angulo: number; esquinas?: readonly Punto[] }

/** Los diálogos que van en el panel lateral dejan el lienzo a la vista. */
export const esPanelLateral = (d: Dialogo | null) => d?.tipo === 'filtro' || d?.tipo === 'ajuste' || d?.tipo === 'estilos'

function crearHistorial(doc: Documento, etiqueta: string): Historial<Documento> {
  return Historial.crear(doc, etiqueta, {
    maxPasos: 60,
    presupuestoBytes: 768 * 1024 * 1024,
    recursos: (d) => [
      ...(d.mascaraRapida ? [[d.mascaraRapida, d.mascaraRapida.length] as const] : []),
      ...(d.selecciones ?? []).map((g) => [g.seleccion, g.seleccion.datos.length] as const),
      ...d.capas.flatMap((c) => [c.lienzo, ...(c.mascara ? [c.mascara.lienzo] : []), ...(c.mascaraVectorial ? [c.mascaraVectorial.raster.lienzo] : [])])
        .map((l) => [l, l.width * l.height * 4] as const),
      ...(d.seleccion ? [[d.seleccion, d.seleccion.datos.length] as const] : []),
    ],
  })
}

export function documentoNuevo(ancho: number, alto: number, fondo: 'blanco' | 'transparente'): Documento {
  const lienzo = crearLienzo(ancho, alto)
  if (fondo === 'blanco') {
    const g = contexto(lienzo)
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, ancho, alto)
  }
  const capa = ops.crearCapa({ nombre: fondo === 'blanco' ? 'Fondo' : 'Capa 1', lienzo })
  return { ancho, alto, capas: [capa], activaId: capa.id }
}

const mismaMascara = (a?: Mascara, b?: Mascara) =>
  a === b || (!!a && !!b && a.lienzo === b.lienzo && a.x === b.x && a.y === b.y && a.activa === b.activa && a.fondo === b.fondo)

/** Compara el contenido exportable (no la capa activa ni la selección). */
function mismasCapas(a: Documento, b: Documento): boolean {
  return a.trazados === b.trazados && a.guias === b.guias && a.selecciones === b.selecciones && a.ancho === b.ancho && a.alto === b.alto && a.capas.length === b.capas.length && a.capas.every((c, i) => {
    const d = b.capas[i]
    const claves = new Set([...Object.keys(c), ...Object.keys(d)]) as Set<keyof Capa>
    claves.delete('plegado')
    return c === d || [...claves].every((k) => (k === 'mascara' ? mismaMascara(c.mascara, d.mascara) : c[k] === d[k]))
  })
}

export class Editor {
  historial: Historial<Documento>
  /** Documento provisional mientras dura un gesto o un ajuste. */
  previa: Documento | null = null
  herramientaId = 'pincel'
  opciones: Record<string, Record<string, ValorOpcion>> = {}
  primario = '#000000'
  secundario = '#ffffff'
  vista: Vista = { escala: 1, x: 0, y: 0 }
  tamanoVista = { ancho: 800, alto: 600 }
  cuadricula = false
  pasoCuadricula = 32
  nombreArchivo = 'larptoshop'
  dialogo: Dialogo | null = null
  aviso: Aviso | null = null
  edicionTexto: EdicionTexto | null = null
  cursor: Punto | null = null
  /** Marco de la herramienta Recortar. */
  marcoRecorte: Rect | null = null
  /** Giro del marco de recorte, en grados. */
  anguloRecorte = 0
  /** Esperando la línea de «Enderezar». */
  enderezando = false
  esquinasRecorte: readonly Punto[] = []
  /** Puntos de la herramienta Muestra de color y línea de la Regla. */
  muestras: readonly Punto[] = []
  regla: { a: Punto; b: Punto } | null = null
  reglas = false
  ajusteMagnetico = true
  panelesOcultos = false
  /** La última selección que se quitó, para «Volver a seleccionar». */
  seleccionAnterior: Seleccion | null = null
  ultimaTransformacion: Repeticion | null = null
  /** Transformación libre en curso. */
  transformacion: SesionTransformacion | null = null
  /** Origen del tampón y del corrector, y el desfase que mantiene «Alineado». */
  origenClon: Punto | null = null
  desfaseClon: Punto | null = null
  /** Donde acabó el último trazo, para Mayús+clic. */
  ultimoTrazo: Punto | null = null
  /** Selector de puntas abierto, en coordenadas de la ventana. */
  selectorPunta: Punto | null = null
  /** Colores usados hace poco, del más reciente al más antiguo. */
  recientes: readonly string[] = []
  /**
   * Origen del pincel de historia. Guarda su documento, así que se conserva aunque
   * el paso salga del historial por el límite de memoria o al rehacer otra rama.
   */
  fuenteHistoria: { id: number; etiqueta: string; doc: Documento }
  /** Selector de color abierto y el color que tenía al abrirlo. */
  selectorColor: { cual: 'primario' | 'secundario'; antes: string } | null = null
  /** Muestras añadidas en el panel. */
  muestrasColor: readonly string[] = leerMuestras()
  degradado: Degradado = PREAJUSTES_DEGRADADO[0]
  fuentesSistema: readonly string[] = []
  /** Motivos definidos por la persona; los generados van aparte. */
  motivosPropios: readonly Motivo[] = []
  /** Última variante usada de cada grupo de la barra de herramientas. */
  ultimaVariante: Record<string, string> = {}
  /** Texto de progreso mientras se guarda o se exporta. */
  progreso: string | null = null
  /** Capa cuya máscara se está editando (solo cuenta si es la activa). */
  private mascaraElegida: string | null = null
  /** Grupos plegados en el panel; no forma parte del historial. */
  plegadas: ReadonlySet<string> = new Set()
  /** Selección múltiple del panel; solo cuenta si incluye la capa activa. */
  private marcadas: readonly string[] = []
  estilosCopiados: Estilos | null = null
  /** Modo, combinación, relleno y contorno de las herramientas vectoriales. */
  vector: OpcionesVector = { modo: 'forma', combinar: 'nueva', relleno: { tipo: 'primario' }, contorno: null }
  /** Anclas elegidas y a qué trazado pertenecen. */
  anclas: { clave: string; claves: ReadonlySet<string> } = { clave: '', claves: new Set() }
  /** Subtrazado que la pluma está dibujando. */
  pluma: { destino: Destino; sub: number } | null = null
  /** Desplazamiento del contorno mientras se arrastra lo seleccionado. */
  desfaseSeleccion: Punto | null = null
  /** Falso mientras la vista sigue ajustada automáticamente a la ventana. */
  private vistaTocada = false
  private contornoEmpujado: { base: Seleccion; dx: number; dy: number; previa: Documento | null } | null = null
  private flotante: { base: Documento; contenido: Flotante; dx: number; dy: number; previa: Documento | null } | null = null
  /** La asigna la interfaz; abre el selector de archivos. */
  pedirArchivo: () => void = () => {}

  version = 0
  /** Zona del documento pendiente de recomponer. */
  private sucio: Rect | 'todo' | null = 'todo'
  private docLimpio: Documento
  private gesto: Herramienta | null = null
  private pendiente: string | null = null
  private oyentes = new Set<() => void>()
  private oyentesCursor = new Set<() => void>()
  private oyentesPintura = new Set<() => void>()
  private idAviso = 0

  constructor() {
    this.historial = crearHistorial(documentoNuevo(1280, 800, 'blanco'), 'Lienzo nuevo')
    this.docLimpio = this.documento
    this.fuenteHistoria = { id: 0, etiqueta: 'Lienzo nuevo', doc: this.documento }
    for (const h of herramientas) {
      this.opciones[h.id] = Object.fromEntries(h.opciones.map((o) => [o.clave, o.porDefecto]))
    }
  }

  // ---- Suscripciones ----
  suscribir = (fn: () => void) => { this.oyentes.add(fn); return () => { this.oyentes.delete(fn) } }
  suscribirCursor = (fn: () => void) => { this.oyentesCursor.add(fn); return () => { this.oyentesCursor.delete(fn) } }
  suscribirPintura = (fn: () => void) => { this.oyentesPintura.add(fn); return () => { this.oyentesPintura.delete(fn) } }

  notificar(): void {
    this.version++
    this.oyentes.forEach((fn) => fn())
    this.repintarVista()
  }

  repintarVista(): void { this.oyentesPintura.forEach((fn) => fn()) }

  /** Con null solo se repinta: la composición sigue siendo válida. */
  invalidar(zona: Rect | 'todo' | null = 'todo'): void {
    if (zona === null) return this.repintarVista()
    if (zona === 'todo' || this.sucio === 'todo') this.sucio = 'todo'
    else this.sucio = this.sucio ? unirRect(this.sucio, zona) : zona
    this.repintarVista()
  }

  tomarSucio(): Rect | 'todo' | null {
    const s = this.sucio
    this.sucio = null
    return s
  }

  moverCursor(p: Punto | null): void {
    this.cursor = p
    this.oyentesCursor.forEach((fn) => fn())
  }

  // ---- Documento e historial ----
  get documento(): Documento { return this.historial.presente }
  get visible(): Documento { return this.previa ?? this.documento }
  get capaActiva(): Capa { return ops.capaActiva(this.documento) }
  get herramienta(): Herramienta { return buscarHerramienta(this.herramientaId) }
  get enGesto(): boolean { return this.gesto !== null }
  get hayCambios(): boolean { return !mismasCapas(this.docLimpio, this.documento) }

  /** Marca como guardado el documento que se escribió (puede no ser ya el actual). */
  marcarGuardado(doc: Documento = this.documento): void {
    this.docLimpio = doc
    this.notificar()
  }

  previsualizar(doc: Documento, zona: Rect | 'todo' | null = 'todo'): void {
    this.previa = doc
    this.invalidar(zona)
  }

  private soltarPrevia(): void {
    this.previa = null
    this.pendiente = null
    this.flotante = null
    this.desfaseSeleccion = null
    this.transformacion = null
  }

  descartarPrevia(): void {
    this.soltarPrevia()
    this.invalidar()
  }

  /**
   * Crea un paso de historial con el documento indicado. `zona` null indica que la
   * vista previa ya mostraba exactamente este resultado.
   */
  confirmar(etiqueta: string, doc: Documento, zona: Rect | 'todo' | null = 'todo'): void {
    this.soltarPrevia()
    if (doc !== this.documento) doc = ops.normalizarRecortes(doc)
    const antes = this.documento.seleccion
    if (antes && antes !== doc.seleccion && !doc.seleccion) this.seleccionAnterior = antes
    if (doc !== this.documento) this.historial = this.historial.registrar(etiqueta, doc)
    this.invalidar(zona)
    this.notificar()
  }

  /** Vista previa que se confirmará como un solo paso (deslizadores, flechas). */
  ajustar(etiqueta: string, doc: Documento): void {
    this.pendiente = etiqueta
    this.previsualizar(doc)
    this.notificar()
  }

  confirmarAjuste(): void {
    if (!this.pendiente || !this.previa) return
    const flotante = this.flotante
    if (flotante) {
      const { dx, dy } = flotante
      if (dx || dy) return this.confirmar(this.pendiente, flotante.contenido.final(dx, dy))
      this.descartarPrevia()
      return this.notificar()
    }
    this.contornoEmpujado = null
    // Si el ajuste volvió al punto de partida, no se crea un paso.
    if (mismasCapas(this.documento, this.previa) && this.pendiente !== 'Mover contorno') {
      this.descartarPrevia()
      this.notificar()
    } else this.confirmar(this.pendiente, this.previa)
  }

  get ajustePendiente(): boolean { return this.pendiente !== null }

  /** Cierra cualquier cosa a medias antes de otra acción. */
  confirmarPendiente(): void {
    if (this.enGesto) this.cancelarGesto()
    this.confirmarTexto()
    this.confirmarAjuste()
    this.terminarTransformacion()
  }

  // ---- Transformación libre ----
  /** Herramienta que atiende el lienzo: la transformación manda mientras está activa. */
  get herramientaLienzo(): Herramienta {
    if (this.transformacion) return transformar
    if (this.documento.mascaraRapida && !DE_VISTA.has(this.herramientaId)) return pincelMascaraRapida
    return this.herramienta
  }

  iniciarTransformacion(modo: ModoTransformar = 'libre'): void {
    if (this.transformacion) {
      this.transformacion.modo = modo
      return this.notificar()
    }
    this.confirmarPendiente()
    if (this.documento.mascaraRapida) return this.avisar('Sal de Máscara rápida (Q) para transformar.')
    // Un grupo se transforma entero: basta con que se pueda mover.
    const vectorial = !!this.capaActiva.forma && !this.mascaraObjetivo
    if (vectorial && this.documento.seleccion) return this.avisar('Quita la selección (Ctrl+D) para transformar una capa de forma.')
    if (this.capaActiva.tipo === 'grupo' ? !this.puedeMoverActiva() : vectorial ? !this.puedeCambiarActiva() : !this.puedeEditarActiva()) return
    const sesion = crearSesionTransformacion(this.documento, !!this.mascaraObjetivo)
    if (typeof sesion === 'string') return this.avisar(sesion)
    this.abrirSesionDeTransformacion(sesion, modo)
  }

  private abrirSesionDeTransformacion(sesion: SesionTransformacion, modo: ModoTransformar): void {
    this.abandonar()
    this.marcoRecorte = null
    sesion.modo = modo
    this.transformacion = sesion
    this.previsualizar(sesion.previa(sesion.valor).doc)
    this.notificar()
  }

  transformarSeleccion(): void {
    this.confirmarPendiente()
    const sesion = crearSesionSeleccion(this.documento)
    if (typeof sesion === 'string') return this.avisar(sesion)
    this.abrirSesionDeTransformacion(sesion, 'libre')
  }

  /** Rotar 90°/180° y voltear desde Edición > Transformar. */
  transformarExacto(op: 'derecha' | 'izquierda' | 'media' | 'horizontal' | 'vertical'): void {
    const abierta = !!this.transformacion
    this.iniciarTransformacion(this.transformacion?.modo)
    const t = this.transformacion
    if (!t) return
    const v = t.valor
    this.fijarTransformacion(
      op === 'derecha' ? { ...v, angulo: v.angulo + 90 } : op === 'izquierda' ? { ...v, angulo: v.angulo - 90 }
        : op === 'media' ? { ...v, angulo: v.angulo + 180 }
          // Voltear en los ejes de la pantalla también con el marco girado.
          : op === 'horizontal' ? { ...v, ex: -v.ex, angulo: -v.angulo } : { ...v, ey: -v.ey, angulo: -v.angulo },
    )
    // Fuera de una transformación, la orden se aplica sola.
    if (!abierta) this.aplicarTransformacion()
  }

  repetirTransformacion(): void {
    const u = this.ultimaTransformacion
    if (!u) return this.avisar('Todavía no hay ninguna transformación que repetir.')
    this.iniciarTransformacion()
    const t = this.transformacion
    if (!t) return
    const base = inicial(t.rect)
    this.fijarTransformacion({
      cx: base.cx + u.dx, cy: base.cy + u.dy, ex: u.ex, ey: u.ey, angulo: u.angulo,
      ...(u.esquinas && { esquinas: u.esquinas.map((p) => ({ x: p.x * t.rect.ancho, y: p.y * t.rect.alto })) }),
    })
    this.aplicarTransformacion()
  }

  fijarTransformacion(valor: Libre): void {
    const t = this.transformacion
    if (!t) return
    t.valor = limitar(t.rect, valor)
    const { doc, zona } = t.previa(t.valor)
    this.previsualizar(doc, t.soloSeleccion ? null : zona)
    this.notificar()
  }

  /** Remuestrea desde el original y crea un único paso. Si no cabe, sigue activa. */
  aplicarTransformacion(): void {
    const t = this.transformacion
    if (!t) return
    if (this.enGesto) this.cancelarGesto()
    let resultado: ReturnType<SesionTransformacion['aplicar']>
    try {
      resultado = t.aplicar(t.valor)
    } catch (e) {
      return this.avisar(e instanceof Error ? e.message : 'No se pudo aplicar la transformación.')
    }
    if (!resultado) return this.cancelarTransformacion()
    if (!t.soloSeleccion) {
      const { rect, valor } = t
      const base = inicial(rect)
      this.ultimaTransformacion = {
        dx: valor.cx - base.cx, dy: valor.cy - base.cy, ex: valor.ex, ey: valor.ey, angulo: valor.angulo,
        esquinas: valor.esquinas?.map((p) => ({ x: p.x / rect.ancho, y: p.y / rect.alto })),
      }
    }
    this.confirmar(t.soloSeleccion ? 'Transformar selección' : 'Transformación', resultado.doc)
    this.reiniciarMarco()
    if (resultado.textoConvertido) this.avisar(avisoTextoPixeles())
  }

  cancelarTransformacion(): void {
    if (!this.transformacion) return
    if (this.enGesto) this.cancelarGesto()
    this.descartarPrevia()
    this.reiniciarMarco()
    this.notificar()
  }

  /** Antes de otra acción: aplicar y, si no se puede, descartar. */
  private terminarTransformacion(): void {
    this.aplicarTransformacion()
    this.cancelarTransformacion()
  }

  /** Descarta las operaciones de varios clics que quedaran a medias. */
  abandonar(): void {
    this.pluma = null
    for (const h of herramientas) h.alSalir?.(this)
  }

  private viajar(paso: (h: Historial<Documento>) => Historial<Documento>): void {
    this.cancelarTransformacion()
    this.confirmarPendiente()
    this.abandonar()
    const { ancho, alto } = this.documento
    this.historial = paso(this.historial)
    this.reiniciarMarco()
    if (this.documento.ancho !== ancho || this.documento.alto !== alto) this.ajustarAVentana()
    this.invalidar()
    this.notificar()
  }

  /** Fija como origen del pincel de historia el paso indicado del historial. */
  fijarOrigenHistoria(indice = this.historial.indice): void {
    const paso = this.historial.pasos[indice]
    if (!paso) return
    this.fuenteHistoria = { id: paso.id, etiqueta: paso.etiqueta, doc: paso.estado }
    this.notificar()
  }

  deshacer(): void {
    // Con la transformación a medias, deshacer solo la cancela.
    if (this.transformacion) return this.cancelarTransformacion()
    this.viajar((h) => h.deshacer())
  }
  rehacer(): void { this.viajar((h) => h.rehacer()) }
  irAPaso(i: number): void { this.viajar((h) => h.irA(i)) }

  reemplazarDocumento(doc: Documento, etiqueta: string, nombre = 'larptoshop'): void {
    if (this.enGesto) this.cancelarGesto()
    this.edicionTexto = null
    this.abandonar()
    this.soltarPrevia()
    this.muestras = []
    this.regla = null
    this.seleccionAnterior = null
    this.ultimoTrazo = null
    this.historial = crearHistorial(doc, etiqueta)
    this.fuenteHistoria = { id: 0, etiqueta, doc }
    this.mascaraElegida = null
    this.marcadas = []
    this.plegadas = new Set(doc.capas.filter((c) => c.plegado).map((c) => c.id))
    this.origenClon = null
    this.desfaseClon = null
    this.docLimpio = this.documento
    this.reiniciarMarco()
    this.nombreArchivo = nombre
    this.ajustarAVentana()
    this.invalidar()
    this.notificar()
  }

  // ---- Selección ----
  fijarSeleccion(seleccion: Seleccion | null, etiqueta: string): void {
    if (!seleccion && !this.documento.seleccion) return
    this.confirmar(etiqueta, { ...this.documento, seleccion })
  }

  seleccionarTodo(): void {
    this.confirmarPendiente()
    this.fijarSeleccion(seleccionarTodo(this.documento.ancho, this.documento.alto), 'Seleccionar todo')
  }

  deseleccionar(): void {
    this.confirmarTexto()
    this.confirmarAjuste()
    this.terminarTransformacion()
    this.fijarSeleccion(null, 'Deseleccionar')
  }

  invertirSeleccion(): void {
    this.confirmarPendiente()
    const s = this.documento.seleccion
    if (s) this.fijarSeleccion(invertir(s), 'Invertir selección')
  }

  modificarSeleccion(como: Modificacion, pixeles: number): void {
    this.confirmarPendiente()
    const s = this.documento.seleccion
    if (!s) return
    const nueva = MODIFICACIONES[como].fn(s, pixeles)
    if (!nueva) return this.avisar('No quedaría nada seleccionado.')
    this.fijarSeleccion(nueva, MODIFICACIONES[como].etiqueta)
  }

  /** Extender (contiguo) o Similar (toda la imagen), con la tolerancia de la varita. */
  ampliarPorColor(contiguo: boolean): void {
    this.confirmarPendiente()
    const doc = this.documento
    const s = doc.seleccion
    if (!s) return
    const imagen = contexto(aplanar(doc), true).getImageData(0, 0, doc.ancho, doc.alto)
    const tolerancia = this.opcion<number>('tolerancia', 'varita')
    this.fijarSeleccion((contiguo ? extender : similar)(imagen, s, tolerancia), contiguo ? 'Extender selección' : 'Seleccionar similar')
  }

  volverASeleccionar(): void {
    this.confirmarPendiente()
    const s = this.seleccionAnterior
    const { ancho, alto } = this.documento
    if (!s || s.ancho !== ancho || s.alto !== alto) return this.avisar('No hay una selección anterior que recuperar.')
    this.fijarSeleccion(s, 'Volver a seleccionar')
  }

  guardarSeleccion(nombre: string): void {
    this.confirmarPendiente()
    const doc = this.documento
    if (!doc.seleccion) return
    const otras = (doc.selecciones ?? []).filter((g) => g.nombre !== nombre)
    this.confirmar('Guardar selección', { ...doc, selecciones: [...otras, { nombre, seleccion: doc.seleccion }] }, null)
  }

  cargarSeleccion(nombre: string, modo: ModoSeleccion, invertida: boolean): void {
    this.confirmarPendiente()
    const doc = this.documento
    const g = doc.selecciones?.find((x) => x.nombre === nombre)
    if (!g) return
    const s = invertida ? invertir(g.seleccion) : g.seleccion
    this.fijarSeleccion(combinar(doc.seleccion ?? null, s, modo), 'Cargar selección')
  }

  eliminarSeleccionGuardada(nombre: string): void {
    this.confirmarPendiente()
    const doc = this.documento
    this.confirmar('Eliminar selección guardada', { ...doc, selecciones: (doc.selecciones ?? []).filter((g) => g.nombre !== nombre) }, null)
  }

  /** Mueve solo el contorno con las flechas; todo el recorrido es un paso. */
  empujarContorno(dx: number, dy: number): void {
    let c = this.contornoEmpujado
    if (!c || c.previa !== this.previa) {
      this.confirmarAjuste()
      const base = this.documento.seleccion
      if (!base) return
      c = this.contornoEmpujado = { base, dx: 0, dy: 0, previa: null }
    }
    c.dx += dx
    c.dy += dy
    c.previa = { ...this.documento, seleccion: desplazar(c.base, c.dx, c.dy) }
    this.ajustar('Mover contorno', c.previa)
  }

  alternarMascaraRapida(): void {
    this.confirmarPendiente()
    this.abandonar()
    const doc = this.documento
    const m = doc.mascaraRapida
    if (!m) {
      const datos = doc.seleccion ? doc.seleccion.datos.slice() : new Uint8Array(doc.ancho * doc.alto).fill(255)
      return this.confirmar('Máscara rápida', { ...doc, seleccion: null, mascaraRapida: datos })
    }
    // Si no se ha protegido nada, no queda selección.
    const seleccion = m.every((v) => v === 255) ? null : crearSeleccion(doc.ancho, doc.alto, m)
    this.confirmar('Salir de máscara rápida', { ...doc, seleccion, mascaraRapida: null })
  }

  /** Rellena lo seleccionado (o todo el lienzo) de la capa activa con un color. */
  rellenar(color: string, opacidad = 1, conservarTransparencia = false, motivo?: HTMLCanvasElement): void {
    this.confirmarPendiente()
    // En una capa de forma, rellenar cambia su relleno sin rasterizarla.
    if (this.capaActiva.forma && !this.mascaraObjetivo && !this.documento.mascaraRapida) {
      if (this.puedeCambiarActiva()) this.fijarAspecto({ relleno: motivo ? { tipo: 'motivo', lienzo: motivo, nombre: 'Motivo' } : { tipo: 'color', color } })
      return
    }
    if (this.documento.mascaraRapida || !this.puedeEditarActiva()) return
    const doc = this.documento
    const capa = this.capaActiva
    const mascara = this.mascaraObjetivo
    const destino = mascara ? mascaraEditable(mascara, doc) : copiaEditable(capa, doc)
    if (!destino) return this.avisar('La capa está demasiado lejos del lienzo.')
    const pintura = crearLienzo(doc.ancho, doc.alto)
    const p = contexto(pintura)
    p.fillStyle = mascara ? '#ffffff' : color
    p.fillRect(0, 0, doc.ancho, doc.alto)
    if (motivo && !mascara) p.drawImage(cubrir(motivo, doc.ancho, doc.alto), 0, 0)
    if (doc.seleccion) {
      p.globalCompositeOperation = 'destination-in'
      p.drawImage(lienzoDeSeleccion(doc.seleccion), 0, 0)
    }
    const g = contexto(destino.lienzo)
    g.globalAlpha = opacidad
    if (mascara) {
      // En la máscara el gris del color va en el alfa: se quita y se suma.
      g.globalCompositeOperation = 'destination-out'
      g.drawImage(pintura, -destino.x, -destino.y)
      g.globalAlpha = (opacidad * (motivo ? 255 : grisDeColor(color))) / 255
      g.globalCompositeOperation = 'lighter'
      if (motivo) {
        const valores = aValoresDeMascara(cubrir(motivo, doc.ancho, doc.alto))
        if (doc.seleccion) {
          const v = contexto(valores)
          v.globalCompositeOperation = 'destination-in'
          v.drawImage(lienzoDeSeleccion(doc.seleccion), 0, 0)
        }
        p.globalCompositeOperation = 'copy'
        p.drawImage(valores, 0, 0)
      }
    } else if (conservarTransparencia) g.globalCompositeOperation = 'source-atop'
    g.drawImage(pintura, -destino.x, -destino.y)
    this.confirmar('Rellenar', ops.conDestino(doc, capa, destino, !!mascara))
    if (capa.texto && !mascara) this.avisar(avisoTextoPixeles())
  }

  /** Borra los píxeles seleccionados de la capa activa. */
  borrarContenido(): void {
    this.confirmarPendiente()
    const doc = this.documento
    const s = doc.seleccion
    if (!s || !this.puedeEditarActiva()) return
    const capa = this.capaActiva
    const mascara = this.mascaraObjetivo
    const origen = mascara ? mascaraEditable(mascara, doc) : { lienzo: capa.lienzo, x: capa.x, y: capa.y }
    if (!origen) return
    const r = limites(s)
    const { x, y } = origen
    const { width, height } = origen.lienzo
    if (r.x >= x + width || r.y >= y + height || r.x + r.ancho <= x || r.y + r.alto <= y) return
    const lienzo = crearLienzo(width, height)
    const g = contexto(lienzo)
    g.drawImage(origen.lienzo, 0, 0)
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(lienzoDeSeleccion(s), -x, -y)
    this.confirmar('Borrar selección', ops.conDestino(doc, capa, { lienzo, x, y }, !!mascara))
    if (capa.texto && !mascara) this.avisar(avisoTextoPixeles())
  }

  /** Mueve lo seleccionado con las flechas; todo el recorrido es un solo paso. */
  empujarSeleccion(dx: number, dy: number): void {
    let f = this.flotante
    if (!f || f.previa !== this.previa) {
      this.confirmarAjuste()
      const contenido = crearFlotante(this.documento)
      if (!contenido) return
      f = this.flotante = { base: this.documento, contenido, dx: 0, dy: 0, previa: null }
    }
    f.dx += dx
    f.dy += dy
    f.previa = f.contenido.previa(f.dx, f.dy)
    this.desfaseSeleccion = { x: f.dx, y: f.dy }
    this.ajustar('Mover selección', f.previa)
  }

  // ---- Alinear y distribuir ----
  /** Las capas elegidas (un grupo cuenta como una) con el rectángulo de su contenido. */
  private piezasAlineables(): { id: string; rect: Rect }[] {
    const capas = this.documento.capas
    return raices(capas, this.seleccionadas).flatMap((id) => {
      const rects = subarbol(capas, id).map(rectDeContenido).filter((r): r is Rect => !!r)
      return rects.length ? [{ id, rect: rects.reduce(unirRect) }] : []
    })
  }

  private desplazarPiezas(etiqueta: string, piezas: { id: string }[], d: readonly Punto[]): void {
    let doc = this.documento
    piezas.forEach((p, i) => { doc = ops.moverContenido(doc, [p.id], d[i].x, d[i].y) })
    if (doc !== this.documento) this.confirmar(etiqueta, doc)
  }

  /** Respecto a la selección, al conjunto de las capas elegidas o, con una sola, al lienzo. */
  alinearCapas(como: Alineacion): void {
    this.confirmarPendiente()
    if (!this.puedeMoverActiva()) return
    const piezas = this.piezasAlineables()
    if (!piezas.length) return
    const { ancho, alto, seleccion } = this.documento
    const rects = piezas.map((p) => p.rect)
    const marco = seleccion ? limites(seleccion) : rects.length > 1 ? rects.reduce(unirRect) : { x: 0, y: 0, ancho, alto }
    this.desplazarPiezas('Alinear capas', piezas, alinear(rects, marco, como))
  }

  distribuirCapas(eje: 'h' | 'v'): void {
    this.confirmarPendiente()
    if (!this.puedeMoverActiva()) return
    const piezas = this.piezasAlineables()
    this.desplazarPiezas('Distribuir capas', piezas, distribuir(piezas.map((p) => p.rect), eje))
  }

  // ---- Imagen ----
  /** Aplica una operación sobre el documento y avisa si no se puede. */
  operarImagen(etiqueta: string, operacion: (doc: Documento) => Documento): boolean {
    this.confirmarPendiente()
    // La máscara rápida tiene las medidas del lienzo: se vuelve a selección antes.
    if (this.documento.mascaraRapida) this.alternarMascaraRapida()
    const antes = this.documento
    let despues: Documento
    try {
      this.abandonar()
      despues = operacion(antes)
    } catch (e) {
      this.avisar(e instanceof Error ? e.message : 'No se pudo completar la operación.')
      return false
    }
    this.confirmar(etiqueta, despues)
    if (despues.ancho !== antes.ancho || despues.alto !== antes.alto) {
      this.reiniciarMarco()
      this.muestras = []
      this.regla = null
      this.ajustarAVentana()
    }
    return true
  }

  private reiniciarMarco(): void {
    const { ancho, alto } = this.documento
    this.anguloRecorte = 0
    this.enderezando = false
    this.esquinasRecorte = []
    if (this.herramientaId !== 'recortar') this.marcoRecorte = null
    else {
      const razon = razonDeRecorte(this)
      this.marcoRecorte = razon ? marcoConProporcion(ancho, alto, razon) : { x: 0, y: 0, ancho, alto }
    }
  }

  fijarMarco(marco: Rect | null): void {
    this.marcoRecorte = marco
    if (!marco) {
      this.anguloRecorte = 0
      this.enderezando = false
    }
    this.notificar()
  }

  aplicarRecorte(): void {
    const m = this.marcoRecorte
    const { ancho, alto } = this.documento
    const angulo = this.anguloRecorte
    if (!m || (!angulo && m.x === 0 && m.y === 0 && m.ancho === ancho && m.alto === alto)) return
    const eliminar = this.opcion<boolean>('eliminar', 'recortar')
    const hecho = this.operarImagen('Recortar', (d) => {
      const r = angulo ? recortarGirado(d, m, angulo) : recortarDocumento(d, m)
      return eliminar ? eliminarFuera(r) : r
    })
    if (hecho) {
      this.reiniciarMarco()
      this.notificar()
    }
  }

  fijarEsquinas(q: readonly Punto[]): void {
    this.esquinasRecorte = q
    this.notificar()
  }

  aplicarRecortePerspectiva(): void {
    const q = this.esquinasRecorte
    if (q.length !== 4 || !esConvexo(q as unknown as Cuad)) {
      return this.avisar('Marca cuatro esquinas que formen un cuadrilátero sin cruces.')
    }
    this.operarImagen('Recorte con perspectiva', (d) => recortarPerspectiva(d, q as unknown as Cuad))
  }

  // ---- Medidas ----
  fijarMuestras(muestras: readonly Punto[]): void {
    this.muestras = muestras
    this.notificar()
  }

  fijarRegla(regla: { a: Punto; b: Punto } | null): void {
    this.regla = regla
    this.notificar()
  }

  /** Gira la imagen para nivelar la línea de la regla y recorta las esquinas vacías. */
  enderezarRegla(): void {
    const m = this.regla
    if (!m) return
    const angulo = anguloDeEnderezado(m.a, m.b)
    if (Math.abs(angulo) < 0.01) return this.avisar('La línea ya está nivelada.')
    this.operarImagen('Enderezar', (d) => recortarGirado(d, marcoEnderezado(d.ancho, d.alto, angulo), angulo))
    this.regla = null
    this.notificar()
  }

  recortarASeleccion(): void {
    this.confirmarPendiente()
    const s = this.documento.seleccion
    if (s) this.operarImagen('Recortar a la selección', (d) => recortarDocumento(d, limites(s)))
  }

  // ---- Máscaras ----
  /** La máscara que reciben pintura y filtros, o undefined si se editan los píxeles. */
  get mascaraObjetivo(): Mascara | undefined {
    const capa = this.capaActiva
    // En una capa de ajuste lo único que se puede pintar es su máscara.
    return this.mascaraElegida === capa.id || capa.tipo === 'ajuste' ? capa.mascara : undefined
  }

  /** Elige la capa y si se editan sus píxeles o su máscara. */
  elegirObjetivo(id: string, enMascara: boolean): void {
    this.confirmarPendiente()
    this.historial = this.historial.reemplazarPresente({ ...this.documento, activaId: id, trazadoActivo: null })
    this.mascaraElegida = enMascara ? id : null
    this.marcadas = []
    // Cambia lo que se guarda en caché alrededor de la capa activa.
    this.notificar()
  }

  anadirMascara(tipo: TipoMascara): void {
    this.confirmarPendiente()
    const doc = this.documento
    const capa = this.capaActiva
    if (capa.mascara) return this.avisar('La capa ya tiene una máscara.')
    if (!this.puedeCambiarActiva()) return
    const mascara = crearMascara(doc, capa, tipo)
    if (!mascara) return this.avisar(tipo === 'seleccion' && !doc.seleccion ? 'No hay ninguna selección.' : 'La capa es demasiado grande para añadirle una máscara.')
    this.mascaraElegida = capa.id
    const nuevo = ops.actualizarCapa(doc, capa.id, { mascara })
    // La selección ya queda en la máscara: se quita para no limitar lo que se pinte después.
    this.confirmar('Añadir máscara', tipo === 'seleccion' ? { ...nuevo, seleccion: null } : nuevo)
  }

  alternarMascara(id = this.documento.activaId): void {
    this.confirmarPendiente()
    const capa = this.documento.capas.find((c) => c.id === id)
    const m = capa?.mascara
    if (!m) return
    this.cambiarCapa(id, { mascara: { ...m, activa: !m.activa } }, m.activa ? 'Desactivar máscara' : 'Activar máscara')
  }

  invertirMascara(): void {
    this.confirmarPendiente()
    const m = this.capaActiva.mascara
    if (m && this.puedeCambiarActiva()) this.cambiarCapa(this.capaActiva.id, { mascara: invertirMascara(m) }, 'Invertir máscara')
  }

  borrarMascara(): void {
    this.confirmarPendiente()
    if (this.capaActiva.mascara && this.puedeCambiarActiva()) {
      this.cambiarCapa(this.capaActiva.id, { mascara: undefined }, 'Borrar máscara')
    }
  }

  aplicarMascara(): void {
    this.confirmarPendiente()
    const capa = this.capaActiva
    if (!capa.mascara || !this.puedeCambiarActiva()) return
    if (capa.tipo) return this.avisar('La máscara de un grupo o de un ajuste no se puede aplicar a píxeles. Usa las órdenes de combinar.')
    this.cambiarCapa(capa.id, { lienzo: lienzoConMascara(capa, capa.mascara), mascara: undefined, texto: undefined }, 'Aplicar máscara')
    if (capa.texto) this.avisar(avisoTextoPixeles())
  }

  // ---- Capas ----
  /** Ids elegidos en el panel; siempre incluye la activa. */
  get seleccionadas(): readonly string[] {
    const activa = this.capaActiva.id
    if (!this.marcadas.includes(activa)) return [activa]
    const existentes = new Set(this.documento.capas.map((c) => c.id))
    return this.marcadas.filter((id) => existentes.has(id))
  }

  /** `enGesto`: la elige una herramienta al pulsar, sin interrumpir su propio arrastre. */
  seleccionarCapa(id: string, enGesto = false): void {
    const varias = this.seleccionadas.length > 1
    this.marcadas = []
    if (id === this.documento.activaId && !this.documento.trazadoActivo) return varias ? this.notificar() : undefined
    if (!enGesto) this.confirmarPendiente()
    this.mascaraElegida = null
    this.historial = this.historial.reemplazarPresente({ ...this.documento, activaId: id, trazadoActivo: null })
    this.notificar()
  }

  /** Elige un trazado del panel (o ninguno); como la capa activa, no crea un paso. */
  elegirTrazado(id: string | null): void {
    this.confirmarPendiente()
    this.pluma = null
    this.historial = this.historial.reemplazarPresente({ ...this.documento, trazadoActivo: id })
    this.notificar()
  }

  /** Verdadero si mover o borrar lo seleccionado afecta a píxeles de la capa activa. */
  get seleccionRecorta(): boolean {
    return !!this.documento.seleccion && !(this.capaActiva.forma && !this.mascaraObjetivo)
  }

  /** Cambia modo, combinación, relleno o contorno; los dos últimos también en la forma activa. */
  fijarAspecto(cambios: Partial<OpcionesVector>, continuo = false): void {
    this.vector = { ...this.vector, ...cambios }
    const capa = this.capaActiva
    if (!capa.forma || (!('relleno' in cambios) && !('contorno' in cambios)) || ops.motivoNoEditable(capa, this.documento.capas)) return this.notificar()
    const actual = this.visible.capas.find((c) => c.id === capa.id)!.forma!
    const relleno = cambios.relleno
    const forma = {
      ...actual,
      ...(relleno && { relleno: relleno.tipo === 'primario' ? { tipo: 'color' as const, color: this.primario } : relleno }),
      ...('contorno' in cambios && { contorno: cambios.contorno as Contorno | null }),
    }
    let doc: Documento
    try {
      doc = ops.actualizarCapa(this.documento, capa.id, conForma(forma))
    } catch (e) {
      return this.avisar(e instanceof Error ? e.message : 'No se pudo cambiar la forma.')
    }
    if (continuo) this.ajustar('Cambiar forma', doc)
    else this.confirmar('Cambiar forma', doc)
  }

  /** Ctrl+clic alterna una capa; Mayús+clic elige el rango desde la activa (`orden` es el del panel). */
  marcarCapa(id: string, modo: 'alternar' | 'rango', orden: readonly string[]): void {
    this.confirmarPendiente()
    const antes = this.seleccionadas
    let activa = this.documento.activaId
    if (modo === 'rango') {
      const a = orden.indexOf(activa), b = orden.indexOf(id)
      this.marcadas = a < 0 || b < 0 ? [id, activa] : orden.slice(Math.min(a, b), Math.max(a, b) + 1)
    } else if (antes.includes(id)) {
      if (antes.length === 1) return
      this.marcadas = antes.filter((x) => x !== id)
      if (activa === id) activa = this.marcadas[this.marcadas.length - 1]
    } else {
      this.marcadas = [...antes, id]
      activa = id
    }
    if (activa !== this.documento.activaId) {
      this.mascaraElegida = null
      this.historial = this.historial.reemplazarPresente({ ...this.documento, activaId: activa })
    }
    this.notificar()
  }

  alternarPlegado(id: string): void {
    const plegadas = new Set(this.plegadas)
    if (plegadas.delete(id) === false) {
      plegadas.add(id)
      // La capa activa no puede quedar escondida.
      if (ancestros(this.documento.capas, this.documento.activaId).some((a) => a.id === id)) this.seleccionarCapa(id)
    }
    this.plegadas = plegadas
    this.notificar()
  }

  private desplegar(doc: Documento, id: string): void {
    const fuera = new Set(ancestros(doc.capas, id).map((a) => a.id))
    if ([...fuera].some((x) => this.plegadas.has(x))) this.plegadas = new Set([...this.plegadas].filter((x) => !fuera.has(x)))
  }

  /** Coloca una capa nueva encima de la activa, o dentro si la activa es un grupo desplegado. */
  insertar(doc: Documento, capa: Capa): Documento {
    return ops.agregarCapa(doc, capa, !this.plegadas.has(doc.activaId))
  }

  nuevaCapa(): void {
    this.confirmarPendiente()
    const doc = this.documento
    const capa = ops.crearCapa({ nombre: ops.nombreLibre(doc, 'Capa'), lienzo: crearLienzo(doc.ancho, doc.alto) })
    this.confirmar('Nueva capa', this.insertar(doc, capa))
  }

  /** Confirma un cambio de estructura y deja a la vista la capa activa. */
  private estructurar(etiqueta: string, doc: Documento): boolean {
    if (doc === this.documento) return false
    this.desplegar(doc, doc.activaId)
    this.confirmar(etiqueta, doc)
    return true
  }

  nuevoGrupo(): void {
    this.confirmarPendiente()
    const doc = this.documento
    this.marcadas = []
    this.estructurar('Nuevo grupo', this.insertar(doc, ops.crearGrupo(ops.nombreLibre(doc, 'Grupo'))))
  }

  agrupar(): void {
    this.confirmarPendiente()
    const doc = this.documento
    const ids = this.seleccionadas
    this.marcadas = []
    if (!this.estructurar('Agrupar capas', ops.agrupar(doc, ids, ops.crearGrupo(ops.nombreLibre(doc, 'Grupo'))))) {
      this.avisar('No se puede agrupar: se superaría el máximo de grupos anidados.')
    }
  }

  desagrupar(): void {
    this.confirmarPendiente()
    if (this.capaActiva.tipo !== 'grupo') return this.avisar('Elige un grupo para desagruparlo.')
    if (!this.puedeCambiarActiva()) return
    this.marcadas = []
    this.estructurar('Desagrupar', ops.desagrupar(this.documento, this.documento.activaId))
  }

  /** Motivo por el que las capas elegidas (o su contenido) no se pueden quitar ni mover. */
  motivoBloqueo(ids: readonly string[] = this.seleccionadas): string | null {
    const capas = this.documento.capas
    for (const id of ids) {
      for (const c of subarbol(capas, id)) {
        const motivo = c.bloqueada || c.id === id ? ops.motivoNoEditable({ ...c, visible: true }, capas.map((x) => ({ ...x, visible: true }))) : null
        if (motivo) return motivo
      }
    }
    return null
  }

  duplicarCapa(): void {
    this.confirmarPendiente()
    const varias = this.seleccionadas.length > 1
    const antes = new Set(this.documento.capas.map((c) => c.id))
    this.estructurar(varias ? 'Duplicar capas' : 'Duplicar capa', ops.duplicarCapas(this.documento, this.seleccionadas))
    // Quedan elegidas las copias, para moverlas o borrarlas juntas.
    this.marcadas = varias ? raices(this.documento.capas, this.documento.capas.filter((c) => !antes.has(c.id)).map((c) => c.id)) : []
    this.notificar()
  }

  borrarCapa(): void {
    this.confirmarPendiente()
    const ids = this.seleccionadas
    const despues = ops.borrarCapas(this.documento, ids)
    if (despues === this.documento) return this.avisar('No se puede borrar la única capa.')
    const motivo = this.motivoBloqueo(ids)
    if (motivo) return this.avisar(motivo)
    this.marcadas = []
    this.confirmar(ids.length > 1 ? 'Borrar capas' : this.capaActiva.tipo === 'grupo' ? 'Borrar grupo' : 'Borrar capa', despues)
  }

  reordenarCapa(id: string, destino: number): void {
    this.confirmarPendiente()
    this.confirmar('Ordenar capas', ops.reordenarCapa(this.documento, id, destino))
  }

  /** Destino de un arrastre en el panel. Con varias elegidas, se mueven juntas. */
  moverCapas(id: string, destino: string | null, donde: ops.Donde): void {
    this.confirmarPendiente()
    const elegidas = this.seleccionadas
    const ids = elegidas.includes(id) ? elegidas : [id]
    const motivo = this.motivoBloqueo(ids)
    if (motivo) return this.avisar(motivo)
    const doc = ops.moverCapas(this.documento, ids, destino, donde)
    if (doc === this.documento) return
    for (const movida of ids) this.desplegar(doc, movida)
    this.confirmar('Ordenar capas', doc)
  }

  /** Un paso arriba o abajo, entrando y saliendo de los grupos. */
  subirBajar(delta: 1 | -1): void {
    this.confirmarPendiente()
    this.marcadas = []
    this.estructurar('Ordenar capas', ops.subirBajarCapa(this.documento, this.documento.activaId, delta, this.plegadas))
  }

  cambiarCapa(id: string, cambios: Partial<Omit<Capa, 'id'>>, etiqueta: string): void {
    this.confirmarPendiente()
    this.confirmar(etiqueta, ops.actualizarCapa(this.documento, id, cambios))
  }

  /** Devuelve false y avisa si la capa activa está bloqueada u oculta. */
  puedeCambiarActiva(): boolean {
    const motivo = ops.motivoNoEditable(this.capaActiva, this.documento.capas)
    if (motivo) this.avisar(motivo)
    return motivo === null
  }

  /** Además, para pintar en sus píxeles tiene que tenerlos (o haber elegido su máscara). */
  puedeEditarActiva(): boolean {
    if (!this.puedeCambiarActiva()) return false
    const motivo = this.mascaraObjetivo ? null : ops.motivoSinPixeles(this.capaActiva)
    if (motivo) this.avisar(motivo)
    else if (this.capaActiva.forma && !this.mascaraObjetivo) {
      this.pedirRasterizar()
      return false
    }
    return motivo === null
  }

  /** Como Photoshop: para tocar los píxeles de una forma primero hay que rasterizarla. */
  private pedirRasterizar(): void {
    const nombre = this.capaActiva.nombre
    // Sin abrirDialogo: la herramienta que pregunta está a mitad de su alBajar.
    this.dialogo = {
      tipo: 'confirmar', titulo: 'Rasterizar capa', aceptar: 'Rasterizar capa',
      mensaje: `«${nombre}» es una capa de forma. Para pintar o filtrar sus píxeles hay que rasterizarla y dejará de ser editable como vector.`,
      alAceptar: () => this.rasterizar(),
    }
    this.notificar()
  }

  /** Mover vale también para grupos (con su contenido) y máscaras de ajuste. */
  puedeMoverActiva(): boolean {
    if (!this.puedeCambiarActiva()) return false
    const activa = this.capaActiva
    if (activa.tipo === 'grupo' && !activa.mascara && !this.documento.capas.some((c) => c.padre === activa.id)) {
      this.avisar(`«${activa.nombre}» está vacío: no hay nada que mover.`)
      return false
    }
    const motivo = this.motivoBloqueo()
    if (motivo) {
      this.avisar(motivo)
      return false
    }
    if (this.seleccionadas.length === 1 && this.capaActiva.tipo === 'ajuste' && !this.capaActiva.mascara) {
      this.avisar('Las capas de ajuste no tienen píxeles que mover.')
      return false
    }
    return true
  }

  // ---- Capas de ajuste ----
  nuevoAjuste(filtro: string): void {
    this.abrirDialogo({ tipo: 'ajuste', filtro, capaId: null })
  }

  editarAjuste(id: string): void {
    this.seleccionarCapa(id)
    const capa = this.capaActiva
    if (!capa.ajuste || !this.puedeCambiarActiva()) return
    this.abrirDialogo({ tipo: 'ajuste', filtro: capa.ajuste.filtro, capaId: id })
  }

  /** El documento con la capa de ajuste nueva o con sus parámetros cambiados. */
  conAjuste(ajuste: Ajuste, capaId: string | null, plantilla: Capa): Documento {
    const doc = this.documento
    if (capaId) return ops.actualizarCapa(doc, capaId, { ajuste })
    const nuevo = this.insertar(doc, { ...plantilla, ajuste })
    return doc.seleccion ? { ...nuevo, seleccion: null } : nuevo
  }

  /** Capa de ajuste por insertar, con su máscara desde la selección si la hay. */
  plantillaDeAjuste(ajuste: Ajuste): Capa {
    const doc = this.documento
    const capa = ops.crearCapa({ nombre: ops.nombreLibre(doc, nombreDeAjuste(ajuste.filtro)), lienzo: ops.lienzoVacio(), tipo: 'ajuste', ajuste })
    const mascara = doc.seleccion ? crearMascara(doc, capa, 'seleccion') : null
    return mascara ? { ...capa, mascara } : capa
  }

  // ---- Estilos de capa ----
  /** La capa activa si admite estilos; si no, avisa. */
  private capaParaEstilos(): Capa | null {
    this.confirmarPendiente()
    const capa = this.capaActiva
    if (capa.tipo) {
      this.avisar('Los estilos solo se aplican a capas de píxeles o de texto.')
      return null
    }
    return this.puedeCambiarActiva() ? capa : null
  }

  abrirEstilos(): void {
    const capa = this.capaParaEstilos()
    if (capa) this.abrirDialogo({ tipo: 'estilos', capaId: capa.id })
  }

  copiarEstilos(): void {
    const e = this.capaActiva.estilos
    if (!e) return this.avisar('La capa no tiene estilos que copiar.')
    this.estilosCopiados = e
    this.notificar()
  }

  pegarEstilos(): void {
    if (!this.estilosCopiados) return this.avisar('Primero copia los estilos de una capa.')
    const capa = this.capaParaEstilos()
    if (capa) this.cambiarCapa(capa.id, { estilos: this.estilosCopiados }, 'Pegar estilos')
  }

  borrarEstilos(): void {
    const capa = this.capaParaEstilos()
    if (capa?.estilos) this.cambiarCapa(capa.id, { estilos: undefined }, 'Borrar estilos')
  }

  // ---- Combinar y rasterizar ----
  private reducir(etiqueta: string, operacion: () => { doc: Documento; aviso?: string | null } | string): void {
    this.confirmarPendiente()
    let resultado: ReturnType<typeof operacion>
    try {
      resultado = operacion()
    } catch (e) {
      return this.avisar(e instanceof Error ? e.message : 'No se pudo completar la operación.')
    }
    if (typeof resultado === 'string') return this.avisar(resultado)
    this.marcadas = []
    this.mascaraElegida = null
    this.confirmar(etiqueta, resultado.doc)
    if (resultado.aviso) this.avisar(resultado.aviso)
  }

  combinarAbajo(): void {
    this.reducir('Combinar', () => {
      const par = capasACombinar(this.documento)
      if (typeof par === 'string') return par
      return { doc: combinarAbajo(this.documento, par.abajo, par.arriba), aviso: avisoCombinar(this.documento, par.abajo, par.arriba) }
    })
  }

  combinarVisibles(): void {
    this.reducir('Combinar visibles', () => ({ doc: combinarVisibles(this.documento) }))
  }

  acoplar(): void {
    this.confirmarPendiente()
    const doc = this.documento
    const [unica] = doc.capas
    if (doc.capas.length === 1 && !unica.tipo && !unica.mascara && !unica.estilos && !unica.texto) return this.avisar('La imagen ya está acoplada.')
    const hacer = () => this.reducir('Acoplar imagen', () => ({ doc: acoplar(this.documento) }))
    const nodos = arbol(doc.capas)
    const hayOcultas = (ns: readonly Nodo[]): boolean => ns.some((n) => !n.capa.visible || hayOcultas(n.hijos))
    if (!hayOcultas(nodos)) return hacer()
    this.abrirDialogo({
      tipo: 'confirmar', titulo: 'Acoplar imagen', mensaje: 'Hay capas ocultas y se descartarán.', aceptar: 'Acoplar', alAceptar: hacer,
    })
  }

  rasterizar(): void {
    this.reducir('Rasterizar capa', () => {
      if (!this.capaActiva.tipo && !this.puedeCambiarActiva()) return 'No se puede rasterizar una capa bloqueada u oculta.'
      const doc = rasterizar(this.documento, this.documento.activaId)
      return typeof doc === 'string' ? doc : { doc }
    })
  }

  get tieneEstilosActiva(): boolean { return tieneEstilos(this.capaActiva.estilos) }

  // ---- Herramientas y gestos ----
  elegirHerramienta(id: string): void {
    this.confirmarPendiente()
    this.selectorPunta = null
    if (id !== this.herramientaId) this.abandonar()
    this.herramientaId = id
    const grupo = grupoDe(id)
    if (grupo) this.ultimaVariante = { ...this.ultimaVariante, [grupo.id]: id }
    this.reiniciarMarco()
    this.notificar()
  }

  /** Dónde guarda sus opciones una herramienta (las variantes de Texto las comparten). */
  idOpciones(herramientaId = this.herramientaId): string {
    return buscarHerramienta(herramientaId).opcionesDe ?? herramientaId
  }

  opcion<T extends ValorOpcion>(clave: string, herramientaId = this.herramientaId): T {
    return this.opciones[this.idOpciones(herramientaId)][clave] as T
  }

  fijarOpcion(clave: string, valor: ValorOpcion, herramientaId = this.herramientaId): void {
    const id = this.idOpciones(herramientaId)
    this.opciones = { ...this.opciones, [id]: { ...this.opciones[id], [clave]: valor } }
    if (herramientaId === 'recortar' && this.herramientaId === 'recortar' && clave !== 'eliminar') this.aplicarProporcion()
    this.notificar()
  }

  /** Como en Photoshop, elegir una proporción da forma al marco al momento. */
  private aplicarProporcion(): void {
    const m = this.marcoRecorte
    const razon = razonDeRecorte(this)
    if (!m || !razon) return
    if (!this.anguloRecorte) return this.reiniciarMarco()
    // Girado: se ajusta dentro del marco actual para no perder el giro.
    const r = marcoConProporcion(m.ancho, m.alto, razon)
    this.marcoRecorte = { ...r, x: m.x + r.x, y: m.y + r.y }
    this.repintarVista()
  }

  fijarColor(cual: 'primario' | 'secundario', color: string): void {
    this[cual] = color
    if (cual === 'primario' && this.edicionTexto) this.edicionTexto = { ...this.edicionTexto, color }
    this.notificar()
  }

  get motivos(): readonly Motivo[] { return [...motivosGenerados(), ...this.motivosPropios] }

  motivo(id: string): Motivo {
    return this.motivos.find((m) => m.id === id) ?? this.motivos[0]
  }

  /** Guarda como motivo lo visible dentro del rectángulo de la selección. */
  definirMotivo(): void {
    this.confirmarPendiente()
    const doc = this.documento
    if (!doc.seleccion) return this.avisar('Selecciona la zona que quieres usar como motivo.')
    const r = limites(doc.seleccion)
    if (r.ancho > LADO_MOTIVO || r.alto > LADO_MOTIVO) return this.avisar(`El motivo puede medir como máximo ${LADO_MOTIVO} × ${LADO_MOTIVO} px.`)
    if (this.motivosPropios.length >= MAX_MOTIVOS) return this.avisar(`Solo se guardan ${MAX_MOTIVOS} motivos propios.`)
    const lienzo = crearLienzo(r.ancho, r.alto)
    contexto(lienzo).drawImage(aplanar(doc), r.x, r.y, r.ancho, r.alto, 0, 0, r.ancho, r.alto)
    const n = 1 + Math.max(0, ...this.motivosPropios.map((m) => Number(m.id.slice(7))))
    const motivo = { id: `propio-${n}`, nombre: `Motivo ${n}`, lienzo }
    this.motivosPropios = [...this.motivosPropios, motivo]
    for (const id of ['tampon-motivo', 'cubo']) this.opciones = { ...this.opciones, [id]: { ...this.opciones[id], motivo: motivo.id } }
    const guardado = typeof localStorage !== 'undefined' && guardarMotivos(this.motivosPropios, localStorage)
    this.avisar(`«${motivo.nombre}» definido${guardado ? '' : ' (no se pudo guardar para la próxima vez)'}.`)
  }

  abrirSelectorColor(cual: 'primario' | 'secundario'): void {
    this.selectorColor = { cual, antes: this[cual] }
    this.notificar()
  }

  cerrarSelectorColor(aceptar: boolean): void {
    const s = this.selectorColor
    if (!s) return
    this.selectorColor = null
    if (!aceptar) this.fijarColor(s.cual, s.antes)
    else if (this[s.cual] !== s.antes) this.usarColor(this[s.cual])
    this.notificar()
  }

  fijarMuestrasColor(muestras: readonly string[]): void {
    this.muestrasColor = muestras.slice(-60)
    guardarMuestras(this.muestrasColor)
    this.notificar()
  }

  fijarDegradado(d: Degradado): void {
    this.degradado = d
    this.notificar()
  }

  /** Apunta el color primario como usado. */
  usarColor(color = this.primario): void {
    if (this.recientes[0] === color) return
    this.recientes = [color, ...this.recientes.filter((c) => c !== color)].slice(0, 16)
  }

  abrirSelectorPunta(sitio: Punto | null): void {
    this.selectorPunta = sitio
    this.notificar()
  }

  /** Aplica un preajuste de punta a la herramienta actual. */
  elegirPunta(id: string): void {
    const a = preajuste(id)
    const herramienta = this.herramientaId
    const antes = this.opciones[herramienta]
    this.opciones = { ...this.opciones, [herramienta]: {
      ...antes, punta: a.id, espaciado: a.espaciado, angulo: a.angulo, redondez: a.redondez, dispersion: a.dispersion,
      ...('dureza' in antes && { dureza: a.dureza }),
    } }
    this.notificar()
  }

  intercambiarColores(): void {
    ;[this.primario, this.secundario] = [this.secundario, this.primario]
    this.notificar()
  }

  iniciarGesto(e: EventoPuntero, herramienta = this.herramienta): void {
    if (this.enGesto) return
    // Un clic en el lienzo mientras se escribe solo confirma el texto (salvo para desplazar).
    if (this.edicionTexto && herramienta.id !== 'mano') return this.confirmarTexto()
    this.confirmarAjuste()
    this.gesto = herramienta
    herramienta.alBajar(this, e)
  }

  moverGesto(e: EventoPuntero): void { this.gesto?.alMover(this, e) }

  terminarGesto(e: EventoPuntero): void {
    const h = this.gesto
    if (!h) return
    this.gesto = null
    h.alSubir(this, e)
    this.notificar()
  }

  cancelarGesto(): void {
    const h = this.gesto
    if (!h) return
    this.gesto = null
    h.alCancelar(this)
    if (!this.transformacion) this.descartarPrevia()
    this.notificar()
  }

  // ---- Texto ----
  datosTexto(contenido: string, color: string): DatosTexto {
    const o = this.opciones.texto
    const t = this.edicionTexto
    // Los valores por defecto no se escriben: los textos sencillos quedan como antes.
    const n = (clave: string, defecto: number) => (o[clave] !== defecto ? { [clave]: o[clave] as number } : {})
    return {
      contenido, color,
      fuente: o.fuente as string,
      tamano: o.tamano as number,
      negrita: o.negrita as boolean,
      cursiva: o.cursiva as boolean,
      ...(t?.vertical && { vertical: true }),
      ...(o.alineacion !== 'izquierda' && { alineacion: o.alineacion as Alineado }),
      ...n('interlineado', 0), ...n('espaciado', 0), ...n('escalaH', 100),
      ...(o.subrayado === true && { subrayado: true }),
      ...(o.tachado === true && { tachado: true }),
      ...(t?.caja && { caja: t.caja }),
    }
  }

  /** Edita el texto que haya bajo el punto o empieza uno nuevo. */
  abrirTexto(p: Punto, nuevo: Pick<EdicionTexto, 'vertical' | 'caja' | 'mascara'> = {}): void {
    const doc = this.documento
    const capa = nuevo.mascara || nuevo.caja ? undefined : [...doc.capas].reverse().find((c) =>
      c.texto && visibleEfectiva(doc.capas, c) && p.x >= c.x && p.y >= c.y && p.x < c.x + c.lienzo.width && p.y < c.y + c.lienzo.height)
    if (capa?.texto) {
      const motivo = ops.motivoNoEditable(capa, doc.capas)
      if (motivo) return this.avisar(motivo)
      const t = capa.texto
      this.historial = this.historial.reemplazarPresente({ ...doc, activaId: capa.id })
      this.opciones = { ...this.opciones, texto: {
        fuente: t.fuente, tamano: t.tamano, negrita: t.negrita, cursiva: t.cursiva,
        alineacion: t.alineacion ?? 'izquierda', interlineado: t.interlineado ?? 0, espaciado: t.espaciado ?? 0,
        escalaH: t.escalaH ?? 100, subrayado: !!t.subrayado, tachado: !!t.tachado,
      } }
      const m = margenTexto(t.tamano)
      const d = desdeAncla(t, capa.lienzo.width - m * 2, capa.lienzo.height - m * 2)
      this.edicionTexto = { capaId: capa.id, x: capa.x + m - d.x, y: capa.y + m - d.y, contenido: t.contenido, color: t.color, vertical: t.vertical, caja: t.caja }
      this.previsualizar(ops.actualizarCapa(this.documento, capa.id, { visible: false }))
    } else {
      const tamano = this.opcion<number>('tamano', 'texto')
      // El clic cae en la mitad de la primera línea (o columna).
      const x = nuevo.caja ? p.x : nuevo.vertical ? p.x + tamano * 0.6 : p.x
      const y = nuevo.caja || nuevo.vertical ? p.y : p.y - tamano * 0.6
      this.edicionTexto = { capaId: null, x: Math.round(x), y: Math.round(y), contenido: '', color: this.primario, ...nuevo }
    }
    this.notificar()
  }

  escribirTexto(contenido: string): void {
    if (!this.edicionTexto) return
    this.edicionTexto = { ...this.edicionTexto, contenido }
    this.notificar()
  }

  cancelarTexto(): void {
    if (!this.edicionTexto) return
    this.edicionTexto = null
    this.descartarPrevia()
    this.notificar()
  }

  confirmarTexto(): void {
    const t = this.edicionTexto
    if (!t) return
    const datos = this.datosTexto(t.contenido, t.color)
    this.edicionTexto = null
    this.previa = null
    const doc = this.documento
    const vacio = t.contenido.trim() === ''
    if (vacio) {
      if (t.capaId && doc.capas.length > 1) return this.confirmar('Borrar texto', ops.borrarCapa(doc, t.capaId))
      this.invalidar()
      return this.notificar()
    }
    const anterior = doc.capas.find((c) => c.id === t.capaId)
    if (anterior?.texto && JSON.stringify(anterior.texto) === JSON.stringify(datos)) {
      this.invalidar()
      return this.notificar()
    }
    const lienzo = dibujarTexto(datos)
    const m = margenTexto(datos.tamano)
    const d = desdeAncla(datos, lienzo.width - m * 2, lienzo.height - m * 2)
    const x = Math.round(t.x + d.x - m), y = Math.round(t.y + d.y - m)
    if (t.mascara) return this.seleccionarForma(lienzo, x, y, t.mascara)
    const comun = { lienzo, texto: datos, x, y }
    if (anterior) {
      const nombre = anterior.texto
        ? nombreTrasEditar(anterior.nombre, anterior.texto.contenido, t.contenido)
        : anterior.nombre
      this.confirmar('Editar texto', ops.actualizarCapa(doc, anterior.id, { ...comun, nombre }))
    } else {
      this.confirmar('Añadir texto', this.insertar(doc, ops.crearCapa({ nombre: nombreDeTexto(t.contenido), ...comun })))
    }
  }

  /** La opacidad del lienzo colocado en (x, y) pasa a ser una selección. */
  private seleccionarForma(forma: HTMLCanvasElement, x: number, y: number, modo: ModoSeleccion): void {
    const { ancho, alto, seleccion } = this.documento
    const l = crearLienzo(ancho, alto)
    const g = contexto(l, true)
    g.drawImage(forma, x, y)
    const d = g.getImageData(0, 0, ancho, alto).data
    const datos = new Uint8Array(ancho * alto)
    for (let i = 0; i < datos.length; i++) datos[i] = d[i * 4 + 3]
    this.invalidar()
    this.fijarSeleccion(combinar(seleccion ?? null, crearSeleccion(ancho, alto, datos), modo), 'Máscara de texto')
    this.notificar()
  }

  /** Familias instaladas, si la persona dio permiso. */
  async cargarFuentesDelSistema(): Promise<void> {
    const consultar = (window as unknown as { queryLocalFonts?: () => Promise<{ family: string }[]> }).queryLocalFonts
    if (!consultar) return this.avisar('Este navegador no permite leer las fuentes del sistema.')
    try {
      const familias = [...new Set((await consultar.call(window)).map((f) => f.family))].sort()
      if (!familias.length) return this.avisar('No se concedió acceso a las fuentes del sistema.')
      this.fuentesSistema = familias
      this.avisar(`${familias.length} familias del sistema añadidas.`)
    } catch {
      this.avisar('No se concedió acceso a las fuentes del sistema.')
    }
  }

  // ---- Vista ----
  fijarVista(vista: Vista): void {
    this.vistaTocada = true
    this.vista = vista
    this.notificar()
  }

  /** La vista vuelve a estar derecha. */
  enderezarVista(): void {
    this.fijarVista(conAngulo(this.vista, 0, { x: this.tamanoVista.ancho / 2, y: this.tamanoVista.alto / 2 }))
  }

  alternarReglas(): void {
    this.reglas = !this.reglas
    this.notificar()
  }

  alternarAjuste(): void {
    this.ajusteMagnetico = !this.ajusteMagnetico
    this.notificar()
  }

  alternarPaneles(): void {
    this.panelesOcultos = !this.panelesOcultos
    this.notificar()
  }

  zoom(escala: number, centro: Punto = { x: this.tamanoVista.ancho / 2, y: this.tamanoVista.alto / 2 }): void {
    this.vistaTocada = true
    this.vista = zoomEnPunto(this.vista, escala, centro)
    this.notificar()
  }

  desplazar(dx: number, dy: number): void {
    this.vistaTocada = true
    this.vista = { ...this.vista, x: this.vista.x + dx, y: this.vista.y + dy }
    this.repintarVista()
    if (this.edicionTexto) this.notificar()
  }

  ajustarAVentana(): void {
    this.vistaTocada = false
    this.vista = ajustarVista(this.vista, this.documento, this.tamanoVista)
    this.notificar()
  }

  /** Al cambiar el tamaño del área del lienzo, conserva centrado lo que se veía. */
  redimensionarVista(ancho: number, alto: number): void {
    const antes = this.tamanoVista
    this.tamanoVista = { ancho, alto }
    if (!this.vistaTocada) return this.ajustarAVentana()
    this.vista = mantenerCentro(this.vista, antes, this.tamanoVista)
    this.notificar()
  }

  alternarCuadricula(): void {
    this.cuadricula = !this.cuadricula
    this.notificar()
  }

  fijarPasoCuadricula(paso: number): void {
    if (!Number.isFinite(paso)) return
    this.pasoCuadricula = Math.min(1024, Math.max(2, Math.round(paso)))
    this.notificar()
  }

  // ---- Diálogos y avisos ----
  fijarProgreso(texto: string | null): void {
    this.progreso = texto
    this.notificar()
  }

  abrirDialogo(dialogo: Dialogo | null): void {
    if (dialogo) this.confirmarPendiente()
    this.dialogo = dialogo
    this.notificar()
  }

  /** Pide confirmación solo si se perderían cambios. */
  siSePuedeDescartar(accion: () => void): void {
    this.confirmarPendiente()
    if (!this.hayCambios) return accion()
    this.abrirDialogo({
      tipo: 'confirmar',
      titulo: 'Hay cambios sin guardar',
      mensaje: 'Si continúas, se perderán los cambios del lienzo actual.',
      aceptar: 'Descartar cambios',
      alAceptar: accion,
    })
  }

  avisar(texto: string): void {
    this.aviso = { id: ++this.idAviso, texto }
    this.notificar()
  }

  cerrarAviso(): void {
    this.aviso = null
    this.notificar()
  }
}

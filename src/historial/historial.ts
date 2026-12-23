export interface Paso<T> {
  readonly id: number
  readonly etiqueta: string
  readonly estado: T
}

export interface OpcionesHistorial<T> {
  maxPasos?: number
  presupuestoBytes?: number
  /** Recursos pesados de un estado; cada objeto distinto se cuenta una sola vez. */
  recursos?: (estado: T) => Iterable<readonly [object, number]>
}

/** Historial inmutable: cada operación devuelve uno nuevo. */
export class Historial<T> {
  private constructor(
    readonly pasos: readonly Paso<T>[],
    readonly indice: number,
    private readonly opciones: Required<OpcionesHistorial<T>>,
    private readonly siguienteId: number,
  ) {}

  static crear<T>(estado: T, etiqueta: string, opciones: OpcionesHistorial<T> = {}): Historial<T> {
    const completas = { maxPasos: 100, presupuestoBytes: Infinity, recursos: () => [], ...opciones }
    return new Historial([{ id: 0, etiqueta, estado }], 0, completas, 1)
  }

  get presente(): T { return this.pasos[this.indice].estado }
  get idPresente(): number { return this.pasos[this.indice].id }
  get puedeDeshacer(): boolean { return this.indice > 0 }
  get puedeRehacer(): boolean { return this.indice < this.pasos.length - 1 }

  get bytes(): number { return this.medir(this.pasos) }

  private medir(pasos: readonly Paso<T>[]): number {
    const vistos = new Set<object>()
    let total = 0
    for (const paso of pasos) {
      for (const [recurso, bytes] of this.opciones.recursos(paso.estado)) {
        if (!vistos.has(recurso)) {
          vistos.add(recurso)
          total += bytes
        }
      }
    }
    return total
  }

  /** Añade un paso, descarta lo que se podía rehacer y recorta los más antiguos. */
  registrar(etiqueta: string, estado: T): Historial<T> {
    let pasos = [...this.pasos.slice(0, this.indice + 1), { id: this.siguienteId, etiqueta, estado }]
    const { maxPasos, presupuestoBytes } = this.opciones
    if (pasos.length > maxPasos) pasos = pasos.slice(pasos.length - maxPasos)
    // El paso actual y el anterior se conservan siempre para poder deshacer.
    while (pasos.length > 2 && this.medir(pasos) > presupuestoBytes) pasos = pasos.slice(1)
    return new Historial(pasos, pasos.length - 1, this.opciones, this.siguienteId + 1)
  }

  /** Cambia el estado actual sin crear un paso (p. ej. al elegir otra capa). */
  reemplazarPresente(estado: T): Historial<T> {
    const pasos = this.pasos.map((p, i) => (i === this.indice ? { ...p, estado } : p))
    return new Historial(pasos, this.indice, this.opciones, this.siguienteId)
  }

  irA(indice: number): Historial<T> {
    const destino = Math.min(this.pasos.length - 1, Math.max(0, indice))
    return destino === this.indice ? this : new Historial(this.pasos, destino, this.opciones, this.siguienteId)
  }

  deshacer(): Historial<T> { return this.irA(this.indice - 1) }
  rehacer(): Historial<T> { return this.irA(this.indice + 1) }
}

// Herramientas que comparten un botón de la barra, como variantes. Con `letra`,
// todas comparten atajo y Mayús+letra las recorre.
export interface Grupo { id: string; nombre: string; herramientas: readonly string[]; letra?: string }

export const GRUPOS: readonly Grupo[] = [
  { id: 'seleccion', nombre: 'Selección por forma', letra: 'M', herramientas: ['sel-rect', 'sel-elipse', 'sel-fila', 'sel-columna'] },
  { id: 'lazo', nombre: 'Lazo', letra: 'L', herramientas: ['lazo', 'lazo-poligonal', 'lazo-magnetico'] },
  { id: 'color', nombre: 'Selección por color', letra: 'W', herramientas: ['rapida', 'varita'] },
  { id: 'recorte', nombre: 'Recorte', letra: 'C', herramientas: ['recortar', 'recorte-perspectiva'] },
  { id: 'medir', nombre: 'Cuentagotas y medidas', letra: 'I', herramientas: ['cuentagotas', 'muestra-color', 'regla'] },
  { id: 'corrector', nombre: 'Correctores', letra: 'J', herramientas: ['corrector-puntual', 'corrector', 'parche', 'ojos-rojos'] },
  { id: 'pincel', nombre: 'Pincel', letra: 'B', herramientas: ['pincel', 'lapiz', 'sustitucion-color', 'mezclador'] },
  { id: 'tampon', nombre: 'Tampón', letra: 'S', herramientas: ['tampon', 'tampon-motivo'] },
  { id: 'borrador', nombre: 'Borrador', letra: 'E', herramientas: ['borrador', 'borrador-fondos', 'borrador-magico'] },
  { id: 'relleno', nombre: 'Degradado y cubo', letra: 'G', herramientas: ['degradado', 'cubo'] },
  { id: 'enfoque', nombre: 'Desenfocar, enfocar y dedo', herramientas: ['desenfocar', 'enfocar', 'dedo'] },
  { id: 'retoque', nombre: 'Aclarar, oscurecer y esponja', letra: 'O', herramientas: ['sobreexponer', 'subexponer', 'esponja'] },
  { id: 'texto', nombre: 'Texto', letra: 'T', herramientas: ['texto', 'texto-vertical', 'mascara-texto', 'mascara-texto-vertical'] },
  { id: 'pluma', nombre: 'Pluma', letra: 'P', herramientas: ['pluma', 'pluma-libre', 'pluma-curvatura', 'anadir-ancla', 'eliminar-ancla', 'convertir-ancla'] },
  { id: 'trazados', nombre: 'Selección de trazados', letra: 'A', herramientas: ['seleccion-trazado', 'seleccion-directa'] },
  { id: 'formas', nombre: 'Formas', letra: 'U', herramientas: ['rectangulo', 'elipse', 'triangulo', 'poligono', 'linea', 'forma-personalizada'] },
  { id: 'vista', nombre: 'Mano y rotar vista', herramientas: ['mano', 'rotar-vista'] },
]

export const grupoDe = (id: string): Grupo | undefined => GRUPOS.find((g) => g.herramientas.includes(id))

import { describe, expect, it } from 'vitest'
import { construirDocumento, serializarProyecto, validarProyecto, ErrorProyecto, type ImagenPng } from './proyecto.ts'
import { crearCapa, crearGrupo } from '../capas/operaciones.ts'
import { ajusteNuevo } from '../capas/ajustes.ts'
import { ESTILOS_INICIALES } from '../capas/estilos.ts'
import { MAX_PROFUNDIDAD } from '../capas/arbol.ts'
import ejemploV1 from './ejemplos/proyecto-v1.json?raw'
import ejemploV2 from './ejemplos/proyecto-v2.json?raw'
import ejemploV3 from './ejemplos/proyecto-v3.json?raw'
import ejemploV4 from './ejemplos/proyecto-v4.json?raw'
import ejemploV5 from './ejemplos/proyecto-v5.json?raw'
import type { Documento } from '../nucleo/tipos.ts'

/** Cabecera PNG mínima con las medidas dadas (suficiente para la validación). */
function png(ancho: number, alto: number): string {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(b.buffer).setUint32(16, ancho)
  new DataView(b.buffer).setUint32(20, alto)
  return `data:image/png;base64,${btoa(String.fromCharCode(...b))}`
}
const lienzo = (width: number, height: number) => ({ width, height }) as HTMLCanvasElement

function documento(): Documento {
  const fondo = crearCapa({ nombre: 'Fondo', lienzo: lienzo(10, 8), bloqueada: true })
  const texto = crearCapa({
    nombre: 'Texto', lienzo: lienzo(4, 3), x: -2, y: 5, opacidad: 0.35, visible: false, modo: 'soft-light',
    texto: { contenido: 'Hola\nmundo', fuente: 'Arial, sans-serif', tamano: 24, color: '#aa00ff', negrita: true, cursiva: false },
    mascara: { lienzo: lienzo(12, 9), x: -2, y: 0, activa: false, fondo: 255 },
  })
  return { ancho: 10, alto: 8, capas: [fondo, texto], activaId: texto.id }
}
const serializar = () => serializarProyecto(documento(), async (l) => png(l.width, l.height))
const decodificar = async (i: ImagenPng) => lienzo(i.ancho, i.alto)

async function alterado(cambio: (p: any) => void): Promise<string> {
  const p = JSON.parse(await serializar())
  cambio(p)
  return JSON.stringify(p)
}

describe('proyecto', () => {
  it('conserva todos los datos en la ida y vuelta', async () => {
    const original = documento()
    const vuelta = await construirDocumento(validarProyecto(await serializar()), decodificar)
    const sinId = (d: Documento) => d.capas.map(({ id: _, ...c }) => c)
    expect(sinId(vuelta)).toEqual(sinId(original))
    expect(vuelta.activaId).toBe(vuelta.capas[1].id)
    expect([vuelta.ancho, vuelta.alto]).toEqual([10, 8])
  })

  it.each([
    ['texto que no es JSON', '{"formato":', /no es JSON/],
    ['otro JSON', '{"a":1}', /no es un proyecto de LarpToshop/],
    ['un array', '[]', /dañado/],
    ['nulo', 'null', /dañado/],
  ])('rechaza %s', (_, texto, mensaje) => {
    expect(() => validarProyecto(texto)).toThrow(mensaje)
  })

  it('avisa de una versión futura', async () => {
    const texto = await alterado((p) => { p.version = 6; p.capas = 'otra cosa' })
    expect(() => validarProyecto(texto)).toThrow(/versión más nueva/)
  })

  it.each([
    'https://ejemplo.com/a.png', 'data:image/svg+xml;base64,AAAA', 'data:text/html,<script>', 'blob:http://x/1',
  ])('no admite la imagen externa o ajena %s', async (url) => {
    const texto = await alterado((p) => { p.capas[0].imagen = url })
    expect(() => validarProyecto(texto)).toThrow(/PNG incrustada/)
    const enMascara = await alterado((p) => { p.capas[1].mascara.imagen = url })
    expect(() => validarProyecto(enMascara)).toThrow(/PNG incrustada/)
  })

  it.each<[string, (p: any) => void]>([
    ['opacidad', (p) => { p.capas[0].opacidad = 2 }],
    ['modo', (p) => { p.capas[0].modo = 'dissolve' }],
    ['modo heredado del prototipo', (p) => { p.capas[0].modo = 'toString' }],
    ['posición', (p) => { p.capas[0].x = 1.5 }],
    ['medidas', (p) => { p.ancho = 100000 }],
    ['área', (p) => { p.ancho = 8000; p.alto = 8000 }],
    ['sin capas', (p) => { p.capas = [] }],
    ['demasiadas capas', (p) => { p.capas = Array(501).fill(p.capas[0]) }],
    ['capa activa', (p) => { p.activa = 2 }],
    ['visibilidad', (p) => { p.capas[0].visible = 'sí' }],
    ['imagen ausente', (p) => { delete p.capas[0].imagen }],
    ['imagen gigante', (p) => { p.capas[0].imagen = png(16000, 16000) }],
    ['píxeles totales', (p) => { p.capas = Array(100).fill({ ...p.capas[0], imagen: png(4000, 4000) }) }],
    ['base64 roto', (p) => { p.capas[0].imagen = 'data:image/png;base64,' + '!'.repeat(44) }],
    ['no es PNG', (p) => { p.capas[0].imagen = 'data:image/png;base64,' + 'A'.repeat(44) }],
    ['fondo de máscara', (p) => { p.capas[1].mascara.fondo = 128 }],
    ['color de texto', (p) => { p.capas[1].texto.color = 'red' }],
  ])('rechaza valores no válidos: %s', async (_, cambio) => {
    const texto = await alterado(cambio)
    expect(() => validarProyecto(texto)).toThrow(ErrorProyecto)
  })
})

describe('proyecto versión 2', () => {
  function conGrupos(): Documento {
    const uno = lienzo(1, 1)
    const grupo = { ...crearGrupo('G', uno), pasar: false, modo: 'screen' as const, plegado: true }
    const hija = crearCapa({ nombre: 'Hija', lienzo: lienzo(4, 4), padre: grupo.id, estilos: ESTILOS_INICIALES })
    const ajuste = crearCapa({ nombre: 'Niveles', lienzo: uno, tipo: 'ajuste', ajuste: ajusteNuevo('niveles'), padre: grupo.id, opacidad: 0.5 })
    return { ancho: 10, alto: 8, capas: [hija, ajuste, grupo], activaId: ajuste.id }
  }
  const guardar = () => serializarProyecto(conGrupos(), async (l) => png(l.width, l.height))
  const tocar = async (cambio: (p: any) => void) => {
    const p = JSON.parse(await guardar())
    cambio(p)
    return JSON.stringify(p)
  }

  it('conserva grupos, ajustes y estilos en la ida y vuelta', async () => {
    const doc = await construirDocumento(validarProyecto(await guardar()), decodificar)
    const [hija, ajuste, grupo] = doc.capas
    expect([hija.padre, ajuste.padre]).toEqual([grupo.id, grupo.id])
    expect(grupo).toMatchObject({ tipo: 'grupo', pasar: false, modo: 'screen', plegado: true })
    expect(ajuste).toMatchObject({ tipo: 'ajuste', opacidad: 0.5, ajuste: ajusteNuevo('niveles') })
    expect(hija.estilos).toEqual(ESTILOS_INICIALES)
  })

  it.each([
    ['un padre inexistente', (p: any) => { p.capas[0].padre = 9 }, /grupo que no existe/],
    ['un padre que no es grupo', (p: any) => { p.capas[0].padre = 1 }, /grupo que no existe/],
    ['un ciclo', (p: any) => { p.capas[2].padre = 2 }, /ciclo/],
    ['un grupo desordenado', (p: any) => { delete p.capas[1].padre }, /desordenado/],
    ['un ajuste desconocido', (p: any) => { p.capas[1].ajuste.filtro = 'magia' }, /ajuste/],
    ['un estilo fuera de rango', (p: any) => { p.capas[0].estilos.sombra.tamano = 5000 }, /estilos/],
    ['un tipo desconocido', (p: any) => { p.capas[2].tipo = 'carpeta' }, /tipo/],
  ])('rechaza %s', async (_, cambio, mensaje) => {
    const texto = await tocar(cambio)
    expect(() => validarProyecto(texto)).toThrow(mensaje)
  })

  it('rechaza demasiados grupos anidados', async () => {
    const texto = await tocar((p) => {
      const [hija, , grupo] = p.capas
      const n = MAX_PROFUNDIDAD + 1
      p.capas = [{ ...hija, padre: 1 }, ...Array.from({ length: n }, (_, i) => ({ ...grupo, padre: i + 1 < n ? i + 2 : undefined }))]
      p.activa = 0
    })
    expect(() => validarProyecto(texto)).toThrow(/anidados/)
  })

  it('sigue abriendo un archivo de la versión 1', async () => {
    const doc = await construirDocumento(validarProyecto(ejemploV1), decodificar)
    expect([doc.ancho, doc.alto]).toEqual([16, 12])
    expect(doc.capas.map((c) => [c.nombre, c.tipo, c.padre])).toEqual([['Fondo', undefined, undefined], ['Cuadro', undefined, undefined]])
    expect(doc.capas[1]).toMatchObject({ modo: 'multiply', opacidad: 0.5, x: 4, y: 3 })
    expect(doc.capas[1].mascara).toMatchObject({ fondo: 0, activa: true })
  })

  it('abre un archivo de la versión 2, sin selecciones ni guías', async () => {
    const texto = await alterado((p) => { p.version = 2; p.guias = 'se ignora'; p.selecciones = 5 })
    const doc = await construirDocumento(validarProyecto(texto), decodificar)
    expect(doc.capas).toHaveLength(2)
    expect(doc.guias).toBeUndefined()
    expect(doc.selecciones).toBeUndefined()
  })

  it('guarda las selecciones y las guías', async () => {
    const datos = new Uint8Array(80)
    datos.fill(255, 0, 10)
    const doc: Documento = { ...documento(), selecciones: [{ nombre: 'Cielo', seleccion: { ancho: 10, alto: 8, datos } }], guias: [{ eje: 'v', posicion: 4 }] }
    const texto = await serializarProyecto(doc, async (l) => png(l.width, l.height), undefined, (s) => lienzo(s.ancho, s.alto))
    expect(JSON.parse(texto).version).toBe(5)
    const vuelta = await construirDocumento(validarProyecto(texto), decodificar, () => datos)
    expect(vuelta.guias).toEqual(doc.guias)
    expect(vuelta.selecciones?.map((s) => [s.nombre, s.seleccion.datos])).toEqual([['Cielo', datos]])
  })

  it('rechaza guías y selecciones mal formadas', async () => {
    const guia = await alterado((p) => { p.guias = [{ eje: 'z', posicion: 1 }] })
    expect(() => validarProyecto(guia)).toThrow(/guía/)
    const sel = await alterado((p) => { p.selecciones = [{ nombre: 'x', imagen: png(3, 3) }] })
    expect(() => validarProyecto(sel)).toThrow(/no mide/)
  })
})

describe('todas las versiones', () => {
  it.each([['1', ejemploV1, 2], ['2', ejemploV2, 4], ['3', ejemploV3, 4], ['4', ejemploV4, 4]] as const)('abre el ejemplo de la versión %s', (_, texto, capas) => {
    expect(validarProyecto(texto).capas).toHaveLength(capas)
  })

  it('la 3 conserva guías y selecciones; la 4, además, carácter y párrafo', () => {
    expect(validarProyecto(ejemploV3)).toMatchObject({ guias: [{ eje: 'v', posicion: 5 }], selecciones: [{ nombre: 'Todo' }] })
    expect(validarProyecto(ejemploV4).capas[1].texto).toMatchObject({ vertical: true, alineacion: 'justificada', escalaH: 80, caja: { ancho: 10, alto: 8 } })
    // Antes de la 4 esos campos no existen: se ignoran.
    const viejo = JSON.parse(ejemploV4)
    viejo.version = 3
    expect(validarProyecto(JSON.stringify(viejo)).capas[1].texto).not.toHaveProperty('vertical')
  })

  it.each([
    ['alineacion', 'arriba'], ['interlineado', -1], ['espaciado', 5000], ['escalaH', 0], ['subrayado', 'sí'], ['caja', { ancho: 0, alto: 3 }], ['caja', 7],
  ])('rechaza un texto con %s = %j', (clave, valor) => {
    const p = JSON.parse(ejemploV4)
    p.capas[1].texto[clave] = valor
    expect(() => validarProyecto(JSON.stringify(p))).toThrow(/dañado/)
  })
})

describe('proyecto versión 5', () => {
  const vectorial = ((trazado: any, activa = true) => ({ trazado, activa, raster: { lienzo: lienzo(1, 1), x: 0, y: 0, activa: true, fondo: 0 } })) as any
  const abrir = (texto: string) => construirDocumento(validarProyecto(texto), decodificar, (l) => new Uint8Array(l.width * l.height).fill(255), vectorial)

  it('abre el ejemplo con formas, trazados, máscara vectorial y recorte', async () => {
    const d = await abrir(ejemploV5)
    expect(d.capas.map((c) => c.forma?.relleno.tipo)).toEqual([undefined, 'color', 'degradado', 'motivo'])
    expect(d.capas[0].mascaraVectorial?.trazado).toHaveLength(2)
    expect(d.capas[1].recorte).toBe(true)
    expect(d.capas[2].forma?.figura?.tipo).toBe('rectangulo')
    expect(d.trazados?.map((t) => [t.nombre, !!t.enUso])).toEqual([['Trazado 1', false], ['Trazado en uso', true]])
  })

  it('lo conserva al guardar otra vez', async () => {
    const d = await abrir(ejemploV5)
    const texto = await serializarProyecto(d, async (l) => png(l.width, l.height))
    const sinImagen = (t: string) => JSON.parse(t, (k, v) => (k === 'imagen' ? undefined : v))
    expect(sinImagen(texto)).toEqual(sinImagen(ejemploV5))
  })

  it.each<[string, (p: any) => void]>([
    ['ancla', (p) => { p.capas[1].forma.trazado[0].anclas[0].x = null }],
    ['color de relleno', (p) => { p.capas[1].forma.relleno.color = 'red' }],
    ['tipo de relleno', (p) => { p.capas[1].forma.relleno.tipo = 'vídeo' }],
    ['grosor', (p) => { p.capas[1].forma.contorno.grosor = -1 }],
    ['unión', (p) => { p.capas[1].forma.contorno.union = 'x' }],
    ['motivo externo', (p) => { p.capas[3].forma.relleno.imagen = 'https://ejemplo.com/a.png' }],
    ['figura', (p) => { p.capas[2].forma.figura.tipo = 'otra' }],
    ['parada', (p) => { p.capas[2].forma.relleno.degradado.colores[0].pos = 2 }],
    ['máscara vectorial', (p) => { p.capas[0].mascaraVectorial.activa = 'sí' }],
    ['recorte', (p) => { p.capas[1].recorte = 1 }],
    ['trazados', (p) => { p.trazados = {} }],
    ['nombre de trazado', (p) => { p.trazados[0].nombre = 3 }],
    ['forma en un grupo', (p) => { p.capas[1].tipo = 'grupo' }],
  ])('rechaza un dato no válido: %s', (_, cambio) => {
    const p = JSON.parse(ejemploV5)
    cambio(p)
    expect(() => validarProyecto(JSON.stringify(p))).toThrow(ErrorProyecto)
  })

  it('las versiones anteriores ignoran los datos nuevos', async () => {
    const p = JSON.parse(ejemploV5)
    p.version = 4
    const d = await abrir(JSON.stringify(p))
    expect(d.capas.every((c) => !c.forma && !c.recorte && !c.mascaraVectorial)).toBe(true)
    expect(d.trazados).toBeUndefined()
    for (const viejo of [ejemploV1, ejemploV2, ejemploV3, ejemploV4]) await expect(abrir(viejo)).resolves.toBeDefined()
  })
})

import { describe, expect, it } from 'vitest'
import { AJUSTES, ajusteNeutro, ajusteNuevo, aplicarAjuste, leerAjuste, mezclarPorOpacidad } from './ajustes.ts'
import { buscarFiltro } from '../filtros/indice.ts'

const muestra = () => Uint8ClampedArray.from({ length: 64 * 4 }, (_, i) => (i * 37) % 256)

describe('capas de ajuste', () => {
  it.each(AJUSTES)('%s da lo mismo que su filtro y no cambia el alfa', (filtro) => {
    const base = ajusteNuevo(filtro)
    const cambios: Record<string, object> = {
      'brillo-contraste': { brillo: 30, contraste: 20 },
      'tono-saturacion': { tono: 60, saturacion: -30 },
    }
    const ajuste = { filtro, parametros: { ...base.parametros, ...cambios[filtro] } as typeof base.parametros }
    const datos = muestra()
    aplicarAjuste(datos, 8, 8, ajuste)
    const esperado = ajusteNeutro(ajuste) ? muestra() : buscarFiltro(filtro).aplicar(muestra(), 8, 8, ajuste.parametros)
    expect(datos).toEqual(Uint8ClampedArray.from(esperado))
    expect(datos.filter((_, i) => i % 4 === 3)).toEqual(muestra().filter((_, i) => i % 4 === 3))
  })

  it('mezcla según la opacidad y la máscara', () => {
    const antes = Uint8ClampedArray.from([100, 100, 100, 255, 100, 100, 100, 255])
    const despues = Uint8ClampedArray.from([200, 200, 200, 255, 200, 200, 200, 255])
    expect([...mezclarPorOpacidad(antes, despues, 0.5)].slice(0, 4)).toEqual([150, 150, 150, 255])
    const conMascara = mezclarPorOpacidad(antes, despues, 1, Uint8Array.from([0, 255]))
    expect([conMascara[0], conMascara[4]]).toEqual([100, 200])
  })

  it('acepta lo que él mismo crea y rechaza lo que se sale de rango', () => {
    for (const f of AJUSTES) expect(leerAjuste(ajusteNuevo(f))).toEqual(ajusteNuevo(f))
    expect(leerAjuste({ filtro: 'desenfoque', parametros: {} })).toBeNull()
    expect(leerAjuste({ filtro: 'brillo-contraste', parametros: { brillo: 9999, contraste: 0 } })).toBeNull()
    const niveles = ajusteNuevo('niveles')
    const mal = JSON.parse(JSON.stringify(niveles))
    mal.parametros.niveles.rgb.negro = 255
    expect(leerAjuste(mal)).toBeNull()
  })
})

import { BotonColor } from './CampoColor.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { actualizarCapa } from '../capas/operaciones.ts'
import {
  ESTILOS_INICIALES, LIMITES_ESTILO, NOMBRES_ESTILO, type ClaveEstilo, type Estilos, type PosicionTrazo,
} from '../capas/estilos.ts'

const CAMPOS: Record<string, { nombre: string; sufijo: string }> = {
  opacidad: { nombre: 'Opacidad', sufijo: '%' },
  angulo: { nombre: 'Ángulo de la luz', sufijo: '°' },
  distancia: { nombre: 'Distancia', sufijo: 'px' },
  tamano: { nombre: 'Tamaño', sufijo: 'px' },
}

const CLAVES = Object.keys(NOMBRES_ESTILO) as ClaveEstilo[]

/** Estilos de una capa con vista previa en el lienzo; aplicar es un solo paso. */
export function DialogoEstilos({ editor, capaId }: { editor: Editor; capaId: string }) {
  const [original] = useState<Estilos>(() => editor.documento.capas.find((c) => c.id === capaId)?.estilos ?? {})
  const [estilos, setEstilos] = useState<Estilos>(original)
  const [ver, setVer] = useState(true)
  const panel = useRef<HTMLFormElement>(null)

  const conEstilos = (e: Estilos) => actualizarCapa(editor.documento, capaId, { estilos: Object.keys(e).length ? e : undefined })

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input')?.focus()
    return () => editor.descartarPrevia()
  }, [editor])

  useEffect(() => {
    if (ver) editor.previsualizar(conEstilos(estilos))
    else editor.descartarPrevia()
  }, [editor, capaId, estilos, ver])

  const cambiar = (clave: ClaveEstilo, cambios: object) =>
    setEstilos((e) => ({ ...e, [clave]: { ...(e[clave] ?? ESTILOS_INICIALES[clave]), ...cambios } }))

  const cancelar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    if (JSON.stringify(estilos) !== JSON.stringify(original)) editor.confirmar('Estilos de capa', conEstilos(estilos))
    editor.abrirDialogo(null)
  }

  return (
    <form
      ref={panel}
      className="panel-filtro"
      role="dialog"
      aria-label="Estilos de capa"
      onSubmit={aplicar}
      noValidate
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelar()
        } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault()
          e.currentTarget.requestSubmit()
        }
      }}
    >
      <h2>Estilos de capa</h2>
      <fieldset>
        {CLAVES.map((clave) => {
          const valor = estilos[clave]
          const nombre = NOMBRES_ESTILO[clave]
          return (
            <div className="seccion-estilo" key={clave}>
              <label className="opcion">
                <input type="checkbox" checked={!!valor?.activo} onChange={(e) => cambiar(clave, { activo: e.target.checked })} />
                {nombre}
              </label>
              {valor?.activo && (
                <>
                  <BotonColor color={valor.color} etiqueta="Color" alCambiar={(color) => cambiar(clave, { color })} />
                  {Object.entries(LIMITES_ESTILO[clave]).map(([campo, [min, max]]) => {
                    const n = (valor as unknown as Record<string, number>)[campo]
                    const fijar = (texto: string) => {
                      const v = Number(texto)
                      if (texto !== '' && Number.isFinite(v)) cambiar(clave, { [campo]: Math.min(max, Math.max(min, Math.round(v))) })
                    }
                    const { nombre: etiqueta, sufijo } = CAMPOS[campo]
                    return (
                      <div className="parametro" key={campo}>
                        <span>{etiqueta} ({sufijo})</span>
                        <input type="range" min={min} max={max} value={n} aria-label={`${nombre}: ${etiqueta}`} onChange={(e) => fijar(e.target.value)} />
                        <input type="number" min={min} max={max} value={n} aria-label={`${nombre}: ${etiqueta}, valor`} onChange={(e) => fijar(e.target.value)} />
                      </div>
                    )
                  })}
                  {clave === 'trazo' && (
                    <label className="opcion">
                      Posición
                      <select value={(valor as { posicion: PosicionTrazo }).posicion} onChange={(e) => cambiar(clave, { posicion: e.target.value })}>
                        <option value="exterior">Exterior</option>
                        <option value="interior">Interior</option>
                        <option value="centro">Centro</option>
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
          )
        })}
        <label className="opcion">
          <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
          Vista previa
        </label>
        <p className="nota">Los estilos nacen de la forma visible de la capa (con su máscara). La opacidad y el modo de la capa afectan también a ellos.</p>
      </fieldset>
      <div className="botones">
        <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
        <button type="submit" className="boton-principal">Aplicar</button>
      </div>
    </form>
  )
}

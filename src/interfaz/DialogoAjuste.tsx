import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { nombreDeAjuste, type Ajuste } from '../capas/ajustes.ts'
import { aplanar } from '../capas/composicion.ts'
import { buscarFiltro } from '../filtros/indice.ts'
import { valoresIniciales, type Parametros } from '../filtros/tipos.ts'
import { histograma, type Histograma } from '../filtros/proceso.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { Control } from './DialogoFiltro.tsx'

/** Histograma de lo que hay debajo del ajuste, sobre una copia reducida. */
function histogramaDebajo(editor: Editor, capaId: string): Histograma {
  const doc = editor.visible
  const i = doc.capas.findIndex((c) => c.id === capaId)
  const entero = aplanar({ ...doc, capas: doc.capas.slice(0, i) })
  const f = Math.min(1, Math.sqrt(1_000_000 / (doc.ancho * doc.alto)))
  const l = crearLienzo(doc.ancho * f, doc.alto * f)
  const g = contexto(l, true)
  g.drawImage(entero, 0, 0, l.width, l.height)
  return histograma(g.getImageData(0, 0, l.width, l.height).data)
}

/** Parámetros de una capa de ajuste, nueva o existente, con vista previa en el lienzo. */
export function DialogoAjuste({ editor, filtroId, capaId }: { editor: Editor; filtroId: string; capaId: string | null }) {
  const filtro = buscarFiltro(filtroId)
  const [original] = useState<Ajuste | undefined>(() => editor.documento.capas.find((c) => c.id === capaId)?.ajuste)
  const [parametros, setParametros] = useState<Parametros>(() => original?.parametros ?? valoresIniciales(filtro))
  const [plantilla] = useState(() => editor.plantillaDeAjuste({ filtro: filtroId, parametros }))
  const [ver, setVer] = useState(true)
  const [cuentas, setCuentas] = useState<Histograma | null>(null)
  const panel = useRef<HTMLFormElement>(null)
  const conHistograma = filtro.parametros.some((d) => d.tipo !== 'numero')

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('input, select, [tabindex="0"]')?.focus()
    return () => editor.descartarPrevia()
  }, [editor])

  useEffect(() => {
    if (ver) editor.previsualizar(editor.conAjuste({ filtro: filtroId, parametros }, capaId, plantilla))
    else editor.descartarPrevia()
  }, [editor, filtroId, capaId, plantilla, parametros, ver])

  useEffect(() => {
    if (conHistograma) setCuentas(histogramaDebajo(editor, capaId ?? plantilla.id))
    // Lo de debajo no cambia mientras el panel está abierto.
  }, [editor, capaId, plantilla, conHistograma])

  const cancelar = () => editor.abrirDialogo(null)

  function aplicar(e: FormEvent) {
    e.preventDefault()
    const sinCambios = capaId && JSON.stringify(original?.parametros) === JSON.stringify(parametros)
    if (!sinCambios) {
      const doc = editor.conAjuste({ filtro: filtroId, parametros }, capaId, plantilla)
      editor.confirmar(capaId ? `Editar ${nombreDeAjuste(filtroId)}` : 'Nueva capa de ajuste', doc)
    }
    editor.abrirDialogo(null)
  }

  return (
    <form
      ref={panel}
      className="panel-filtro"
      role="dialog"
      aria-label={`Capa de ajuste: ${filtro.nombre}`}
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
      <h2>Ajuste: {filtro.nombre}</h2>
      <fieldset>
        {filtro.parametros.map((def) => (
          <Control
            key={def.clave}
            def={def}
            valor={parametros[def.clave]}
            histograma={cuentas}
            alCambiar={(v) => setParametros((p) => ({ ...p, [def.clave]: v }))}
          />
        ))}
        <label className="opcion">
          <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
          Vista previa
        </label>
        <p className="nota">No modifica los píxeles. Doble clic en su miniatura para volver a editarlo.</p>
      </fieldset>
      <div className="botones">
        <button type="button" className="boton" onClick={() => setParametros(valoresIniciales(filtro))}>Restablecer</button>
        <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
        <button type="submit" className="boton-principal">Aplicar</button>
      </div>
    </form>
  )
}

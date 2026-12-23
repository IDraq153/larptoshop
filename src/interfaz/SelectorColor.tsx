import { useEffect } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { CampoColor } from './CampoColor.tsx'

/** Panel no modal junto a la barra: el lienzo queda libre para el cuentagotas. */
export function SelectorColor({ editor }: { editor: Editor }) {
  const { cual, antes } = editor.selectorColor!
  const color = editor[cual]

  useEffect(() => {
    document.querySelector<HTMLElement>('.selector-color .campo-sb')?.focus()
  }, [cual])

  return (
    <div
      className="selector-color" role="dialog" aria-label={`Selector del color ${cual}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          editor.cerrarSelectorColor(false)
        } else if (e.key === 'Enter' && e.target instanceof HTMLElement && !e.target.matches('button, input')) editor.cerrarSelectorColor(true)
      }}
    >
      <h2>Color {cual === 'primario' ? 'frontal' : 'de fondo'}</h2>
      <CampoColor color={color} alCambiar={(c) => editor.fijarColor(cual, c)} />
      <div className="comparar" aria-hidden="true">
        <span style={{ background: color }} title="Nuevo" />
        <span style={{ background: antes }} title="Anterior" />
      </div>
      {editor.recientes.length > 0 && (
        <div className="rejilla-muestras" role="group" aria-label="Colores recientes">
          {editor.recientes.map((c) => (
            <button key={c} style={{ background: c }} aria-label={`Color reciente ${c}`} title={c} onClick={() => editor.fijarColor(cual, c)} />
          ))}
        </div>
      )}
      <p className="nota">Haz clic en la imagen para tomar un color.</p>
      <div className="botones">
        <button className="boton" onClick={() => editor.cerrarSelectorColor(false)}>Cancelar</button>
        <button className="boton-principal" onClick={() => editor.cerrarSelectorColor(true)}>Aceptar</button>
      </div>
    </div>
  )
}

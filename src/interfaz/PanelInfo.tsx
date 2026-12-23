// Información: valores de los puntos de muestra y de la regla. Solo aparece si los hay.
import { useState } from 'react'
import type { Editor } from '../nucleo/editor.ts'
import { colorEn, medir } from '../herramientas/cuentagotas.ts'
import { rgbAHex } from '../nucleo/color.ts'
import { CabeceraPanel } from './CabeceraPanel.tsx'

export function PanelInfo({ editor }: { editor: Editor }) {
  const [abierto, setAbierto] = useState(true)
  const m = editor.regla && medir(editor.regla.a, editor.regla.b)
  if (!editor.muestras.length && !m) return null
  return (
    <section className={`panel-info${abierto ? '' : ' plegado'}`} aria-label="Información">
      <CabeceraPanel titulo="Información" plegado={!abierto} alPulsar={() => setAbierto(!abierto)} />
      {abierto && (
        <ul>
          {editor.muestras.map((p, i) => {
            const c = colorEn(editor.visible, p, Number(editor.opcion<string>('muestra', 'cuentagotas')))
            return (
              <li key={i}>
                <span className="muestra-info" style={{ background: c?.[3] ? rgbAHex(c[0], c[1], c[2]) : 'transparent' }} />
                <span>#{i + 1} R {c?.[0] ?? '–'} G {c?.[1] ?? '–'} B {c?.[2] ?? '–'} A {c?.[3] ?? '–'}</span>
                <span className="sufijo">x {Math.floor(p.x)}, y {Math.floor(p.y)}</span>
              </li>
            )
          })}
          {m && <li><span>D {m.distancia.toFixed(1)} px · {m.angulo.toFixed(1)}°</span></li>}
        </ul>
      )}
    </section>
  )
}

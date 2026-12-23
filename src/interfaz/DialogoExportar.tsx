// Exportación de la imagen; se descarga al abrirla (con el generador de PSD).
import { useState, type FormEvent } from 'react'
import { descargar, FORMATOS, generarImagen, nombreDeArchivo, nombreLimpio, type Formato } from '../archivo/exportar.ts'
import { avisosPsd, generarPsd } from '../archivo/psd.ts'
import { enSegundoPlano } from '../archivo/progreso.ts'
import type { Editor } from '../nucleo/editor.ts'
import { Ventana } from './Ventana.tsx'

export function Exportar({ editor }: { editor: Editor }) {
  const [nombre, setNombre] = useState(editor.nombreArchivo)
  const [formato, setFormato] = useState<Formato | 'psd'>('png')
  const [calidad, setCalidad] = useState(92)
  const cerrar = () => editor.abrirDialogo(null)

  const archivo = formato === 'psd' ? `${nombreLimpio(nombre)}.psd` : nombreDeArchivo(nombre, formato)

  function exportar(e: FormEvent) {
    e.preventDefault()
    if (editor.progreso !== null) return editor.avisar('Espera: todavía se está guardando o exportando.')
    const doc = editor.documento
    cerrar()
    void enSegundoPlano(editor, 'Exportando…', async () => {
      const blob = formato === 'psd' ? await generarPsd(doc) : await generarImagen(doc, formato, calidad / 100)
      descargar(blob, archivo)
      editor.nombreArchivo = nombre
      editor.avisar(`Exportado como ${archivo}.`)
    }, 'No se pudo exportar.')
  }

  return (
    <Ventana titulo="Exportar imagen" alCerrar={cerrar}>
      <form onSubmit={exportar}>
        <label>Nombre del archivo<input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} /></label>
        <label>
          Formato
          <select value={formato} onChange={(e) => setFormato(e.target.value as Formato | 'psd')}>
            {Object.entries(FORMATOS).map(([clave, f]) => <option key={clave} value={clave}>{f.nombre}</option>)}
            <option value="psd">PSD (con capas)</option>
          </select>
        </label>
        {formato !== 'psd' && FORMATOS[formato].conCalidad && (
          <label>
            Calidad: {calidad} %
            <input type="range" min={10} max={100} value={calidad} onChange={(e) => setCalidad(Number(e.target.value))} />
          </label>
        )}
        {formato === 'jpg' && <p className="nota">JPG no admite transparencia: las zonas transparentes saldrán en blanco.</p>}
        {formato === 'psd' && (
          <>
            <p className="nota">Conserva capas, grupos, posición, opacidad, visibilidad, bloqueo, modos de fusión, máscaras y estilos.</p>
            {avisosPsd(editor.documento).map((aviso) => <p key={aviso} className="nota aviso-psd">{aviso}</p>)}
          </>
        )}
        <p className="nota">
          Se exportará como {archivo}{formato === 'psd' ? '.' : ', sin capas.'} Exportar no guarda el proyecto: usa Archivo &gt; Guardar proyecto.
        </p>
        <div className="botones">
          <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="boton-principal" disabled={editor.progreso !== null}>Exportar</button>
        </div>
      </form>
    </Ventana>
  )
}

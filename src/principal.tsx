import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './interfaz/estilos.css'
import { Editor } from './nucleo/editor.ts'
import { cargarMotivos } from './nucleo/motivos.ts'
import { App } from './interfaz/App.tsx'

const editor = new Editor()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App editor={editor} />
  </StrictMode>,
)

// Los motivos definidos en sesiones anteriores.
void cargarMotivos(localStorage).then((motivos) => {
  if (!motivos.length) return
  editor.motivosPropios = motivos
  editor.notificar()
})

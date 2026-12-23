import type { Editor } from '../nucleo/editor.ts'

/** Deja que el navegador pinte el aviso antes de empezar el trabajo pesado. */
const unFotograma = () => new Promise<void>((ok) => {
  requestAnimationFrame(() => setTimeout(ok))
  // En una pestaña oculta no hay fotogramas.
  setTimeout(ok, 100)
})

/** Guardar y exportar de uno en uno, con aviso de progreso y de éxito o error. */
export async function enSegundoPlano(
  editor: Editor, inicio: string, tarea: () => Promise<void>, fallo: string,
): Promise<void> {
  if (editor.progreso !== null) return editor.avisar('Espera: todavía se está guardando o exportando.')
  if (editor.aviso) editor.cerrarAviso()
  editor.fijarProgreso(inicio)
  try {
    await unFotograma()
    await tarea()
  } catch (e) {
    editor.avisar(e instanceof Error ? e.message : fallo)
  } finally {
    editor.fijarProgreso(null)
  }
}

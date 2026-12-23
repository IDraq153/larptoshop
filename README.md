# LarpToshop

Editor de imágenes de código abierto que funciona por completo en el navegador. No hay servidor: tus imágenes no salen de tu equipo. Interfaz plana, oscura y en español, con la disposición de un editor clásico: menús y opciones arriba, herramientas a la izquierda y paneles plegables de Capas, Trazados e Historial a la derecha.

Hecho con React, TypeScript, Vite y Canvas 2D. Licencia MIT.

## Uso

```bash
npm install
npm run dev      # servidor de desarrollo
npm test         # pruebas con Vitest
npm run build    # comprueba tipos y compila en dist/
npm run preview  # sirve la versión compilada
```

Requiere Node 22 o posterior.

- **Abrir:** Archivo > Abrir, o arrastra un PNG, JPG, WEBP o un proyecto `.json` a la ventana. Límites de imagen: 8192 px por lado, 40 megapíxeles y 100 MB.
- **Guardar:** Ctrl+S descarga el proyecto `.json` con todas las capas. Solo guardar el proyecto quita el aviso de «Cambios sin guardar»; exportar no.
- **Pegar:** Ctrl+V añade la imagen del portapapeles como capa nueva.
- **Exportar:** botón Exportar. Elige nombre, formato y calidad (JPG y WEBP). JPG se aplana sobre blanco. PNG, JPG y WEBP salen aplanados; PSD conserva las capas.
- **Capas:** arrastra para ordenarlas o meterlas en grupos, doble clic (o F2) para renombrarlas. Una capa bloqueada u oculta no se puede pintar, borrar ni mover.
- **Texto** (T): clic para texto de punto, arrastra para párrafo; vuelve a hacer clic sobre un texto para editarlo. Si pintas, borras o rellenas sus píxeles, se convierte en píxeles (pintar en su máscara no).
- **Formas** (U) y **Pluma** (P): capas vectoriales que se pueden volver a editar, o trazados.

### Herramientas y variantes

Las herramientas parecidas comparten un botón (triángulo en la esquina) y una letra, como en Photoshop: el botón recuerda la última usada, **Mayús+letra** recorre las variantes, y el menú se abre con clic largo, clic derecho o, con el teclado, Flecha derecha.

| Botón | Variantes | Letra |
| --- | --- | --- |
| Mover | | V |
| Selección por forma | rectangular, elíptica, fila única, columna única | M |
| Lazo | libre, poligonal, magnético | L |
| Selección por color | selección rápida, varita mágica | W |
| Recorte | recortar, recorte con perspectiva | C |
| Medidas | cuentagotas, muestra de color, regla | I |
| Correctores | corrector puntual, corrector, parche, ojos rojos | J |
| Pintura | pincel, lápiz, sustitución de color, pincel mezclador | B |
| Tampón | de clonar, de motivo | S |
| Pincel de historia | | Y |
| Borradores | borrador, de fondos, mágico | E |
| Degradado y cubo | degradado, cubo de pintura | G |
| Desenfocar, enfocar y dedo | | sin letra |
| Aclarar y oscurecer | sobreexponer, subexponer, esponja | O |
| Texto | horizontal, vertical, máscara horizontal, máscara vertical | T |
| Pluma | pluma, forma libre, curvatura, añadir punto, eliminar punto, convertir punto | P |
| Selección de trazados | selección de trazado, selección directa | A |
| Formas | rectángulo, elipse, triángulo, polígono, línea, forma personalizada | U |
| Mano y rotar vista | | H / R |
| Zoom | | Z |

**Temporales:** Espacio es la mano; Ctrl+Espacio acerca y Alt+Ctrl+Espacio aleja; Ctrl mantenido es Mover (salvo en recorte, transformación, texto, vista, pluma y selección de trazados o con un lazo a medias); Alt con las herramientas de pintura, el degradado o el cubo es el cuentagotas.

La barra de opciones no se desplaza ni cambia de alto: lo que no cabe pasa al botón **Más opciones** (tres puntos), un panel accesible con el teclado que se cierra con Esc.

### Pluma y trazados

- **Pluma** (P): clic pone una esquina y arrastrar, una curva; clic en el primer punto cierra. **Alt** rompe los tiradores, **Mayús** limita a 45°, **Ctrl** pasa a selección directa mientras se mantiene, **Retroceso** quita el último punto e **Intro** o **Esc** terminan. Un clic en el extremo de un trazado abierto lo continúa. Con «Añadir/eliminar automático», clic en un segmento añade un punto y clic en un punto lo quita. «Vista previa elástica» enseña el siguiente segmento.
- **Forma libre:** el trazo a mano alzada se ajusta a curvas (opción «Ajuste de curva», 1 a 10 px). **Curvatura:** la curva pasa sola por los puntos; doble clic hace esquina.
- **Selección de trazado** (A) mueve el trazado entero; **Selección directa** mueve puntos, tiradores y segmentos (Mayús o un marco para varios, flechas, Supr).
- **Panel Trazados** (plegado al empezar): el **trazado en uso** es temporal; guardar (doble clic), renombrar, duplicar, eliminar, rellenar, contornear con pincel, lápiz o borrador, cargar como selección, crear trazado desde la selección (con tolerancia) y crear máscara vectorial. Las mismas órdenes están en Capa > Trazados. **Ctrl+Intro** carga el trazado como selección.
- Los trazados se ven con línea fina y puntos de tamaño constante en pantalla, y **no salen en la exportación** de imagen. Recortar, redimensionar, rotar y voltear el documento los transforman.

### Capas de forma

- Tres modos en la barra: **Forma** (capa vectorial), **Trazado** y **Píxeles** (pinta en la capa activa). La pluma ofrece Forma y Trazado.
- **Relleno:** ninguno, color, degradado o motivo (el motivo se guarda dentro del proyecto). **Contorno:** color, grosor, posición interior, centro o exterior, continuo, guiones o puntos, remates y uniones. Doble clic en la miniatura abre el relleno.
- **Combinar:** capa nueva, unir, restar, intersecar y excluir. Se compone con las reglas de relleno y composición del lienzo, sin librería: el resultado es correcto a la vista y al convertir en selección, pero los subtrazados no se fusionan en un contorno único.
- **Formas:** radio por esquina en el rectángulo (también con los puntos del lienzo), polígono con lados, estrella y radio interior, línea con grosor y puntas de flecha, y 23 formas personalizadas propias. **Mayús** proporcional, **Alt** desde el centro, **Espacio** recoloca y un clic sin arrastrar abre las medidas.
- Los radios, lados y demás datos de la figura se pueden cambiar mientras no se editen sus puntos a mano (o se deforme de modo que la figura ya no la describa).
- La transformación libre escala el vector, no los píxeles; **no escala el grosor del contorno** (Redimensionar imagen sí). Con una selección activa no se transforma una capa de forma.
- Pintar, borrar o filtrar una capa de forma pide **Rasterizar capa**. Los rectángulos y elipses de proyectos anteriores siguen siendo píxeles.

### Máscaras vectoriales y de recorte

- **Máscara vectorial:** desde el trazado elegido (Capa > Máscara vectorial o el botón del panel Trazados); se activa, desactiva y borra, y se edita con la selección directa eligiéndola en el panel Trazados.
- **Máscara de recorte:** **Ctrl+Alt+G**, el menú Capa o Alt+clic sobre una fila del panel (mitad inferior: recorta esa capa; mitad superior: la de encima). La capa solo se ve donde la base tiene píxeles. Alt+clic de nuevo la suelta.

### Lazos

Los tres tienen calado, suavizado y los cuatro modos.

- **Libre:** arrastra. Con **Alt** pulsada durante el trazo se hacen tramos rectos (suelta el ratón, haz clic en más puntos y suelta Alt para cerrar).
- **Poligonal:** clic a clic, con línea elástica. Mayús limita a 45°; Retroceso o Supr quitan el último punto; se cierra con un clic en el primero (aparece un círculo), doble clic, Ctrl+clic o Intro; Esc cancela. Alt mantenida dibuja a mano alzada.
- **Magnético:** un clic fija el inicio y, moviendo el ratón (sin pulsar), sigue los bordes de la imagen visible. Pone puntos solo, o con clic; Retroceso los quita; cierra igual que el poligonal (Alt+doble clic cierra en recta). Alt+arrastrar va sin imán. Opciones: **Anchura** (hasta dónde busca el borde), **Contraste** (fuerza mínima de un borde) y **Frecuencia** (densidad de puntos). Busca el camino de coste mínimo sobre el gradiente en una ventana de 480 px como máximo; un salto mayor se une en recta.

### Selección

- **Modo:** cuatro botones (nueva, sumar, restar, intersecar). Las teclas pulsadas **al empezar** mandan: Mayús suma, Alt resta, Mayús+Alt interseca.
- **Formas:** Mayús durante el arrastre da proporción 1:1, Alt dibuja desde el centro y **Espacio recoloca**. Estilo Normal, Proporción fija o Tamaño fijo.
- En modo «nueva», arrastrar **dentro** de la selección mueve solo el contorno; las flechas también (Mayús, 10 px). Un clic fuera sin arrastrar deselecciona.
- **Selección rápida:** pinta y crece por colores parecidos hasta los bordes, dentro de una ventana alrededor del pincel (hasta 640 px por toque). Tras el primer trazo pasa a sumar; Alt resta.
- **Varita:** tolerancia, contiguos y todas las capas.
- **Menú Selección:** Volver a seleccionar (Ctrl+Mayús+D), Gama de colores (clic toma una muestra, Mayús añade, Alt quita), Modificar > Borde, Suavizar, Expandir, Contraer y Calar (1 a 250 px; Calar también Mayús+F6), Extender y Similar (usan la tolerancia de la varita), Transformar selección (solo el contorno), Guardar y Cargar selección (con nombre, dentro del documento).
- **Máscara rápida (Q):** la selección se ve como un velo rojo sobre lo no seleccionado. Con pincel, el negro protege y el blanco selecciona; el borrador selecciona. Q vuelve a la selección. Una operación de imagen sale antes de la máscara rápida.
- Con selección, el pincel, el borrador, el cubo, las formas en modo Píxeles, los ajustes y los filtros solo actúan dentro de ella, y Mover desplaza su contenido (Alt lo duplica).

### Mover, guías y ajuste

- **Selección automática** (capa o grupo bajo el puntero; Ctrl la invierte al momento) y **Mostrar controles de transformación** (arrastrar un tirador abre Transformación libre).
- Botones para **alinear** (respecto a la selección, a las capas elegidas o, con una sola, al lienzo) y **distribuir** (tres capas o más). **Alt+arrastrar** duplica.
- **Reglas** (Ctrl+R): arrastra desde una regla para crear una guía; con Mover (o Ctrl) se arrastran y al soltarlas sobre una regla se borran. Las guías se guardan en el proyecto.
- **Ver > Ajustar** pega a guías, capas y lienzo y muestra líneas en magenta; Ctrl al arrastrar lo suelta.

### Cuentagotas, muestras y regla

Tamaño de muestra punto, 3×3, 5×5, 11×11 o 31×31; Alt+clic o clic derecho toman el color secundario. **Muestra de color:** hasta 4 puntos; arrastra para moverlos y Alt+clic los quita. **Regla:** distancia y ángulo (Mayús, 45°); «Enderezar» nivela la imagen. Los valores salen en el panel **Información**, que solo aparece si hay algo que mostrar.

### Vista

- **Zoom (Z):** clic acerca, Alt+clic aleja, arrastrar un área la amplía; doble clic en el botón, 100 %.
- **Rotar vista (R):** gira solo la vista (Mayús, 15°); doble clic o Esc la restablecen. Con la vista girada las reglas no muestran marcas.
- **Pantalla completa (F)** y **Tab** para ocultar herramientas y paneles. Tab solo lo hace si lo último fue un clic en el lienzo; con el foco en un control sigue navegando.

### Transformación

Edición > Transformación libre (**Ctrl+Alt+T**; el navegador se queda Ctrl+T) o Edición > Transformar: Escalar, Rotar, Sesgar, Distorsionar, Perspectiva, Rotar 90° o 180°, Voltear y **Repetir transformación** (Ctrl+Alt+Mayús+T). Actúa sobre la capa o grupo activo o, si hay selección, sobre su contenido.

- Ocho tiradores para escalar; arrastra dentro para mover y fuera para girar alrededor del **punto de giro**, que se puede desplazar. **Mayús** conserva la proporción (al girar, pasos de 15°). **Alt** escala desde el punto de giro. Cruzar el lado opuesto voltea.
- **Ctrl** arrastrando una esquina distorsiona y un lado sesga; Ctrl+Alt+Mayús en una esquina, perspectiva.
- Los píxeles se remuestrean una sola vez, desde el original, al aplicar (bilineal, con reducción previa al encoger). La máscara se transforma con su capa (con selección solo los píxeles). Con distorsión, la vista previa de imágenes grandes usa menor resolución.
- Mientras está activa, cualquier otra orden la **aplica** primero; deshacer y saltar en el historial la **cancelan**; Supr se ignora.
- Una capa de forma se transforma como vector. Un trazado suelto no tiene transformación libre.
- Un texto que solo se mueve, o se escala por igual sin girar (entre 8 y 400 px), sigue editable. En otro caso se convierte en píxeles y se avisa.

### Pintura

- **Opciones comunes:** tamaño, dureza, punta, modo de fusión, opacidad (tope de todo el trazo), flujo (lo que deja cada toque), suavizado y presión del lápiz óptico para tamaño y opacidad. **Mayús+clic** une con una recta el final del trazo anterior.
- **Puntas:** clic derecho sobre el lienzo (o el botón de la barra) abre junto al cursor 12 preajustes generados por código, con tamaño, dureza, espaciado, ángulo, redondez y dispersión. El cuentagotas conserva su propio clic derecho.
- **Lápiz:** borde duro sin suavizado. «Borrado automático» pinta con el secundario si el trazo empieza sobre el primario.
- **Sustitución de color:** cambia tono, saturación, color o luminosidad de lo parecido a la muestra (continua, una vez o el color de fondo), con tolerancia y límites contiguo, no contiguo o bordes.
- **Pincel mezclador:** humedad, carga, mezcla y flujo. Es una simulación sencilla (arrastra y mezcla color), no de fluidos.
- **Borrador** (E): como pincel, lápiz o bloque. **De fondos:** borra lo parecido al color bajo el centro, con límites y «proteger color frontal». **Mágico:** un clic, con tolerancia, suavizado, contiguo y todas las capas.
- **Pincel de historia** (Y): recupera los píxeles del paso marcado en el panel Historial (botón junto a cada paso, o Edición > Fijar origen). El paso se conserva aunque salga de la lista. Si cambió el tamaño del documento o falta la capa, avisa.

### Corregir, clonar y retocar

- **Corrector puntual** (J): pinta sobre el defecto; busca solo una zona parecida cercana. **Corrector:** Alt+clic fija el origen y adapta color y luz (fusión de Poisson).
- **Parche:** rodea la zona (o usa la selección) y arrástrala. «Origen» sustituye la zona con lo que haya donde la sueltes; «Destino», al revés.
- **Ojos rojos:** clic en la pupila, con tamaño y oscurecimiento.
- **Edición > Rellenar según el contenido:** PatchMatch multiescala en un Web Worker, con progreso y cancelación. Hasta 300 000 píxeles seleccionados. Va bien en texturas y fondos; no reconstruye objetos ni perspectivas.
- **Tampón** (S): Alt+clic fija el origen; «Alineado» mantiene el desfase. **De motivo:** 8 motivos generados y los definidos con Edición > Definir motivo (hasta 20, de 512 px como máximo, guardados en el navegador, no en el proyecto). El cubo y Rellenar también usan motivos.
- **Desenfocar, Enfocar, Dedo** y **Sobreexponer, Subexponer, Esponja** (O): la esponja satura o desatura, con «intensidad natural».
- No actúan sobre capas bloqueadas, ocultas, grupos ni ajustes (se avisa). **Sobre una máscara** pintan en grises el pincel, el lápiz, el borrador, el tampón, el de motivo, el degradado, el cubo, el dedo y el retoque; la sustitución, el mezclador, los borradores mágico y de fondos, los correctores, el parche, ojos rojos, la esponja y el relleno según el contenido avisan de que trabajan sobre la imagen.
- Con selección solo actúan dentro. Cada trazo es un paso y Esc lo cancela.

### Degradado

Lineal, radial, angular, reflejado y de diamante (G). Clic en la muestra abre el **editor**: 13 preajustes y paradas de color y de opacidad (clic junto a la barra añade; se arrastran; flechas mueven, Mayús de 10 en 10; Supr quita). Opciones: modo, opacidad, invertir, tramado y transparencia. No hay capa de relleno degradado.

### Texto

Horizontal, vertical y sus máscaras, que dejan una selección (Mayús suma, Alt resta). Alineación izquierda, centro, derecha y justificada (solo en párrafo). El panel **Carácter y párrafo** tiene interlineado, espaciado, escala horizontal, subrayado, tachado y el botón para usar las fuentes del sistema (solo si el navegador lo ofrece; pide permiso). El formato es único por capa: no hay formato por tramos ni texto deformado.

### Color

Clic en una muestra de la barra abre el selector (campo de saturación y brillo, tono, HSB, RGB y HEX, recientes); con él abierto, clic en la imagen toma el color. El panel **Muestras**, plegado al inicio, guarda colores (Supr quita los añadidos; Alt o Ctrl+clic fija el color de fondo).

### Guardar y exportar

Aparece enseguida «Guardando…» (con el avance por capas) o «Exportando…», y al terminar el aviso de éxito o de error. Mientras dura no se puede empezar otro.

### Grupos de capas

- **Crear:** botón de carpeta del panel o Capa > Nuevo grupo. **Ctrl+G** agrupa la capa activa o las seleccionadas; **Ctrl+Mayús+G** desagrupa. Como máximo 8 niveles.
- **Selección múltiple:** Ctrl+clic añade o quita; Mayús+clic elige un rango. Agrupar, mover, duplicar y borrar actúan sobre todas, y sobre un grupo actúan con todo su contenido.
- **Arrastrar:** una línea indica si caerá encima o debajo de la fila; un recuadro, que entrará en el grupo.
- **Teclado en el panel (árbol):** flechas arriba y abajo eligen (con Mayús, extienden), derecha e izquierda despliegan, pliegan o van al grupo, Espacio marca, F2 renombra, Intro edita el ajuste. **Ctrl+flechas** reordena, entrando y saliendo de los grupos.
- **Modo:** por defecto «Pasar a través» (las capas y ajustes de dentro actúan sobre lo de debajo). Con cualquier otro modo el grupo se compone aislado y luego se fusiona. En «Pasar a través», la opacidad y la máscara del grupo mezclan el antes y el después.
- El bloqueo y la visibilidad del grupo alcanzan a su contenido. No se puede pintar en un grupo (sí en su máscara).

### Capas de ajuste

Capa > Nueva capa de ajuste, o el botón del panel: brillo y contraste, tono y saturación, niveles, curvas, invertir, escala de grises y sepia. No modifican píxeles; doble clic en su icono para volver a editarlas. Afectan a lo que hay debajo (solo dentro del grupo, si está aislado) y tienen opacidad, modo y máscara (si hay selección, la máscara nace de ella).

### Estilos de capa

Sombra paralela, resplandor exterior, trazo (exterior, interior o centro) y superposición de color, con vista previa; aplicar es un paso. Se pueden copiar, pegar y borrar (Capa > Estilos de capa), y la fila muestra «fx».

- Nacen de la forma visible de la capa **con su máscara**; la opacidad y el modo de la capa se aplican al conjunto de contenido y efectos.
- La sombra no se recorta bajo la capa: con contenido semitransparente se ve a través de él.
- Siguen a la capa al moverla, transformarla o editar su texto. La transformación libre no escala sus medidas; Redimensionar imagen sí. El ángulo de la sombra no gira con la imagen.

### Combinar y rasterizar

**Ctrl+E** combina la capa con la de debajo (o un grupo en una capa). También Combinar visibles, Acoplar imagen (pide confirmación si hay capas ocultas y conserva la transparencia) y Rasterizar capa (texto y estilos pasan a píxeles).

El aspecto no cambia al acoplar, combinar visibles, rasterizar o combinar capas normales, salvo ±1 por redondeo. **Puede cambiar**, y se avisa, al combinar un ajuste con una sola capa (dejaba de afectar a las demás), al combinar un grupo en «Pasar a través» con ajustes o modos dentro, o cuando hay modos de fusión que actuaban sobre capas inferiores. No se puede combinar sobre un grupo, un ajuste o una capa oculta o bloqueada.

### Modos de fusión

Selector «Modo» del panel Capas: Normal, Oscurecer, Multiplicar, Subexponer color, Aclarar, Pantalla, Sobreexponer color, Superponer, Luz suave, Luz fuerte, Diferencia, Exclusión, Tono, Saturación, Color y Luminosidad (los de Canvas 2D; no hay «Disolver»). Cada cambio es un paso de historial. Se ven en el lienzo, el cuentagotas, «muestrear todas las capas» y la exportación; las miniaturas muestran la capa sin fusionar.

### Máscaras de capa

- **Añadir:** botón del panel Capas (desde la selección si la hay, si no muestra todo; Alt+clic oculta todo) o menú Capa. Blanco muestra y negro oculta.
- **Elegir qué se edita:** clic en la miniatura de la capa o en la de la máscara. La activa tiene un borde y la barra de opciones dice «Editando la máscara de…». Mayús+clic en la miniatura de la máscara la desactiva (queda tachada).
- Con la máscara elegida, pincel, cubo, degradado, ajustes y filtros trabajan en grises (los colores se convierten por luminancia). El borrador pinta negro y Supr deja en negro lo seleccionado. Invertir (menú Capa), aplicar y borrar también son pasos de historial.
- La máscara acompaña a su capa al mover, recortar, redimensionar, rotar y voltear, y se copia al duplicar. Una capa de texto con máscara sigue siendo editable.

Casos límite:

- Al crearla cubre el documento y la capa entera. Fuera de ese rectángulo vale su **fondo**: blanco (mostrar todo) o negro (ocultar todo y desde selección). Así, mover una capa con máscara nunca hace aparecer ni desaparecer zonas por sorpresa. Invertir desde el menú invierte también el fondo; el filtro «Invertir» solo la imagen de la máscara.
- Añadirla desde la selección quita la selección, en el mismo paso.
- Un ajuste o filtro sobre la máscara no cambia su fondo.
- Aplicar recorta la capa a su tamaño actual, aunque la máscara esté desactivada, y convierte el texto en píxeles.
- Con la máscara elegida, Mover desplaza capa y máscara juntas; para mover solo lo seleccionado hay que elegir la miniatura de la capa. El cuentagotas toma el color de la imagen visible, no de la máscara.

### Formato de proyecto (`.json`)

```jsonc
{
  "formato": "larptoshop-proyecto",
  "version": 5,
  "ancho": 1280, "alto": 800,
  "activa": 0,                     // índice de la capa activa
  "capas": [                       // de abajo arriba
    {
      "nombre": "Fondo", "x": 0, "y": 0,
      "visible": true, "opacidad": 1, "bloqueada": false,
      "modo": "normal",            // nombre del modo en inglés, como en Canvas
      "texto": { "contenido": "", "fuente": "Arial, sans-serif", "tamano": 64, "color": "#000000", "negrita": false, "cursiva": false },
      "mascara": { "x": 0, "y": 0, "activa": true, "fondo": 255, "imagen": "data:image/png;base64,..." },
      "imagen": "data:image/png;base64,..."
    }
  ]
}
```

La versión 2 añade, todo opcional: `tipo` (`"grupo"` o `"ajuste"`, sin `imagen`), `padre` (índice del grupo, siempre posterior a la capa), `pasar` y `plegado` (grupos), `ajuste` (`{ "filtro", "parametros" }`) y `estilos` (`sombra`, `resplandor`, `trazo`, `color`). Se rechazan padres inexistentes, ciclos, grupos desordenados, más de 8 niveles y parámetros fuera de rango. **Los proyectos de la versión 1 se siguen abriendo** (ejemplo en `src/archivo/ejemplos/`).

La versión 3 añade, opcionales: `selecciones` (`[{ "nombre", "imagen" }]`, un PNG del tamaño del lienzo con la selección en el alfa; hasta 50) y `guias` (`[{ "eje": "v" | "h", "posicion" }]`; hasta 200). Las versiones 1 y 2 se siguen abriendo.

La versión 4 añade a `texto`, todo opcional: `vertical`, `alineacion`, `interlineado` (px), `espaciado` (milésimas), `escalaH` (%), `subrayado`, `tachado` y `caja` (`{ "ancho", "alto" }`, texto de párrafo). Las versiones 1 a 3 se siguen abriendo (ejemplos en `src/archivo/ejemplos/`).

La versión 5 añade, todo opcional: en cada capa `forma` (`{ "trazado", "relleno", "contorno", "figura" }`), `mascaraVectorial` (`{ "trazado", "activa" }`) y `recorte`; en el documento `trazados` (hasta 200, con `enUso` para el trazado en uso). Un trazado es una lista de subtrazados con sus anclas, tiradores, `cerrado` y `op`. **Las versiones 1 a 4 se siguen abriendo** (ejemplos en `src/archivo/ejemplos/`).

`texto` y `mascara` son opcionales. La máscara guarda su valor en el canal alfa del PNG. No se guardan la selección activa, la máscara rápida, los puntos de muestra ni el historial.

El archivo se valida entero antes de usarlo: solo PNG incrustados en base64 (nunca se descarga una URL), de 1 a 500 capas, hasta 16 384 px por lado en cada imagen, 400 megapíxeles en total y 256 MB. Los archivos dañados o de una versión posterior se rechazan con un mensaje.

La ida y vuelta es exacta para los píxeles que la aplicación tiene en memoria. El navegador guarda los lienzos con el color premultiplicado, así que en píxeles casi transparentes la precisión de color ya es reducida antes de guardar; en otro navegador o equipo ese redondeo podría variar en una unidad.

### Exportar a PSD

Con [ag-psd](https://github.com/Agamnentzar/ag-psd), que se carga solo al usarlo. Conserva nombre, posición, opacidad (8 bits), visibilidad, bloqueo, modo, máscara (con su fondo y si está desactivada) e imagen compuesta. Las capas de texto salen como píxeles. Los grupos conservan modo, opacidad y máscara. Los estilos salen como efectos editables (otro editor puede dibujarlos con pequeñas diferencias). De los ajustes solo se exportan como capas invertir, niveles y curvas de hasta dos puntos; los demás se omiten y el diálogo lo avisa (la imagen compuesta del archivo sí los muestra). En píxeles semitransparentes el color puede variar en una unidad. Las máscaras de recorte se exportan como tales. Las capas de forma con relleno de color (o sin relleno y con contorno) y contorno continuo van como vector (máscara vectorial, relleno y trazo) además de sus píxeles; las demás formas, como píxeles. Las máscaras vectoriales y los trazados del panel también se exportan. Comprobado releyendo con ag-psd; **no se ha abierto en Photoshop**. No se abren archivos PSD.

### Imagen

- **Recortar** (C): ajusta el marco; arrastra fuera de él para girarlo y dentro, con el marco completo, para dibujar otro. Proporción libre, original, 1:1, 4:5, 16:9, 3:2 o personalizada; guía de tercios; **Enderezar** (botón, o Ctrl+arrastrar) traza una línea que queda nivelada. Intro aplica y Esc cancela. Con **Eliminar píxeles recortados** (marcada) lo de fuera se descarta; sin ella se conserva en la capa. Al girar se remuestrean las capas y el texto pasa a píxeles.
- **Recorte con perspectiva:** marca cuatro esquinas (o arrastra un marco y ajústalas); Intro las endereza a un rectángulo, con todas las capas y máscaras. Retroceso quita una esquina. Las guías se borran.
- **Recortar a la selección** (menú) conserva los píxeles de fuera.
- **Rellenar** (Mayús+F5), o Alt+Supr y Ctrl+Supr con el color primario o secundario.
- **Redimensionar imagen:** con o sin proporción, suavizado o píxel nítido.
- **Rotar y voltear:** 90°, 180° y volteos son exactos a nivel de píxel. El ángulo libre amplía el lienzo.
- Las operaciones del menú Imagen afectan a todas las capas, también las bloqueadas u ocultas. Las del menú Capa (girar 90° o 180° y voltear sobre su centro) solo a la activa, si no está bloqueada ni oculta, y no mueven la selección.
- Redimensionar, rotar y voltear convierten las capas de texto en píxeles.

### Ajustes y filtros

Brillo y contraste, tono y saturación, niveles y curvas (RGB y por canal); desenfoque gaussiano, máscara de enfoque, escala de grises, sepia e invertir.

- Actúan sobre la capa activa. El panel tiene vista previa, Restablecer, Cancelar y Aplicar; aplicar es un paso de historial. Aplicar valores neutros no crea ningún paso.
- Se calculan en un Web Worker. En imágenes de más de 1,5 megapíxeles la vista previa usa una copia reducida; al aplicar se procesa a tamaño completo, así que el detalle fino puede variar un poco.
- El desenfoque puede extenderse más allá de una capa pequeña, hasta los límites del documento.
- Curvas: clic añade un punto, doble clic lo quita. Con teclado: flechas (Mayús, de 10 en 10), Supr quita y + añade.

## Atajos

Se cambian en **Ver > Atajos de teclado**: buscar, capturar una tecla, quitar y restablecer uno o todos. Si la tecla ya está en uso se ofrece reasignarla. Esc cancela la captura y Tab sale de ella. Se guardan en `localStorage` (si no está disponible, duran hasta cerrar la página). Por defecto:

| Acción | Atajo |
| --- | --- |
| Herramientas | la letra de la tabla de variantes; Mayús+letra recorre las variantes |
| Puntas del pincel | clic derecho en el lienzo |
| Colores por defecto, intercambiar | D, X |
| Tamaño del pincel, dureza | [ y ], Mayús+[ y Mayús+] |
| Opacidad del pincel (o de la capa con Mover) | 1 a 9 y 0; dos cifras seguidas, el valor exacto |
| Trazado a selección | Ctrl+Intro |
| Crear o soltar máscara de recorte | Ctrl+Alt+G (o Alt+clic entre dos capas) |
| Pluma, selección de trazados, formas | P, A, U (Mayús recorre las variantes) |
| Transformación libre, repetir | Ctrl+Alt+T, Ctrl+Alt+Mayús+T |
| Máscara rápida | Q |
| Seleccionar todo, deseleccionar, volver a seleccionar, invertir | Ctrl+A, Ctrl+D, Ctrl+Mayús+D, Ctrl+Mayús+I |
| Calar selección | Mayús+F6 |
| Rellenar; con primario; con secundario | Mayús+F5; Alt+Supr; Ctrl+Supr |
| Borrar lo seleccionado | Supr o Retroceso |
| Redimensionar imagen | Ctrl+Alt+I |
| Deshacer / rehacer | Ctrl+Z / Ctrl+Y o Ctrl+Mayús+Z |
| Nuevo, abrir | Ctrl+Alt+N, Ctrl+O |
| Guardar proyecto, exportar | Ctrl+S, Ctrl+Mayús+E |
| Nueva capa, duplicar, borrar | Mayús+N (o Ctrl+Mayús+N si el navegador la deja pasar), Ctrl+J, Supr (sin selección) |
| Agrupar, desagrupar | Ctrl+G, Ctrl+Mayús+G |
| Combinar hacia abajo o grupo | Ctrl+E |
| Subir o bajar capa | Ctrl+Flecha arriba o abajo |
| Acercar, alejar, ajustar, 100 % | Ctrl++, Ctrl+-, Ctrl+0, Ctrl+1 |
| Cuadrícula, reglas, ajustar a guías | Ctrl+', Ctrl+R, Ctrl+Mayús+; |
| Pantalla completa, ocultar paneles | F, Tab |

Los atajos que hayas personalizado se respetan: si chocan con uno nuevo, gana el tuyo.

Fijos (no configurables): Ctrl+V pega, Alt+clic toma un color con las herramientas de pintura, degradado o cubo y fija el origen con tampón o corrector, las flechas mueven la capa con Mover, o el contorno con una herramienta de selección (con Mayús, 10 px), Espacio + arrastrar desplaza, Ctrl + rueda amplía y Esc cancela el gesto en curso.

El navegador suele reservar Ctrl+N, Ctrl+T y Ctrl+W: el diálogo lo avisa.

## Arquitectura

```
src/
  nucleo/        tipos, clase Editor (estado central sin React), color, relleno, texto, geometría
  capas/         operaciones puras, árbol de grupos, ajustes, estilos, combinar y composición
  historial/     Historial<T> inmutable, con límite de pasos y de memoria
  herramientas/  un archivo por herramienta e índice de registro
  trazado/       modelo Bézier, ajuste de curvas, figuras, rasterizado y acciones vectoriales
  seleccion/     máscara inmutable, formas, contorno y contenido flotante
  imagen/        geometría de recortar, rotar, voltear, redimensionar y transformar
  retoque/       algoritmos puros de corrección y retoque
  pincel/        puntas y opciones de los pinceles
  relleno/       relleno según el contenido y su Web Worker
  filtros/       funciones puras por filtro, registro, sesión y Web Worker
  comandos/      registro único de comandos (menús y atajos)
  archivo/       abrir, exportar, proyecto y PSD
  interfaz/      componentes React y estilos
```

Ideas principales:

- **Las capas son inmutables.** Pintar copia el lienzo de la capa al empezar el trazo y se confirma al soltar. El historial guarda documentos que comparten los lienzos sin cambios. Un arrastre o un ajuste del deslizador es un solo paso.
- **El Editor no depende de React.** La interfaz se suscribe con `useSyncExternalStore`.
- **Grupos en lista plana:** `capas` sigue siendo una lista (de abajo arriba) y cada capa apunta a su grupo con `padre`; el contenido de un grupo va contiguo justo debajo de él. Recortar, escalar o medir el historial la recorren sin saber de grupos; los cambios de estructura pasan por un árbol, así que no puede haber ciclos.
- **Una sola composición** (`capas/composicion.ts`) para vista, exportación, cuentagotas, «todas las capas» y combinar. Durante un trazo se redibuja la zona afectada, con cachés por teselas de los estilos y de lo que queda debajo y encima de la capa activa. No usa WebGL.

## Cómo añadir una herramienta

1. Crea `src/herramientas/mi-herramienta.ts` que exporte un objeto `Herramienta` (ver `tipos.ts`): `id`, `nombre`, `tecla`, `icono`, `cursor`, `ayuda`, `opciones` y los métodos `alBajar`, `alMover`, `alSubir`, `alCancelar` (y, si quieres, `dibujarGuia`; las de varios clics tienen además `alPasar`, `alTecla`, `alSoltarTecla`, `enCurso` y `alSalir`).
2. Las `opciones` son declarativas (`numero`, `casilla`, `lista` o `botones`, con `visible` opcional); la barra de opciones las pinta sola.
3. Para cambiar el documento usa `editor.previsualizar(doc)` durante el gesto y `editor.confirmar(etiqueta, doc)` al terminar. No modifiques el lienzo de una capa existente: copia primero.
4. Añádela a la lista de `src/herramientas/indice.ts`. El botón y el atajo aparecen automáticamente; para agruparla con otras, añade su `id` en `src/herramientas/grupos.ts`.

Las de pincel se crean con `herramientaDePincel` (`trazo.ts`): solo hay que escribir qué hace el efecto dentro del trazo.

## Cómo añadir un filtro

Crea `src/filtros/mi-filtro.filtro.ts`; no hay que registrarlo en ningún otro sitio. El menú, el panel con sus controles, la vista previa y el worker lo recogen solos.

```ts
import { porPixel } from './color.ts'
import type { Filtro } from './tipos.ts'

const filtro: Filtro = {
  id: 'umbral',
  nombre: 'Umbral',
  menu: 'Filtros', // o 'Ajustes'
  orden: 6,
  parametros: [{ tipo: 'numero', clave: 'corte', etiqueta: 'Corte', min: 0, max: 255, porDefecto: 128 }],
  neutro: () => false,
  aplicar: (datos, _ancho, _alto, p) =>
    porPixel(datos, 100, (r, g, b) => ((r + g + b) / 3 < (p.corte as number) ? [0, 0, 0] : [255, 255, 255])),
}

export default filtro
```

`aplicar` debe ser pura (sin DOM y sin modificar la entrada). Si usa medidas en píxeles, define `escalar` para la vista previa reducida; si el resultado sale de la capa, pon `expande: true`.

## Despliegue en GitHub Pages

1. Sube el repositorio a GitHub con la rama `main`.
2. En Settings > Pages elige **GitHub Actions** como origen.
3. Cada envío a `main` ejecuta `.github/workflows/desplegar.yml`, que prueba, compila y publica `dist/`.

Vite usa `base: './'`, así que funciona bajo cualquier subcarpeta.

## Hoja de ruta

**Hecho (fase 1)**

- Abrir y exportar PNG, JPG y WEBP
- Lienzo con zoom, desplazamiento y cuadrícula
- Capas con opacidad, visibilidad, bloqueo, orden y miniaturas
- Mover, pincel, borrador, cubo, cuentagotas, texto, rectángulo y elipse
- Historial visible con deshacer y rehacer

**Hecho (fase 2)**

- Selección rectangular, elíptica, lazo y varita mágica
- Recortar, redimensionar, rotar y voltear
- Brillo, contraste, saturación, tono, niveles y curvas
- Desenfoque gaussiano, enfocar, escala de grises, sepia e invertir

**Hecho (fase 3)**

- Modos de fusión y máscaras de capa
- Proyecto propio (.json) y exportación a .psd
- Atajos configurables

**Hecho (fase 4, primera tanda)**

- Transformación libre
- Tampón de clonar y pincel corrector
- Sobreexponer, subexponer, desenfocar y enfocar por zonas
- Variantes agrupadas en la barra de herramientas
- Aviso de progreso al guardar y exportar

**Hecho (fase 4, segunda tanda)**

- Grupos de capas, capas de ajuste y estilos de capa
- Combinar, acoplar y rasterizar

**Hecho (fase 5: herramientas y variantes como en Photoshop)**

- Lazo libre, poligonal y magnético; selecciones de fila y columna; selección rápida
- Modificar, transformar, guardar y cargar selecciones; gama de colores; máscara rápida
- Recorte girado, enderezado y con perspectiva; sesgar, distorsionar y perspectiva
- Alinear y distribuir, reglas, guías y ajuste magnético
- Muestras de color, regla, zoom, rotar vista y atajos al estilo de Photoshop

**Hecho (fase 6: pintura, retoque, degradado, texto y color)**

- Pinceles, borradores, correctores, relleno según el contenido, motivos y pincel de historia
- Editor de degradados, texto vertical, de párrafo y máscaras de texto, selector de color y muestras

**Hecho (fase 7: vectores)**

- Barra de opciones sin desplazamiento, pluma y variantes, selección de trazados y panel Trazados
- Capas de forma editables, seis herramientas de forma y combinación de formas
- Máscaras vectoriales y de recorte; proyecto versión 5 y PSD con vectores

**Posibles siguientes pasos**

- Texto en un trazado (omitido: con Canvas no quedaba con calidad y editable a la vez) y transformación libre de trazados sueltos
- «Convertir en forma» no es posible: el navegador no da los contornos de las letras
- Mover con detección de contenido, texto deformado y formato por tramos
- Más estilos (bisel, sombra interior, degradado)

## Limitaciones conocidas

- El lazo magnético y la selección rápida trabajan en ventanas locales: saltos muy largos se unen en recta y la rápida necesita varias pasadas en zonas grandes.
- La presión del lápiz óptico no se ha probado con hardware real.
- El corrector calcula la corrección a menor resolución en trazos muy grandes; un trazo que cubre casi 12 megapíxeles tarda más de un segundo al soltar.

- No hay guardado automático: guarda el proyecto antes de cerrar.
- El historial y la selección activa no van en el proyecto.
- La primera composición de un documento grande con estilos y ajustes tarda (unos 2 a 3 s en 4000 × 3000 con dos de cada).
- La transformación libre no se aplica a capas de ajuste, ni a un grupo con selección activa.
- «Suavizar bordes» del cubo cubre transiciones de hasta 8 px; con difuminados más anchos puede quedar un resto.
- Seleccionar y rellenar en imágenes grandes puede tardar algunas décimas de segundo, y rotar en ángulo libre con selección, más.
- No hay gestos táctiles de dos dedos para zoom o desplazamiento.

## Licencia

[MIT](LICENSE), Colaboradores de LarpToshop.

# setting

La página de ajustes. Aquí un «ajuste» es una preferencia de la aplicación. La ronda de calibración que antes se llamaba así ahora es un «afinado», así que ya no hay dos cosas con el mismo nombre.

Cada bloque tiene un encabezado corto y un párrafo de introducción debajo. Los encabezados son sustantivos de una o dos palabras; las etiquetas de los controles y las opciones son cortas, sin punto final y sin repetir el nombre del bloque. Los párrafos sí son prosa con punto.

## APPEARANCE_*

El aspecto de la aplicación entera. Las tres opciones son el tema: seguir al sistema, claro y oscuro. Van en una fila de tres botones, así que tienen que ser muy cortas.

## LANGUAGE_*

El idioma de la interfaz. La advertencia importa: la notación de ajedrez no cambia de idioma.

## GENDER_*

El género con el que la aplicación se dirige a quien la usa. Las tres opciones son etiquetas de una fila de botones, así que van cortas. `GENDER_OTHER` es la opción con la que la aplicación habla en género neutro, y el párrafo lo dice tal cual.

## BOARD_INTRO

Explica que la tira de abajo es un ejercicio de verdad y que se puede fallar a propósito para ver cómo se comporta cada ajuste. «Cómete la torre negra» es la consigna de ese ejercicio y tiene que decir lo mismo que `common.DEMO_TASK`.

## BOARD_MATERIAL*, PIECE_MATERIAL*

De qué parecen hechos el tablero y las piezas: es sólo su aspecto, no un juego de piezas distinto.

## PIECE_SET*

La forma de las piezas, que se combina con cualquier material. Las opciones son adjetivos y concuerdan con «juego». `PIECE_SET_CLASSIC` es el de siempre; `PIECE_SET_TURNED` («Torneado») recuerda a las piezas de madera hechas en un torno, con el tallo curvo y los anillos redondeados: no tiene nada que ver con un torneo. `PIECE_SET_MEDIEVAL` son figuras de la época, inspiradas en el ajedrez de Lewis. `PIECE_SET_BIRD` («Alado») es un juego de pájaros: el rey es un gallo, la dama un pavo real, el alfil un cardenal, el caballo un pájaro carpintero, la torre un tronco y el peón un huevo en su nido. Si «alado» no suena natural, vale cualquier adjetivo que haga pensar en pájaros o en plumas.

## MATERIAL_*

Las opciones de material, una sola palabra cada una salvo `MATERIAL_IVORY`, que nombra el material de las piezas blancas y el de las negras. `MATERIAL_FLAT` y `MATERIAL_SATIN` son adjetivos y concuerdan con «material»; las demás son el nombre del material. `MATERIAL_FLAT` es la opción sin textura ni brillo, y sale tanto en el tablero como en las piezas.

## BOARD_COLOR*

Los dos colores de las casillas, claras y oscuras, que se combinan con cualquier material. `BOARD_COLOR_MATERIAL` («Los del material») deja los colores que trae el material elegido; las demás opciones son el nombre del color de las casillas oscuras.

## HIGHLIGHT*

Los colores con los que el tablero marca casillas. `HIGHLIGHT_MOVE` es el de la casilla elegida y el de la última jugada; `HIGHLIGHT_MISTAKE`, el de una jugada fallada y el del rey en jaque. `HIGHLIGHT_REPLACED` es una opción de esas listas cuando su color no se puede usar en este tablero: `{color}` es la opción y `{replacement}`, la que se usa en su lugar, las dos tal como salen en la lista. En pantalla la primera va tachada; este texto sólo lo leen los lectores de pantalla. `HIGHLIGHT_DISABLED` explica esos tachones, debajo de las dos listas. `HIGHLIGHT_TOGGLE` es la casilla que enciende o apaga todos los resaltes.

## BOARD_PATTERN*

Si la veta o las manchas del material siguen de una casilla a la de al lado, o si cada casilla parece cortada de un trozo distinto. «Dibujo» es la veta del material, no una ilustración.

## BOARD_SEED*

Qué trozo del material le toca a cada casilla, es decir, cómo queda repartido el dibujo por el tablero; no es la disposición de las piezas. Las opciones concuerdan con «disposición»: siempre la misma, una por partida (y por ejercicio) o al azar cada vez que se abre un tablero. «Barajar», en el párrafo, es el botón `common.BOARD_DEMO_SHUFFLE` y tiene que decir lo mismo.

## MOVE_SPEED*

La velocidad de lo que el tablero juega solo. Las tres opciones —lenta, normal, rápida— son adjetivos cortos y concuerdan con «velocidad» en el idioma de destino.

## SPEED_*

Las opciones de velocidad, en una fila de tres. Una sola palabra cada una.

## MOVE_ANIMATION*

Cuánto se desliza una pieza al moverse, en vez de aparecer de golpe en su casilla. «Sólo hacia delante» quiere decir al avanzar por la línea pero no al retroceder; «sólo al jugarse por primera vez», que una jugada ya vista no se vuelve a animar.

## MOVE_INPUT*

Cómo se introduce una jugada: haciendo clic en la pieza y luego en la casilla de destino, o arrastrándola. Son las dos formas de mover, no una configuración de teclado.

## SOUND*

El sonido del tablero. `SOUND_TOGGLE` es la etiqueta de un interruptor, y aun así se escribe como una acción y no como un sustantivo.

## SYNC_TITLE

Encabezado del bloque de sincronización.

## SYNC_INTRO

Explica el modelo de datos de la aplicación: se entrena contra el dispositivo y el servidor guarda una copia. Conviene que quede claro que el dispositivo manda.

## SYNC_*

Estado de la sincronización. **Subir** es siempre del dispositivo al servidor y **bajar** del servidor al dispositivo: no vale «sincronizar» para una sola dirección, porque la página distingue las dos. Una fila «rechazada» es un cambio que el servidor no aceptó y que sigue aquí esperando; no es un cambio perdido. «Al día» es «sincronizado, sin nada pendiente», nunca «por día» ni «cada día».

## SYNC_ROWS

`{count}` es un número de filas guardadas en este dispositivo, y puede ser 0.

## SYNC_CURSOR

Hasta dónde se ha bajado. `{at}` es una fecha ya formateada por la aplicación.

## SYNC_STALE

Algo lleva demasiados días sin subir. `{days}` es un número de días.

## SYNC_ENTITY_*

Los nombres de las tablas que se sincronizan, tal como se listan en un recuento. Van en plural y son etiquetas de una columna estrecha. Un «hueco de ciclo» es la posición que ocupa un ejercicio dentro de un ciclo, no un espacio vacío ni un intervalo de tiempo.

## VERSION

`{version}` es el número de versión de la aplicación. La palabra va en minúscula porque se pinta al pie de la página.

## ANALYSIS*

El análisis del motor en las partidas contra la máquina. `ANALYSIS_BAR*` es la barra de dos colores que muestra qué bando va con ventaja; el interruptor solo decide cómo viene marcada al empezar cada partida. `ANALYSIS_DEPTH*` es la profundidad de cálculo del motor, el término del ajedrez por ordenador, no una medida de longitud; las opciones son números que no se traducen.

## BOOKMARK*

La preferencia que decide si guardar un ejercicio pregunta en qué lista va. El interruptor la enuncia al revés: encendido, una pulsación lo guarda en Favoritos sin preguntar, y la pregunta vuelve manteniendo pulsado el marcador.

## NOTIFICATIONS*

Las notificaciones breves que salen solas dentro de la aplicación, no las del sistema. `NOTIFICATIONS_INTRO` explica la casilla `AVOID_DISTRACTIONS`: lo que se calla no se pierde, sale al terminar la partida.

## AVOID_DISTRACTIONS

Casilla que calla las notificaciones durante una partida de ajedrez con reloj. «Jugar con reloj» es jugar con un tiempo total por jugador, no con días por jugada.

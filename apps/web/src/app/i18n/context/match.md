# match

Una partida de ajedrez normal, sin ejercicios de por medio: contra el motor de la máquina o cara a cara, dos personas en el mismo móvil. Es lo que en la navegación se llama «Jugar». La palabra «partida» aquí es siempre la partida de ajedrez: nunca una coincidencia de búsqueda ni un emparejamiento entre jugadores.

Los textos son etiquetas de controles junto al tablero, avisos de estado de una línea, la página donde se configura una partida nueva y la lista de partidas.

## AGAINST_*

El título de una partida contra la máquina, en su tablero y en la lista de partidas, y el de una partida con un amigo en esa misma lista: `AGAINST_OPPONENT`, con `{opponent}` como nombre del rival, que se copia tal cual. Puede ser el de un motor (por ejemplo «Stockfish 18 Lite» o el de `LEGACY_ENGINE`) o el nombre de usuario de una persona.

## CHECK

El jaque de ajedrez. Nunca «comprobar», «marcar» ni «revisar»: es el término del tablero.

## CHECKMATE_*

El resultado de la partida contra la máquina visto desde el jugador: ha ganado o ha perdido él, no las blancas o las negras. El tono es seco, sin celebración ni consuelo.

## YOUR_MOVE

Le toca mover al jugador. Muy corto, cabe en una tira estrecha.

## MACHINE_THINKING

El motor está calculando su jugada. «La máquina» es el rival de silicio: se puede traducir por lo que en cada idioma se llame al ordenador que juega, pero tiene que sonar a rival, no a proceso interno.

## SIDE*

El bando con el que se juega contra la máquina: blancas o negras. `SIDE` es el título del selector, y `WHITE` y `BLACK` sus dos opciones, en plural como se nombran los bandos en ajedrez.

## OPPONENT

La etiqueta del selector del rival de la partida. Sus opciones son `ENGINE_OPPONENT`, la máquina, y `LOCAL_OPPONENT`, dos personas en el mismo dispositivo; `ENGINE` es el selector del motor concreto cuando se juega contra la máquina.

## LOCAL_*

La partida cara a cara: dos personas juegan en el mismo móvil, puesto entre las dos, así que los textos no hablan al jugador sino a los bandos («mueven las blancas», «las negras abandonan»). `LOCAL_GAME` es su título; `LOCAL_INTRO` explica, al configurarla, que las piezas negras se ven del revés para quien se sienta enfrente.

## LEGACY_ENGINE

El nombre visible del rival original, conservado como alternativa al motor Stockfish.

## ELO

La etiqueta de la fuerza configurada para Stockfish. Se mantiene como «ELO».

## REVIEWING

Estado: el jugador ha retrocedido para volver a ver jugadas ya hechas. Si en esa posición le toca a él, puede mover y la partida sigue desde ahí. Muy corto.

## RESIGNED

La partida ha terminado porque el jugador se ha rendido. Mismo tono seco que `CHECKMATE_*`.

## DRAW_*

`DRAW_AGREED` es el final en tablas aceptadas por los dos bandos. `DRAW_DECLINED` avisa de que la máquina no ha aceptado las tablas que le ha propuesto el jugador y la partida sigue.

## OFFER_DRAW

Botón con el que el jugador propone tablas a su rival. Es la etiqueta accesible de un botón con icono.

## GO_TO_START

Llevar el tablero a la posición inicial de la partida para repasarla. No deshace ninguna jugada ni empieza otra partida.

## NEW_MATCH

Ir a configurar otra partida. Es también el botón principal del inicio de la sección. La partida que se deja queda guardada en la lista.

## EVALUATION

La etiqueta accesible de la barra de dos colores que muestra qué bando va con ventaja según el motor. Se lee seguida de la cifra, por ejemplo «+1.3» o «M3», que no se traduce.

## CAPTURED_PIECES

La etiqueta accesible de la fila de piezas que un bando le ha comido al otro. «Capturadas» en el sentido del ajedrez.

## SHOW_ANALYSIS

Casilla de la página de partida nueva: si esa partida lleva encima del tablero la barra de evaluación del motor. Viene marcada según el ajuste del mismo nombre, y cambiarla aquí solo afecta a la partida que empieza.

## START_POSITION*

La posición desde la que empieza la partida nueva, pegada como FEN; si se deja vacía, se empieza desde la posición inicial. `START_POSITION_INTRO` es la explicación bajo el título.

## FEN_UNREADABLE

El FEN pegado no se pudo interpretar. «FEN» no se traduce ni se explica.

## ILLEGAL_MOVE

`{notation}` es la jugada en notación algebraica, tal como se escribe en el tablero: se copia sin traducir ni transliterar. Las comillas del original son parte del texto y se sustituyen por las que use el idioma de destino.

## UNFINISHED_*

Las partidas empezadas y no terminadas, en el inicio de la sección «Jugar». `UNFINISHED_NONE` es el aviso cuando no hay ninguna.

## RESULT_*

La etiqueta con el resultado de una partida terminada en la lista de partidas, visto desde el jugador: ganada, perdida o tablas. `LOCAL_WINNER` es su equivalente cara a cara, que dice qué bando ganó.

## SAVE_POSITION*

Guardar la posición que se ve en el tablero de una partida, para tenerla en la lista de posiciones. `SAVE_POSITION` es el botón y el título de la ventana, y `SAVE_POSITION_CONFIRM` el botón que la guarda. «Vincular» es dejar anotado de qué partida salió; «explorar» es mover piezas por probar, sin que esas jugadas cuenten en la partida.

## VISIBILITY*

Quién puede ver y usar una posición guardada. `VISIBILITY` es el título del selector y el resto sus opciones: la del perfil, que copia el ajuste general de la cuenta (`VISIBILITY_PROFILE_LEVEL` dice entre paréntesis cuál es), y las tres propias. `VISIBILITY_NOBODY_HINT` explica que «nadie» esconde de quién es la posición, no la posición en sí. Las tres opciones propias salen también en los ajustes de la cuenta y en la lista de excepciones, así que no pueden nombrar la posición.

## GAME_VISIBILITY*

Lo mismo que `VISIBILITY*`, para una partida que ha jugado quien mira: decide si los demás ven su nombre en ella. `GAME_VISIBILITY` es el título del selector, y `GAME_VISIBILITY_WAITING` lo sustituye mientras la partida no ha llegado al servidor.

## LINEAGE_*

De dónde viene una partida o una posición: la posición salió de una partida, que a su vez pudo empezar en otra posición, y así hasta la primera. Se enseña como una lista, de lo más reciente a lo más antiguo. `LINEAGE_SOURCE_GONE` avisa de que la partida se borró con la cuenta de su dueño.

## VERSUS

Los dos jugadores de una partida. `{white}` y `{black}` son nombres de usuario, el del motor o uno de los `PLAYER_*`, y se copian tal cual.

## PLAYER_*

Lo que se pone en el sitio del nombre de un jugador: la propia persona, alguien que ha decidido no mostrar su nombre y quien juega cara a cara sin cuenta. Tienen que poder ir dentro de `VERSUS`.

## IMPORT_*

La página donde se importan partidas de un fichero PGN o se guarda una posición a partir de un FEN. «FEN» y «PGN» no se traducen. Primero se buscan las partidas del texto, después se elige cuáles importar y al final se guardan en el dispositivo.

«Cabecera» es cada dato que un PGN lleva al principio de una partida (fecha, jugadores, torneo). `IMPORT_GAP_*` pide qué otra cabecera usar cuando falta la fecha o un nombre; `IMPORT_HEADER` es la etiqueta de ese selector e `IMPORT_HEADER_NONE` su opción vacía.

`IMPORT_ALL`, `IMPORT_FIRST` e `IMPORT_LAST` son las tres opciones de `IMPORT_SCOPE`, y se refieren a partidas; `IMPORT_COUNT` es el campo con el número. En `IMPORT_ROOM`, «Todas» es la opción `IMPORT_ALL` y tiene que traducirse igual. En `IMPORT_FAILURE_*`, `{token}` es el texto del fichero que falla y se copia tal cual.

## RESULT_UNKNOWN

Una partida importada cuyo fichero no dice cómo acabó. Ocupa el mismo sitio que `RESULT_*`.

## EXPORT_*

Descargar una partida o una posición como fichero PGN. `EXPORT_WITH_GAME` descarga las jugadas de la partida de la que salió la posición, sólo hasta esa posición.

## FRIEND*

Jugar contra un amigo de la cuenta. `FRIEND_OPPONENT` es una opción de `OPPONENT`, junto a `ENGINE_OPPONENT` y `LOCAL_OPPONENT`; `FRIEND` es la etiqueta del selector del amigo, una palabra.

## SIDE_RANDOM

La tercera opción de `SIDE`, junto a `WHITE` y `BLACK`: el color se sortea.

## CLOCK*

El tiempo de una partida con un amigo. `CLOCK` es la etiqueta del selector y `CLOCK_MINUTES`, `CLOCK_HOURS` y `CLOCK_DAYS` sus opciones: minutos y horas son el total de cada jugador para toda la partida, y los días, el plazo de cada jugada.

`CLOCK_BONUS` es el selector del tiempo extra. `CLOCK_INCREMENT` es el incremento Fischer (se suma tras cada jugada) y `CLOCK_DELAY` el retardo, «delay» en inglés (los primeros segundos de cada turno no cuentan): son los términos de los relojes de ajedrez. Los dos se escriben también detrás de `CLOCK_MINUTES` o `CLOCK_HOURS`, tras un punto medio.

## FEN_OVER

En la posición pegada ya hay mate, ahogado o tablas, así que no se puede jugar desde ella.

## INVITE, INVITATION*

Invitar a un amigo a jugar una partida. `INVITE` es el botón que envía la invitación. `INVITATIONS_RECEIVED` e `INVITATIONS_SENT` son los títulos de dos listas: las que esperan la respuesta de quien lee y las que esperan la del amigo. `INVITATION_ACCEPT` e `INVITATION_DECLINE` son los botones de respuesta; el primero empieza la partida. `INVITATION_SIDE` dice con qué color juega quien lee. `INVITATION_WAITING` sale al aceptar una partida con reloj, mientras `{username}`, que es quien invitó, confirma que sigue ahí. `INVITATION_OFFLINE` lo dice cuando esa persona no tiene la aplicación abierta: los dos tienen que estar para empezar. `INVITATION_RIVAL_BUSY` e `INVITATION_BUSY` explican por qué no se puede empezar otra partida con reloj: ya está jugando una, respectivamente, `{username}` o quien lee.

## LIVE_*

Una partida con un amigo que se juega en directo. `LIVE_GAMES` es el título de la lista de las que están en curso. `LIVE_RIVAL_TURN` dice que mueve el rival, y su pareja, cuando mueve quien lee, es `YOUR_MOVE`.

`LIVE_COPY_DATE` sale sin conexión, cuando se ve la última copia de la partida que guarda el dispositivo: dice de cuándo es, porque puede haber jugadas posteriores. `{date}` son la fecha y la hora, ya con el formato del idioma («25 dic 2026, 18:04»).

`LIVE_RESIGNED_WON` y `LIVE_TIMEOUT_*` cuentan cómo acabó, a quien lee: primero qué ha pasado y después el resultado, como en `CHECKMATE_WON` y `CHECKMATE_LOST`. `LIVE_TIMEOUT_DRAWN` es la regla que da tablas cuando a un jugador se le acaba el tiempo y con las piezas del otro es imposible dar mate.

`LIVE_ABANDONED_*` son los finales en que uno de los dos se fue y el otro reclamó la victoria: `LIVE_ABANDONED_WON` lo lee quien se quedó, y `LIVE_ABANDONED_LOST`, quien se fue.

`LIVE_DRAW_*` son las tablas que propone uno de los dos: `LIVE_DRAW_RECEIVED` lo lee quien tiene que contestar, y `LIVE_DRAW_SENT` y `LIVE_DRAW_DECLINED`, quien las propuso. Los `*_ERROR` son avisos breves.

## LIVE_OFFLINE, LIVE_OFFLINE_RETRYING

Aviso que sale en una partida con reloj cuando se corta la conexión, con el botón «Reintentar» al lado. `{time}` son los minutos y segundos que lleva cortada y va subiendo. `LIVE_OFFLINE` avisa además de que el tiempo de la partida no se para. `LIVE_OFFLINE_RETRYING` la sustituye un momento al pulsar el botón.

## RIVAL_*

Junto al nombre del rival, en una sola línea estrecha, cuando no está mirando la partida: `RIVAL_AWAY` si está en otra parte de la aplicación, en otra pestaña o en otra aplicación, y `RIVAL_OFFLINE` si ha perdido la conexión o la ha cerrado.

## UNDO_*

En una partida con un amigo se puede pedir deshacer la última jugada propia para jugar otra en su lugar; el rival acepta o no. Se llama siempre «deshacer jugada», nunca «variante», que en ajedrez es otra cosa. Quien lo pide propone ya la jugada nueva; el rival no la ve hasta que acepta. `{san}` es la jugada nueva y `{original}` la que se deshace, las dos en notación de ajedrez, que se copia tal cual. `{time}` son minutos y segundos.

`UNDO_HINT`, `UNDO_SPENT`, `UNDO_TOO_SOON` y `UNDO_SHORT_OF_TIME` salen al volver atrás hasta la jugada propia: si se puede pedir deshacerla o por qué no. `UNDO_DRAFT`, `UNDO_COST` y el botón `UNDO_ASK` son la confirmación antes de pedirlo, y `UNDO_SENT` lo lee después quien lo pidió. `UNDO_RECEIVED`, `UNDO_BONUS` y los botones `UNDO_DECLINE` y `UNDO_ACCEPT` los lee el rival. `UNDO_WAIT`, los dos.

## LIVE_UNDO_*

La misma petición de deshacer una jugada en la línea de estado de la partida: `LIVE_UNDO_SENT` y `LIVE_UNDO_REFUSED` los lee quien lo pidió, y `LIVE_UNDO_RECEIVED`, quien tiene que contestar. Los `*_ERROR` son avisos breves.

## CLAIM_*

El rival se ha ido en su turno. `CLAIM_WAIT` cuenta atrás hasta que se puede ganar por su ausencia, con `{time}` en minutos y segundos. Al llegar a cero la sustituyen `CLAIM_READY` y el botón `CLAIM_VICTORY`.

## MOVE_TOOK

En una partida por días, junto al nombre de cada jugador: cuánto tardó en hacer su última jugada hasta la que se ve en el tablero. Hay muy poco sitio. `{time}` ya viene escrito en el idioma, con uno o dos números y sus unidades abreviadas («1d 3h», «12min»).

## CLOCK_LEFT

Lo que queda para mover en una partida por días, dentro del reloj: hay muy poco sitio. `d` y `h` son las abreviaturas de día y hora.

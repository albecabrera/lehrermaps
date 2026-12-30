Actuá como director de arte, diseñador de animación y desarrollador frontend sénior. Rediseñá el portal de bienvenida de LehrerMaps tomando el screenshot adjunto como punto de partida.

## Objetivo

Crear una entrada cinematográfica de 3–5 segundos, con una duración objetivo de 4 segundos. Debe sentirse como una pequeña escena animada de alta calidad: educativa, elegante, cálida y memorable.

No quiero una página estática con efectos decorativos. Quiero personajes que actúen, una composición con profundidad y una secuencia con principio, desarrollo y cierre.

Implementá el resultado en la aplicación existente, no solamente una propuesta visual.

## Antes de modificar

Identificá el componente real de bienvenida, su navegación, los recursos gráficos y el sistema de animación existente. Reutilizá lo que corresponda; no crees otro sistema paralelo ni agregues dependencias sin necesidad.

Limitá los cambios al portal y sus recursos. Conservá autenticación, personalización del saludo y navegación. No ejecutes builds.

## Dirección visual: «El patio cobra vida»

Conservá la fotografía real de la escuela como protagonista y vínculo emocional. No sustituyas el edificio por una escuela inventada ni uses el screenshot completo como fondo: localizá la fotografía original.

Transformá el marco actual en un escenario amplio y envolvente:

- Fotografía con tratamiento de color coherente y contraste controlado.
- Azul índigo y violeta como identidad, blanco cálido para textos y acentos lima/coral dosificados.
- Profundidad mediante capas, luz y sombras de contacto.
- Tipografía de alta calidad, jerarquía clara y espacios generosos.
- Menos etiquetas enormes sobre la fachada; más integración visual.

Evitá el aspecto de plantilla tecnológica: nada de neón excesivo, lluvia de partículas, cristal por todas partes o elementos que compitan por atención.

## Guion de animación: 4 segundos

**0,00–0,65 s — Apertura.**
El patio aparece mediante una revelación suave de luz y un acercamiento muy leve. La arquitectura permanece estable: nada de deformar la fotografía ni simular una cámara 3D imposible.

**0,65–1,70 s — El robot despierta.**
Un robot original, con volumen y acabado cuidado, enciende sus ojos, inclina la cabeza y saluda con un brazo articulado. Una breve señal luminosa inicia la aparición de los símbolos educativos.

Debe haber anticipación, acción y asentamiento: no basta con mover una imagen rígida de arriba abajo.

**1,20–2,80 s — Los conocimientos entran en escena.**
Los símbolos aparecen siguiendo una secuencia dirigida, con recorridos cortos y una jerarquía clara. Python y Java se reconocen inmediatamente. Las materias adquieren símbolos propios.

No hagas girar todo a la vez ni uses órbitas interminables.

**1,90–3,30 s — El corredor atraviesa el primer plano.**
Un personaje deportivo bien construido da dos o tres zancadas y desacelera hasta una postura final equilibrada. Coordiná brazos, piernas, torso y contacto de los pies con el suelo. Añadí una sombra coherente y un rastro muy breve, sin tapar el edificio ni los textos.

Debe correr de verdad: no deslizar una figura inmóvil.

**3,30–4,00 s — Composición final.**
Los elementos se acomodan, el saludo adquiere protagonismo y el botón de acceso queda visualmente destacado. La escena termina en una portada limpia y utilizable, no vuelve a empezar automáticamente.

## Iconos y personajes

**Python y Java**
Sustituí los grandes bloques de texto por sus logotipos oficiales, obtenidos de fuentes oficiales y usados conforme a sus condiciones. Conservá proporciones y colores; no los recrees con IA, emojis ni aproximaciones. Java no es JavaScript. Incluí nombres accesibles y etiquetas secundarias cuando ayuden a entenderlos.

**Spanisch**
Diseñá un emblema propio que combine conversación y lengua: por ejemplo, dos bocadillos con «ñ» y «¿». Debe representar el español y su diversidad, no limitarse a una bandera.

**Informatik**
Usá un símbolo original de pensamiento computacional: nodos conectados y un pequeño núcleo con «</>». Evitá el cliché del hacker encapuchado.

**Sport**
Creá un símbolo dinámico de atletismo —curva de pista, movimiento y cronómetro— que dialogue visualmente con el corredor.

**Mathematik**
Conservá la materia presente en la referencia e integrala con una forma geométrica o construcción matemática elegante.

El robot, el corredor y los símbolos educativos deben compartir materiales, iluminación y lenguaje visual. Los logotipos oficiales mantienen su identidad.

## Experiencia y accesibilidad

- Conservá la interfaz en alemán: «Hallo [nombre]», «Weiter zur App» y las materias.
- El nombre debe seguir siendo dinámico, nunca quedar fijado a Cabrera.
- «Weiter zur App» debe estar visible y funcionar desde el primer momento. La animación no puede obligar a esperar.
- Incluí «Animation überspringen».
- Reproducí la secuencia una sola vez por sesión; permití repetirla voluntariamente.
- Respetá `prefers-reduced-motion`: composición final estática, sin movimientos de cámara.
- Sin sonido automático, destellos ni movimiento perpetuo.
- Conservá foco visible, navegación por teclado y textos legibles.
- En móvil, recomponé la escena; no reduzcas simplemente toda la versión de escritorio.

## Implementación y calidad

Elegí la técnica según el proyecto: SVG articulado, animación por fotogramas clave o la herramienta de animación ya instalada. No impongas un motor 3D pesado si no aporta una mejora visible.

Priorizá animaciones fluidas de transformaciones y opacidad, recursos optimizados y ausencia de saltos de diseño. Si un recurso falla, el saludo y el acceso a la app deben seguir funcionando.

No presentes personajes provisionales como resultado terminado. Si faltan recursos visuales de calidad, identificá exactamente cuáles y preparalos o explicá la limitación.

## Validación y entrega

Verificá la secuencia completa en escritorio y móvil, la entrada inmediata a la app, la opción de omitir, el movimiento reducido y la ausencia de errores de consola.

Mostrá una grabación o previsualización real de los cuatro segundos y una captura de la composición final. Si no podés registrar la animación, indicá qué comprobaste realmente.

Entregá los cambios implementados, los recursos utilizados y sus fuentes, y un resumen breve de las comprobaciones. No afirmes que el resultado es «premium» sin mostrarlo.

Criterio final: debe sentirse como una escena diseñada específicamente para LehrerMaps y esta escuela, no como un conjunto de pegatinas animadas.

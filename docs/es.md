# Orvibo

Controle los enchufes Wi-Fi **Orvibo S20** (aplicación WiWo) desde Gladys, mediante su protocolo
UDP local: sin cuenta Orvibo ni nube. Cada enchufe se convierte en un interruptor en Gladys, y una
pulsación en su propio botón se ve al instante.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** Esta integración habla el
> protocolo de la biblioteca python-orvibo que usa Home Assistant, trama por trama, y se ha probado
> contra un enchufe simulado que responde los mismos bytes. Díganos cómo funciona con el suyo:
> https://github.com/guim31/gladys-orvibo/issues

## Lo que necesita

- Gladys 5.2 o posterior.
- Enchufes Orvibo S20 configurados en su Wi-Fi (2,4 GHz) con la aplicación WiWo, en la misma red
  local que Gladys.
- El puerto UDP 10000 sin filtrar entre Gladys y los enchufes.

## Instalación

1. En Gladys, abra **Integraciones** e instale **Orvibo** desde la tienda (o **Instalar desde
   GitHub** con `https://github.com/guim31/gladys-orvibo`).
2. Abra la pestaña **Descubrir**: Gladys difunde la petición de descubrimiento de Orvibo en la red y
   lista los enchufes que responden. Añada los que quiera.
3. ¿No se encuentra un enchufe (otra subred, difusión filtrada)? Introduzca su dirección IP en
   **Direcciones IP de los enchufes Orvibo** y lance **Buscar enchufes Orvibo**. Asígnele una
   dirección fija en su router.

Ajustes:

- **Descubrimiento automático**: activado por defecto. Desactívelo para usar solo las direcciones
  introducidas.
- **Direcciones IP de los enchufes Orvibo**: opcional, separadas por comas. Un enchufe que no
  responde a ninguna búsqueda puede indicarse con su dirección MAC:
  `192.168.1.41=AC:CF:23:12:34:56` (impresa en el enchufe o mostrada en la aplicación WiWo).
- **Intervalo de actualización**: frecuencia de lectura de cada enchufe añadido (5 s, 10 s, 30 s o
  1 min).
- **Idioma de los nombres de funciones**: se usa al añadir un enchufe.

## Los dispositivos en Gladys

Cada enchufe añadido tiene una función, **Encendido/apagado** (un interruptor). Su nombre es
«Enchufe Orvibo» seguido del final de su dirección MAC; cámbielo en Gladys si lo desea.

La integración se suscribe a cada enchufe al leerlo: el enchufe informa entonces por sí mismo de
una pulsación en su botón, y Gladys la muestra en un segundo. Un cambio del que el enchufe no
informa se ve en la lectura siguiente. La insignia de cada enchufe indica si responde (local) o no
(inaccesible).

El S20 no mide nada más: ni potencia, ni energía, ni temperatura.

## Widget del panel

**Enchufes Orvibo**: todos los enchufes de un vistazo, con su estado (encendido, apagado, no
responde), y un botón **Apagar todo** (con confirmación) para cuando sale de casa o se va a dormir.

Ajustes del widget: **Enchufes mostrados** (vacío para todos, 10 como máximo) y **Mostrar el botón
Apagar todo**.

## Escenas

### Desencadenantes

- **Un enchufe Orvibo deja de responder**: sin respuesta del enchufe desde hace 90 segundos, o tres
  intervalos de actualización si es más largo (desenchufado, corte de luz, Wi-Fi perdido). Filtro
  opcional por enchufe; la variable `name` contiene su nombre.
- **Un enchufe Orvibo vuelve a responder**: el enchufe vuelve tras dejar de responder.

No se desencadena nada para un enchufe que ya era inaccesible al iniciarse la integración.

### Acciones

- **Conmutar un enchufe Orvibo**: lo apaga si está encendido y lo enciende si está apagado, según
  el estado leído en el propio enchufe en ese momento. Salida: `on`.

Encender o apagar un enchufe se hace con la acción de escena habitual de Gladys sobre su función.

### Ideas de escenas

- Un botón Zigbee: **Conmutar un enchufe Orvibo** de la lámpara del salón.
- **Un enchufe Orvibo deja de responder** en el enchufe del congelador: enviar un mensaje.

## Solución de problemas

- **No aparece en Descubrir**: compruebe que el enchufe está en la misma red que Gladys e
  introduzca su dirección IP en los ajustes; si sigue sin responder a una búsqueda, añada `=MAC`
  tras la dirección.
- **«El enchufe no responde»**: el enchufe está desenchufado, fuera del alcance del Wi-Fi o tiene
  una nueva dirección IP; mientras un enchufe no responde, la integración lo vuelve a buscar cada
  10 minutos. Una dirección fija en el router lo evita.
- Registros: configure `LOG_LEVEL=debug` en la integración para ver cada intercambio.

## Límites

- Solo red local: la nube de Orvibo nunca se usa, y los enchufes deben configurarse primero con la
  aplicación WiWo.
- Solo los enchufes S20 (y otros enchufes Orvibo WiWo que hablan el mismo protocolo). El mando
  infrarrojo AllOne y los dispositivos Orvibo más recientes (HomeMate, pasarelas ZigBee) no son
  compatibles.
- Los temporizadores y cuentas atrás siguen en la aplicación WiWo.
- El protocolo local no está cifrado: cualquier persona en su red puede controlar los enchufes, como
  con la aplicación WiWo.
- Desarrollada sin el hardware (véase más arriba).

Orvibo y WiWo son marcas de Orvibo. Esta integración no está afiliada a Orvibo ni respaldada por
Orvibo. Protocolo: python-orvibo de happyleavesaoc (MIT), usado por Home Assistant.

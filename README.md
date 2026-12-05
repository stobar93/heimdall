# Heimdall

Bloqueador de apps y sitios web personal para Android, pensado para que su propio dueño no pueda desactivarlo en un impulso.
Hecho para un Galaxy S23 Ultra (SM-S918B) con Android 16 / One UI 8.5. Interfaz en React Native (TypeScript); todo lo que
bloquea y protege está en Kotlin.

## Cómo funciona

- **Listas de bloqueo.** Biblioteca de listas: cada una tiene apps (elegidas de las instaladas), sitios web (catálogo o
  dominio escrito) y pantallas (huellas). Una lista no bloquea sola: la activa una sesión.
- **Sesiones.** Activan una o varias listas: una sola vez (ahora, con una duración, o más tarde) o cada semana según sus
  horarios. Endurecer siempre es inmediato. Quitar algo de una lista se aplica en la próxima sesión que la use (al
  instante si la lista no está activa). Cancelar una sesión única que aún no empezó es inmediato; una en curso solo se
  puede alargar. Acortar o borrar una sesión recurrente espera 24 h.
- **Protección de Heimdall.** No es una lista: son las pantallas que protegen a Heimdall (administrador de dispositivo,
  info de la app, accesibilidad…) más la reactivación automática de la accesibilidad. Rige mientras haya **alguna lista
  activa**; sin ninguna, descansa y Heimdall se puede desactivar o desinstalar sin frase de emergencia.
- **Huellas de pantalla.** Una pantalla se reconoce por paquete + activity y, si la activity es genérica (Ajustes de One UI),
  por el conjunto de ids de sus vistas (≥ 75 % de coincidencia). Se graban con un asistente:
  eliges la app, navegas hasta la pantalla y tocas el botón flotante «Grabando huella» (se puede arrastrar), que
  la elige y te devuelve a Heimdall. Opcionalmente, una huella guarda un **encabezado**: un texto exacto que no está dentro de
  nada tocable (p. ej. el nombre de la app en su info de Ajustes). Entonces solo bloquea si coinciden la estructura y
  ese encabezado; sin encabezado no se lee ningún texto. En Huellas, «Proteger la info de Heimdall en Ajustes» abre
  esa pantalla y usa «Heimdall» como encabezado: se cierra solo la info de Heimdall, no la de otras apps. Las huellas se reutilizan entre listas.
- **Actualizaciones de One UI.** Si cambia la versión del sistema o el parche de seguridad, las huellas pasan a
  "sin verificar" (siguen bloqueando) y Heimdall avisa para revisarlas o volver a grabarlas.
- **Servicio de accesibilidad.** Manda a inicio al abrir una app bloqueada y cierra las pantallas protegidas.
- **Guardián** (servicio en primer plano + `WRITE_SECURE_SETTINGS`). Reactiva la accesibilidad al instante si la quitas,
  fuerza la hora automática, cambia el DNS privado según los horarios y lo revisa todo cada 5 minutos y en cada cambio de horario.
- **Cambio manual de hora.** Si el reloj salta más de 2 minutos respecto al reloj interno, todas las listas quedan activas 24 h.
- **Administrador de dispositivo.** Mientras está activo, Android no deja desinstalar la app, ni forzar su detención ni
  borrar sus datos. Con alguna lista activa, la pantalla de desactivarlo se cierra en cuanto Android la anuncia
  (`onDisableRequested`), venga de Ajustes o del botón Desinstalar, sin depender de la huella.
- **Bloqueo web con NextDNS (sin ocupar la VPN).** Con conexión, Heimdall crea en tu cuenta un perfil permisivo (bloquea
  anuncios) y un perfil por cada combinación de listas que puede coincidir en el tiempo, con sus dominios en la lista de
  bloqueo. Sin conexión solo cambia el host del DNS privado (`<id>.dns.nextdns.io`). La clave de la API se guarda cifrada
  con el Android Keystore.
- **Emergencia.** 12 palabras (lista BIP39 en español) pausan todo 30 minutos sin red: no se bloquea nada, el DNS pasa al
  perfil permisivo y puedes quitar el administrador y desinstalar. La frase usada se sustituye por una nueva. Nada en
  Heimdall borra datos.
- **No se bloquean** las opciones de desarrollador (decisión consciente: con depuración USB, adb puede quitar permisos).

## Compilar

Todo se compila y se prueba en local; el repo no usa GitHub Actions. Requiere Node 22, JDK 17 y el Android SDK
(`ANDROID_HOME` definido o `android/local.properties` con `sdk.dir=…`).

```sh
npm ci                                   # dependencias JS (una vez, o al cambiar package-lock.json)

# Pruebas
npx tsc --noEmit                         # tipos
npx jest                                 # pruebas JS
npx eslint .                             # estilo
(cd android && ./gradlew :app:testDebugUnitTest)   # pruebas del núcleo Kotlin (PolicyTest, ScreenMatcherTest)

# APK
(cd android && ./gradlew assembleRelease)
# -> android/app/build/outputs/apk/release/app-release.apk
```

> El APK de release se firma con la clave de depuración incluida en el repo. Basta para uso personal; usa siempre la
> misma para poder actualizar sin desinstalar.

## Instalación (desde el PC, una sola vez)

En el teléfono: desactiva **Bloqueador automático** (Ajustes › Seguridad y privacidad › Bloqueador automático) y activa
la Depuración USB. Luego:

```sh
PKG=dev.tobar.heimdall
adb install -r app-release.apk
adb shell pm grant $PKG android.permission.WRITE_SECURE_SETTINGS
# Accesibilidad: añade Heimdall a los servicios que ya tengas (separados por ":")
CUR=$(adb shell settings get secure enabled_accessibility_services | tr -d '\r')
NEW="$PKG/$PKG.service.BlockerAccessibilityService"
[ "$CUR" = "null" ] || [ -z "$CUR" ] && SVC="$NEW" || SVC="$CUR:$NEW"
adb shell settings put secure enabled_accessibility_services "$SVC"
adb shell settings put secure accessibility_enabled 1
adb shell am start -n $PKG/.MainActivity
```

Después, en la app:

1. Sigue el camino al Bifröst: frase de emergencia (anótala en papel) y **administrador de dispositivo**. El
   administrador se activa desde el teléfono; mientras tanto Heimdall graba la huella de esa pantalla y la añade a la
   protección solo si la activación funciona.
2. Permite notificaciones y pulsa "Batería sin restricciones". En Ajustes › Batería › Límites de uso en segundo plano,
   añade Heimdall a **Apps que nunca se suspenden**.
3. Bloqueo web: pega tu clave de API de NextDNS (my.nextdns.io › Cuenta › API) y sincroniza.
4. Si quieres proteger más pantallas, grábalas y márcalas con «Usar para proteger a Heimdall» en *Huellas de pantalla*:
   por ejemplo *Aplicaciones › Heimdall* (info de la app) y *Accesibilidad › Aplicaciones instaladas › Heimdall*.
5. Vuelve a activar el Bloqueador automático si quieres.

## Desinstalar

Cuando no hay ninguna lista activa: Ajustes › Seguridad › Administradores de dispositivo › Heimdall › Desactivar, y
desinstala normalmente. Con una lista activa: Heimdall › Emergencia › escribe las 12 palabras › "Quitar administrador".
Tus datos no se tocan.

## Limitaciones conocidas

- El modo seguro desactiva apps de terceros; Heimdall se reactiva al volver al arranque normal.
- Con la depuración USB activa, un PC con adb puede revocar permisos.
- Falta comprobar en el S23 si el DNS privado se aplica mientras otra VPN está activa (depende de la VPN).
- Una huella de "info de app" con ids de vistas puede coincidir con la info de cualquier app.

## Estructura

- `App.tsx`, `src/` – interfaz (pantallas en `src/screens`, puente en `src/native.ts`).
- `android/app/src/main/java/dev/tobar/heimdall/core` – reglas, almacenamiento, huellas, NextDNS, frase.
- `.../service` – accesibilidad, guardián, arranque, administrador.
- `.../rn` – módulo nativo `Heimdall` expuesto a React Native.

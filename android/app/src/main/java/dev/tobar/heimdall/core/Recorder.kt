package dev.tobar.heimdall.core

/**
 * Asistente de huellas: mientras está grabando, el servicio de accesibilidad guarda
 * las últimas pantallas distintas que vio (sin textos, solo paquete, activity e ids de vistas)
 * y muestra un botón flotante para terminar en la pantalla actual y volver a Heimdall.
 */
object Recorder {
    @Volatile var recording = false
        private set
    private val history = ArrayDeque<ScreenSnapshot>()
    private var marked: ScreenSnapshot? = null

    /** Si se muestra el botón flotante (no durante la activación del administrador en el onboarding). */
    @Volatile var withOverlay = false
        private set

    /** El servicio de accesibilidad escucha para mostrar u ocultar el botón flotante y actualizarlo. */
    @Volatile var listener: (() -> Unit)? = null

    @Synchronized
    fun start(overlay: Boolean = true) {
        withOverlay = overlay
        history.clear()
        marked = null
        recording = true
        listener?.invoke()
    }

    @Synchronized
    fun stop() {
        recording = false
        listener?.invoke()
    }

    /** Botón flotante: la pantalla actual queda elegida y se deja de grabar. */
    @Synchronized
    fun finishHere(): ScreenSnapshot? {
        marked = history.lastOrNull()
        recording = false
        listener?.invoke()
        return marked
    }

    @Synchronized
    fun capture(s: ScreenSnapshot) {
        if (!recording) return
        val last = history.lastOrNull()
        if (last != null && last.pkg == s.pkg && last.activity == s.activity && samePage(last, s)) {
            // Misma pantalla: nos quedamos con la versión con más ids (ya cargada del todo).
            if (s.viewIds.size >= last.viewIds.size) { history.removeLast(); history.addLast(s) }
            return
        }
        history.addLast(s)
        while (history.size > 8) history.removeFirst()
        listener?.invoke()
    }

    /** En activities genéricas (Ajustes) varias pantallas comparten activity: se separan por sus ids. */
    private fun samePage(a: ScreenSnapshot, b: ScreenSnapshot) =
        a.viewIds.isEmpty() || b.viewIds.isEmpty() || ScreenMatcher.jaccard(a.viewIds, b.viewIds) >= 0.5

    /** Pantalla más reciente (la que se guardaría al tocar el botón flotante). */
    @Synchronized
    fun latest(): ScreenSnapshot? = history.lastOrNull()

    /** Pantallas capturadas: la elegida con el botón flotante primero, luego la más reciente. */
    @Synchronized
    fun captures(): List<ScreenSnapshot> {
        val m = marked ?: return history.reversed()
        return listOf(m) + history.reversed().filter { it !== m }
    }
}

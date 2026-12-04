package io.github.stobar93.heimdall.core

/**
 * Asistente de huellas: mientras está grabando, el servicio de accesibilidad guarda
 * las últimas pantallas distintas que vio (sin textos, solo paquete, activity e ids de vistas).
 */
object Recorder {
    @Volatile var recording = false
        private set
    private val history = ArrayDeque<ScreenSnapshot>()

    @Synchronized
    fun start() {
        history.clear()
        recording = true
    }

    @Synchronized
    fun stop() {
        recording = false
    }

    @Synchronized
    fun capture(s: ScreenSnapshot) {
        if (!recording) return
        val last = history.lastOrNull()
        if (last != null && last.pkg == s.pkg && last.activity == s.activity) {
            // Misma pantalla: nos quedamos con la versión con más ids (ya cargada del todo).
            if (s.viewIds.size >= last.viewIds.size) { history.removeLast(); history.addLast(s) }
            return
        }
        history.addLast(s)
        while (history.size > 8) history.removeFirst()
    }

    /** Pantallas capturadas, la más reciente primero. */
    @Synchronized
    fun captures(): List<ScreenSnapshot> = history.reversed()
}

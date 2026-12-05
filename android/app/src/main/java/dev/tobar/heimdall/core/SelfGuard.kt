package dev.tobar.heimdall.core

/**
 * Reconoce las pantallas del sistema que tratan de Heimdall mismo: su info en Ajustes (y sus subpantallas:
 * almacenamiento, batería, permisos, notificaciones…), el diálogo de desinstalar (desde Ajustes o desde el launcher),
 * la pantalla de desactivar el administrador de dispositivo y la ficha de Heimdall en Accesibilidad.
 *
 * Es la única excepción a "nunca leer textos", y es estrecha: solo se busca el nombre de la propia app
 * (que no se traduce) y solo en Ajustes, el instalador de paquetes y el controlador de permisos.
 * Para distinguir la ficha de Heimdall de una lista que lo nombra (Ajustes › Aplicaciones, Accesibilidad,
 * Administradores…), el nombre tiene que estar en un encabezado: ningún ancestro suyo se puede tocar.
 * En una lista, la fila que contiene el nombre siempre se puede tocar.
 */
object SelfGuard {
    /** Lo mínimo que se necesita de un nodo de accesibilidad (permite probarlo sin Android). */
    interface Node {
        val text: String?
        val editable: Boolean
        val clickable: Boolean
        val parent: Node?
    }

    private const val MAX_DEPTH = 40

    fun isGuardedPackage(pkg: String): Boolean =
        pkg == "com.android.settings" ||
            pkg.startsWith("com.samsung.android.settings") ||
            pkg.contains("packageinstaller") ||
            pkg.endsWith(".permissioncontroller") ||
            pkg == "com.samsung.accessibility"

    /**
     * `matches` son los nodos que contienen el nombre de la app (findAccessibilityNodeInfosByText).
     * Devuelve true si alguno es exactamente el nombre y está en un encabezado (no en una fila de lista).
     */
    fun showsOwnScreen(matches: List<Node>, label: String): Boolean =
        matches.any { n -> !n.editable && n.text?.trim() == label && !insideTappable(n) }

    private fun insideTappable(n: Node): Boolean {
        var cur: Node? = n
        var depth = 0
        while (cur != null && depth < MAX_DEPTH) {
            if (cur.clickable) return true
            cur = cur.parent
            depth++
        }
        return false
    }
}

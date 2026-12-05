package dev.tobar.heimdall.core

/** Lo que el servicio de accesibilidad ve de la pantalla actual. */
/** headers: textos que no están dentro de nada tocable (encabezados, títulos), para huellas con encabezado. */
data class ScreenSnapshot(
    val pkg: String,
    val activity: String,
    val viewIds: Set<String>,
    val headers: List<String> = emptyList(),
)

/**
 * Compara la pantalla actual con las huellas guardadas.
 * Paquete + activity y, cuando la huella tiene ids de vistas, el parecido entre conjuntos de ids (Jaccard).
 * Solo si la huella tiene encabezado (elegido al grabarla) se exige además ese texto exacto en un encabezado.
 */
object ScreenMatcher {
    const val MIN_SIMILARITY = 0.75

    fun matches(fp: Fingerprint, s: ScreenSnapshot): Boolean {
        if (fp.pkg != s.pkg || fp.activity != s.activity) return false
        if (fp.header != null && fp.header !in s.headers) return false
        if (fp.viewIds.isEmpty()) return true
        return jaccard(fp.viewIds, s.viewIds) >= MIN_SIMILARITY
    }

    fun jaccard(a: Set<String>, b: Set<String>): Double {
        if (a.isEmpty() && b.isEmpty()) return 1.0
        val inter = a.count { it in b }
        val union = a.size + b.size - inter
        return if (union == 0) 0.0 else inter.toDouble() / union
    }

    /**
     * Activities "genéricas" que alojan muchas pantallas distintas (One UI / AOSP).
     * Para estas el asistente guarda también los ids de vistas.
     */
    fun isGenericActivity(activity: String): Boolean =
        activity.endsWith(".SubSettings") ||
            activity.endsWith(".Settings") ||
            activity.endsWith("SettingsActivity") ||
            activity.contains("SubSettings") ||
            activity.endsWith(".MainActivity")
}

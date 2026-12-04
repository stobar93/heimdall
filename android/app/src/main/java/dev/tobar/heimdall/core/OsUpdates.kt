package dev.tobar.heimdall.core

import android.content.ComponentName
import android.content.Context
import android.os.Build

/**
 * Detecta actualizaciones de One UI / Android. Tras una actualización, las huellas pasan a
 * "sin verificar" (siguen activas) y se pide al usuario revisarlas o volver a grabarlas.
 */
object OsUpdates {
    fun buildId(): String = "${Build.FINGERPRINT}|${Build.VERSION.SECURITY_PATCH}"

    /** Devuelve true si detectó un cambio de versión. */
    fun check(ctx: Context): Boolean {
        val store = Store.get(ctx)
        val current = buildId()
        val last = store.string(Store.LAST_BUILD)
        if (last == current) return false
        store.editState { it.put(Store.LAST_BUILD, current) }
        if (last == null) {
            // Primera ejecución: las huellas por defecto quedan asociadas a esta versión.
            stamp(ctx)
            return false
        }
        markUnverified(ctx)
        val missing = missingActivities(ctx)
        store.editState { it.put(Store.NEEDS_VERIFICATION, true) }
        val extra = when (missing.size) {
            0 -> ""
            1 -> " 1 pantalla ya no existe y hay que volver a grabarla."
            else -> " ${missing.size} pantallas ya no existen y hay que volver a grabarlas."
        }
        Notifier.alert(
            ctx, Notifier.ID_OS_UPDATE, "El sistema se actualizó",
            "Revisa las huellas de pantalla en Heimdall. Las anteriores siguen activas mientras tanto.$extra",
        )
        return true
    }

    private fun stamp(ctx: Context) {
        val store = Store.get(ctx)
        val build = buildId()
        store.writeConfig(store.config().let { c -> c.copy(fingerprints = c.fingerprints.map { if (it.build.isEmpty()) it.copy(build = build) else it }) })
    }

    private fun markUnverified(ctx: Context) {
        val store = Store.get(ctx)
        fun Config.unverified() = copy(fingerprints = fingerprints.map { it.copy(verified = false) })
        store.writeConfig(store.config().unverified())
        store.pending()?.let { store.writePending(it.copy(config = it.config.unverified())) }
    }

    /** Ids de huellas cuya activity ya no existe en el sistema. */
    fun missingActivities(ctx: Context): List<String> =
        Store.get(ctx).config().fingerprints.filter { !activityExists(ctx, it.pkg, it.activity) }.map { it.id }

    fun activityExists(ctx: Context, pkg: String, activity: String): Boolean = try {
        ctx.packageManager.getActivityInfo(ComponentName(pkg, activity), 0)
        true
    } catch (e: Exception) {
        false
    }

    /** El usuario confirmó que la huella sigue siendo válida. */
    fun markVerified(ctx: Context, id: String) {
        val store = Store.get(ctx)
        val build = buildId()
        fun Config.ok() = copy(fingerprints = fingerprints.map { if (it.id == id) it.copy(verified = true, build = build) else it })
        store.writeConfig(store.config().ok())
        store.pending()?.let { store.writePending(it.copy(config = it.config.ok())) }
        if (store.config().fingerprints.all { it.verified }) store.editState { it.put(Store.NEEDS_VERIFICATION, false) }
    }
}

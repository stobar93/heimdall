package dev.tobar.heimdall.core

import android.content.Context
import android.os.SystemClock
import android.util.Log
import java.util.UUID

/**
 * Captura la huella de la pantalla de administradores mientras el usuario activa a Heimdall
 * desde el onboarding. La huella solo se guarda si la activación funcionó (AdminReceiver.onEnabled).
 */
object AdminSetup {
    private const val TAG = "Heimdall"
    private const val WINDOW_MS = 3L * 60 * 1000
    @Volatile private var startedAt = 0L

    private fun withinWindow(): Boolean {
        val t = startedAt
        return t != 0L && SystemClock.elapsedRealtime() - t < WINDOW_MS
    }

    /** Mientras se graba la activación, la protección no bloquea esa pantalla. */
    fun inProgress(): Boolean = Recorder.recording && withinWindow()

    fun begin() {
        Recorder.start(overlay = false)
        startedAt = SystemClock.elapsedRealtime()
    }

    /**
     * El usuario volvió a Heimdall: se deja de grabar. Lo grabado se conserva unos minutos porque
     * el aviso de Android (onEnabled) puede llegar justo después de volver.
     */
    fun cancel() {
        if (startedAt != 0L) Recorder.stop()
    }

    /** Llamado desde AdminReceiver.onEnabled. Devuelve el id de la huella guardada, o null. */
    fun onAdminEnabled(ctx: Context): String? {
        // Activado por adb o fuera del onboarding: no hay pantalla que capturar.
        if (!withinWindow()) return null
        val shot = Recorder.captures().firstOrNull { it.activity.isNotEmpty() }
        startedAt = 0L
        Recorder.stop()
        if (shot == null) {
            Log.w(TAG, "Administrador activado sin pantalla capturada")
            return null
        }
        val fp = Fingerprint(
            id = "fp-admin-" + UUID.randomUUID().toString().take(8),
            name = "Administrador de dispositivo",
            pkg = shot.pkg,
            activity = shot.activity,
            viewIds = if (ScreenMatcher.isGenericActivity(shot.activity)) shot.viewIds else emptySet(),
            build = OsUpdates.buildId(),
        )
        val store = Store.get(ctx)
        fun Config.withAdmin() = copy(fingerprints = fingerprints + fp, protection = protection + fp.id)
        store.writeConfig(Policy.currentConfig(ctx).withAdmin())
        store.pending()?.let { store.writePending(it.copy(config = it.config.withAdmin())) }
        store.editState { it.put(Store.ADMIN_FP, fp.id) }
        Log.i(TAG, "Huella del administrador guardada: ${fp.pkg}/${fp.activity}")
        return fp.id
    }

    /**
     * ¿Está guardada la huella de la pantalla de administradores?
     * Instalaciones anteriores (huella grabada a mano en la protección) cuentan como guardada.
     */
    fun screenSaved(ctx: Context): Boolean {
        val cfg = Policy.currentConfig(ctx)
        val id = Store.get(ctx).string(Store.ADMIN_FP)
        return if (id != null) cfg.fingerprint(id) != null else cfg.protectionFingerprints().isNotEmpty()
    }
}

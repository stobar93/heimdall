package io.github.stobar93.heimdall.core

import android.content.Context
import android.os.SystemClock
import android.provider.Settings

/**
 * Detecta cambios manuales de hora comparando el reloj de pared con el reloj monotónico.
 * Si la diferencia salta más de 2 minutos, todas las listas quedan activas 24 h.
 * Tras un reinicio el reloj monotónico vuelve a cero, así que se toma una referencia nueva.
 */
object TimeGuard {
    private const val TOLERANCE_MS = 2L * 60 * 1000
    private const val BOOT = "clockBoot"

    private fun bootCount(ctx: Context) =
        Settings.Global.getInt(ctx.contentResolver, Settings.Global.BOOT_COUNT, -1)

    fun resetBaseline(ctx: Context) {
        val offset = System.currentTimeMillis() - SystemClock.elapsedRealtime()
        val boot = bootCount(ctx)
        Store.get(ctx).editState { it.put(Store.CLOCK_OFFSET, offset); it.put(BOOT, boot) }
    }

    /** Devuelve true si detectó un salto y activó el congelamiento. */
    fun check(ctx: Context): Boolean {
        val store = Store.get(ctx)
        val now = System.currentTimeMillis()
        val offset = now - SystemClock.elapsedRealtime()
        val state = store.state()
        if (!state.has(Store.CLOCK_OFFSET) || state.optInt(BOOT, -2) != bootCount(ctx)) {
            resetBaseline(ctx)
            return false
        }
        val jumped = kotlin.math.abs(offset - state.getLong(Store.CLOCK_OFFSET)) > TOLERANCE_MS
        if (!jumped) return false
        store.editState {
            it.put(Store.CLOCK_OFFSET, offset)
            it.put(Store.FREEZE_UNTIL, now + Policy.FREEZE_MS)
            it.put(Store.MAINTENANCE_UNTIL, 0L) // mover la hora no alarga una pausa
        }
        return true
    }
}

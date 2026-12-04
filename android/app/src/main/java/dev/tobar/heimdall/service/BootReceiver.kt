package dev.tobar.heimdall.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import dev.tobar.heimdall.core.SecureSettings
import dev.tobar.heimdall.core.TimeGuard

/** Al arrancar el teléfono o actualizar la app: nueva referencia de reloj, ajustes y guardián. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED -> TimeGuard.resetBaseline(context)
        }
        SecureSettings.enforce(context)
        GuardService.start(context)
    }
}

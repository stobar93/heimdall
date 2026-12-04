package dev.tobar.heimdall.service

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import dev.tobar.heimdall.core.AdminSetup

/** Administrador de dispositivo clásico: mientras esté activo, Android no deja desinstalar la app. */
class AdminReceiver : DeviceAdminReceiver() {
    /** Activado desde el onboarding: se guarda la huella de la pantalla que se acaba de usar. */
    override fun onEnabled(context: Context, intent: Intent) {
        if (AdminSetup.onAdminEnabled(context) != null) BlockerAccessibilityService.refresh()
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        "Hazlo cuando no haya ninguna lista activa, o con la frase de emergencia dentro de Heimdall."

    companion object {
        fun component(ctx: Context) = ComponentName(ctx, AdminReceiver::class.java)
    }
}

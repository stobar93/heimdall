package dev.tobar.heimdall.service

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import dev.tobar.heimdall.core.AdminSetup
import dev.tobar.heimdall.core.Notifier
import dev.tobar.heimdall.core.Policy

/** Administrador de dispositivo clásico: mientras esté activo, Android no deja desinstalar la app. */
class AdminReceiver : DeviceAdminReceiver() {
    /** Activado desde el onboarding: se guarda la huella de la pantalla que se acaba de usar. */
    override fun onEnabled(context: Context, intent: Intent) {
        if (AdminSetup.onAdminEnabled(context) != null) BlockerAccessibilityService.refresh()
    }

    /**
     * Android llama aquí al abrir la pantalla de desactivar el administrador (desde Ajustes, o al tocar
     * Desinstalar). Con alguna lista activa, la pantalla se cierra al instante.
     */
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        if (Policy.protectionActive(context)) {
            Log.w(TAG, "Intento de desactivar el administrador con una lista activa")
            BlockerAccessibilityService.instance?.blockAdminRemoval()
        }
        return "Hazlo cuando no haya ninguna lista activa, o con la frase de emergencia dentro de Heimdall."
    }

    override fun onDisabled(context: Context, intent: Intent) {
        if (Policy.protectionActive(context)) {
            Notifier.alert(
                context, Notifier.ID_ADMIN_LOST, "Administrador desactivado",
                "Se quitó el administrador de Heimdall con una lista activa. Actívalo de nuevo desde Heimdall.",
            )
        }
    }

    companion object {
        private const val TAG = "Heimdall"
        fun component(ctx: Context) = ComponentName(ctx, AdminReceiver::class.java)
    }
}

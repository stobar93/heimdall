package io.github.stobar93.heimdall.service

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent

/** Administrador de dispositivo clásico: mientras esté activo, Android no deja desinstalar la app. */
class AdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        "Usa la frase de emergencia dentro de Heimdall para pausar la protección."

    companion object {
        fun component(ctx: Context) = ComponentName(ctx, AdminReceiver::class.java)
    }
}

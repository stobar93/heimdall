package dev.tobar.heimdall.core

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings
import android.util.Log
import dev.tobar.heimdall.service.BlockerAccessibilityService

/**
 * Restablece los ajustes protegidos. Necesita WRITE_SECURE_SETTINGS (se concede por adb).
 */
object SecureSettings {
    private const val TAG = "Heimdall"
    const val PRIVATE_DNS_MODE = "private_dns_mode"
    const val PRIVATE_DNS_SPECIFIER = "private_dns_specifier"

    fun canWrite(ctx: Context) =
        ctx.checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) == PackageManager.PERMISSION_GRANTED

    fun serviceComponent(ctx: Context) = ComponentName(ctx, BlockerAccessibilityService::class.java)

    fun isAccessibilityEnabled(ctx: Context): Boolean {
        val cr = ctx.contentResolver
        if (Settings.Secure.getInt(cr, Settings.Secure.ACCESSIBILITY_ENABLED, 0) != 1) return false
        val enabled = Settings.Secure.getString(cr, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
        val me = serviceComponent(ctx)
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    fun currentDnsHost(ctx: Context): String? {
        val cr = ctx.contentResolver
        if (Settings.Global.getString(cr, PRIVATE_DNS_MODE) != "hostname") return null
        return Settings.Global.getString(cr, PRIVATE_DNS_SPECIFIER)
    }

    /** Aplica todo lo que esté fuera de su sitio. */
    fun enforce(ctx: Context) {
        if (!canWrite(ctx)) {
            Log.w(TAG, "Falta WRITE_SECURE_SETTINGS")
            return
        }
        val maintenance = Policy.inMaintenance(ctx)
        try {
            if (!maintenance) {
                // Sin listas activas la protección descansa: se puede apagar la accesibilidad.
                // El guardián la vuelve a encender al empezar la siguiente ventana.
                if (Policy.protectionActive(ctx)) ensureAccessibility(ctx)
                ensureAutoTime(ctx)
            }
            ensureDns(ctx, DnsProfiles.hostFor(ctx))
        } catch (e: Exception) {
            Log.e(TAG, "No se pudo escribir en Settings", e)
        }
    }

    private fun ensureAccessibility(ctx: Context) {
        if (isAccessibilityEnabled(ctx)) return
        val cr = ctx.contentResolver
        val current = Settings.Secure.getString(cr, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
        val me = serviceComponent(ctx)
        val services = current.split(':').filter { it.isNotBlank() }.toMutableList()
        if (services.none { ComponentName.unflattenFromString(it) == me }) {
            services += me.flattenToString()
            Settings.Secure.putString(cr, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, services.joinToString(":"))
        }
        Settings.Secure.putInt(cr, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
        Log.i(TAG, "Servicio de accesibilidad reactivado")
    }

    private fun ensureAutoTime(ctx: Context) {
        val cr = ctx.contentResolver
        if (Settings.Global.getInt(cr, Settings.Global.AUTO_TIME, 1) != 1) Settings.Global.putInt(cr, Settings.Global.AUTO_TIME, 1)
        if (Settings.Global.getInt(cr, Settings.Global.AUTO_TIME_ZONE, 1) != 1) Settings.Global.putInt(cr, Settings.Global.AUTO_TIME_ZONE, 1)
    }

    /** host == null: no hay perfiles configurados, no tocamos el DNS. */
    private fun ensureDns(ctx: Context, host: String?) {
        if (host == null) return
        if (currentDnsHost(ctx) == host) return
        val cr = ctx.contentResolver
        Settings.Global.putString(cr, PRIVATE_DNS_SPECIFIER, host)
        Settings.Global.putString(cr, PRIVATE_DNS_MODE, "hostname")
        Log.i(TAG, "DNS privado -> $host")
    }
}

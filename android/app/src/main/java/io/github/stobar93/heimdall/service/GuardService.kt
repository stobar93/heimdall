package io.github.stobar93.heimdall.service

import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.database.ContentObserver
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.provider.Settings
import android.util.Log
import io.github.stobar93.heimdall.core.DnsProfiles
import io.github.stobar93.heimdall.core.Notifier
import io.github.stobar93.heimdall.core.OsUpdates
import io.github.stobar93.heimdall.core.Policy
import io.github.stobar93.heimdall.core.SecureSettings
import io.github.stobar93.heimdall.core.Store
import io.github.stobar93.heimdall.core.TimeGuard

/**
 * Guardián en primer plano: reacciona al instante cuando cambian los ajustes protegidos,
 * revisa todo cada 5 minutos y justo en cada cambio de horario de las listas.
 */
class GuardService : Service() {
    private lateinit var thread: HandlerThread
    private lateinit var handler: Handler

    private val tick = object : Runnable {
        override fun run() {
            enforceAll()
            handler.removeCallbacks(this)
            val now = System.currentTimeMillis()
            val boundary = Policy.nextBoundary(this@GuardService, now) - now + 1_000
            handler.postDelayed(this, minOf(PERIOD_MS, maxOf(1_000, boundary)))
        }
    }
    private val enforceSoon = Runnable { enforceAll() }

    private val observer by lazy {
        object : ContentObserver(handler) {
            override fun onChange(selfChange: Boolean, uri: Uri?) {
                handler.removeCallbacks(enforceSoon)
                handler.postDelayed(enforceSoon, 300)
            }
        }
    }

    private val timeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            handler.post {
                if (intent.action == Intent.ACTION_TIME_CHANGED) TimeGuard.check(context)
                BlockerAccessibilityService.refresh()
                handler.post(tick)
            }
        }
    }

    private val netCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            handler.postDelayed({ syncIfNeeded() }, 3_000)
        }
    }

    override fun onCreate() {
        super.onCreate()
        startInForeground()
        thread = HandlerThread("heimdall-guard").also { it.start() }
        handler = Handler(thread.looper)
        val cr = contentResolver
        listOf(
            Settings.Secure.getUriFor(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES),
            Settings.Secure.getUriFor(Settings.Secure.ACCESSIBILITY_ENABLED),
            Settings.Global.getUriFor(SecureSettings.PRIVATE_DNS_MODE),
            Settings.Global.getUriFor(SecureSettings.PRIVATE_DNS_SPECIFIER),
            Settings.Global.getUriFor(Settings.Global.AUTO_TIME),
            Settings.Global.getUriFor(Settings.Global.AUTO_TIME_ZONE),
        ).forEach { cr.registerContentObserver(it, false, observer) }

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_TIME_CHANGED)
            addAction(Intent.ACTION_TIMEZONE_CHANGED)
        }
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(timeReceiver, filter, RECEIVER_NOT_EXPORTED)
        else registerReceiver(timeReceiver, filter)
        try {
            getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(netCallback)
        } catch (e: Exception) {
            Log.w(TAG, "Sin callback de red", e)
        }
        handler.post { OsUpdates.check(this) }
        handler.post(tick)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (::handler.isInitialized) {
            if (intent?.action == ACTION_SYNC) handler.post { syncIfNeeded(force = true) }
            handler.post(tick)
        }
        return START_STICKY
    }

    private fun enforceAll() {
        try {
            TimeGuard.check(this)
            Policy.currentConfig(this) // aplica cambios pendientes cuyo retraso venció
            SecureSettings.enforce(this)
            BlockerAccessibilityService.refresh()
            updateNotification()
            syncIfNeeded()
        } catch (e: Exception) {
            Log.e(TAG, "Fallo en el guardián", e)
        }
    }

    private fun syncIfNeeded(force: Boolean = false) {
        val store = Store.get(this)
        if (!force && !store.bool(Store.NEXTDNS_SYNC_NEEDED)) return
        if (DnsProfiles.apiKey(this) == null) return
        val cm = getSystemService(ConnectivityManager::class.java)
        if (cm.activeNetwork == null) return
        if (DnsProfiles.sync(this) == null) SecureSettings.enforce(this)
    }

    private fun updateNotification() {
        val active = Policy.activeLists(this).filter { !it.locked }
        val text = when {
            Policy.inMaintenance(this) -> "Pausa de emergencia en curso"
            Policy.frozen(this) -> "Cambio de hora detectado: todas las listas activas 24 h"
            active.isEmpty() -> "Sin bloqueos en este momento"
            else -> "Bloqueando: " + active.joinToString(", ") { it.name }
        }
        if (text == lastText) return
        lastText = text
        getSystemService(android.app.NotificationManager::class.java).notify(Notifier.ID_GUARD, Notifier.guard(this, text))
    }
    private var lastText = ""

    override fun onDestroy() {
        contentResolver.unregisterContentObserver(observer)
        unregisterReceiver(timeReceiver)
        try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(netCallback) } catch (_: Exception) {}
        handler.removeCallbacksAndMessages(null)
        thread.quitSafely()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun startInForeground() {
        val n = Notifier.guard(this, "Protegiendo")
        if (Build.VERSION.SDK_INT >= 34) startForeground(Notifier.ID_GUARD, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(Notifier.ID_GUARD, n)
    }

    companion object {
        private const val TAG = "Heimdall"
        const val PERIOD_MS = 5L * 60 * 1000
        const val ACTION_SYNC = "io.github.stobar93.heimdall.SYNC"

        fun start(ctx: Context, action: String? = null) {
            try {
                ctx.startForegroundService(Intent(ctx, GuardService::class.java).setAction(action))
            } catch (e: Exception) {
                Log.w(TAG, "No se pudo iniciar GuardService", e)
            }
        }
    }
}

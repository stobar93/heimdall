package dev.tobar.heimdall.core

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import dev.tobar.heimdall.MainActivity

object Notifier {
    const val CHANNEL_GUARD = "guard"
    const val CHANNEL_ALERTS = "alerts"
    const val ID_GUARD = 1
    const val ID_OS_UPDATE = 2
    const val ID_ADMIN_LOST = 3

    fun channels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL_GUARD, "Protección activa", NotificationManager.IMPORTANCE_MIN))
        nm.createNotificationChannel(NotificationChannel(CHANNEL_ALERTS, "Avisos", NotificationManager.IMPORTANCE_DEFAULT))
    }

    fun openApp(ctx: Context): PendingIntent = PendingIntent.getActivity(
        ctx, 0,
        Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun guard(ctx: Context, text: String): Notification {
        channels(ctx)
        return Notification.Builder(ctx, CHANNEL_GUARD)
            .setContentTitle("Heimdall activo")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentIntent(openApp(ctx))
            .setOngoing(true)
            .build()
    }

    fun alert(ctx: Context, id: Int, title: String, text: String) {
        channels(ctx)
        val n = Notification.Builder(ctx, CHANNEL_ALERTS)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentIntent(openApp(ctx))
            .setAutoCancel(true)
            .build()
        try {
            ctx.getSystemService(NotificationManager::class.java).notify(id, n)
        } catch (e: SecurityException) {
            // Sin permiso de notificaciones: la app lo muestra al abrirse.
        }
    }
}

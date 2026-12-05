package dev.tobar.heimdall.service

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import dev.tobar.heimdall.MainActivity
import dev.tobar.heimdall.core.Recorder
import kotlin.math.abs

/**
 * Botón flotante del asistente de huellas. Se dibuja por encima de todo (ventana de accesibilidad,
 * no necesita el permiso de superposición) mientras se graba. Muestra la pantalla que se guardaría,
 * se puede arrastrar y, al tocarlo, elige esa pantalla, deja de grabar y vuelve a Heimdall.
 */
class RecordingOverlay(private val service: AccessibilityService) {
    private val wm = service.getSystemService(WindowManager::class.java)
    private var root: View? = null
    private var subtitle: TextView? = null
    private var params: WindowManager.LayoutParams? = null

    /** Llamar en el hilo principal cada vez que cambia el estado del grabador. */
    fun update() {
        if (!Recorder.recording || !Recorder.withOverlay) return hide()
        if (root == null) show()
        val s = Recorder.latest()
        subtitle?.text = if (s == null) "Navega hasta la pantalla" else
            "${s.activity.substringAfterLast('.')} · toca para guardar"
    }

    fun hide() {
        root?.let { runCatching { wm.removeView(it) } }
        root = null
        subtitle = null
    }

    private fun dp(v: Int) = (v * service.resources.displayMetrics.density).toInt()

    @SuppressLint("ClickableViewAccessibility")
    private fun show() {
        val title = TextView(service).apply {
            text = "● Grabando huella"
            setTextColor(Color.WHITE)
            textSize = 14f
        }
        val sub = TextView(service).apply {
            setTextColor(Color.parseColor("#E8D9A8"))
            textSize = 12f
        }
        val box = LinearLayout(service).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(10), dp(16), dp(10))
            background = GradientDrawable().apply {
                cornerRadius = dp(24).toFloat()
                setColor(Color.parseColor("#E61B1F2A"))
                setStroke(dp(2), Color.parseColor("#D4A84B"))
            }
            elevation = dp(8).toFloat()
            addView(title)
            addView(sub)
        }
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(16)
            y = service.resources.displayMetrics.heightPixels / 3
        }

        // Arrastrar para moverlo; un toque sin moverse termina la grabación.
        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        box.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = e.rawX; downY = e.rawY; startX = lp.x; startY = lp.y; moved = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - downX
                    val dy = e.rawY - downY
                    if (abs(dx) > dp(8) || abs(dy) > dp(8)) moved = true
                    if (moved) {
                        lp.x = startX + dx.toInt()
                        lp.y = startY + dy.toInt()
                        root?.let { runCatching { wm.updateViewLayout(it, lp) } }
                    }
                }
                MotionEvent.ACTION_UP -> if (!moved) finish()
            }
            true
        }

        wm.addView(box, lp)
        root = box
        subtitle = sub
        params = lp
    }

    private fun finish() {
        Recorder.finishHere()
        hide()
        service.startActivity(
            Intent(service, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
        )
    }
}

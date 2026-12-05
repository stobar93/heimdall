package dev.tobar.heimdall.service

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import dev.tobar.heimdall.core.AdminSetup
import dev.tobar.heimdall.core.BlockList
import dev.tobar.heimdall.core.Policy
import dev.tobar.heimdall.core.Recorder
import dev.tobar.heimdall.core.ScreenMatcher
import dev.tobar.heimdall.core.ScreenSnapshot
import dev.tobar.heimdall.core.SelfGuard
import dev.tobar.heimdall.core.Store

/**
 * Bloquea las apps de las listas activas y las pantallas que coinciden con sus huellas.
 * Detección: activity (de TYPE_WINDOW_STATE_CHANGED) y, si la huella lo pide, ids de vistas. Nunca textos.
 */
class BlockerAccessibilityService : AccessibilityService() {
    private val isActivityCache = HashMap<String, Boolean>()
    private var currentPkg = ""
    private var currentActivity = ""
    private var lastCheck = 0L
    private var lastToast = 0L
    private var cachedActive: List<BlockList> = emptyList()
    private var cachedActiveAt = 0L
    private var ignored: Set<String> = emptySet()
    private var label = "Heimdall"

    override fun onServiceConnected() {
        label = applicationInfo.loadLabel(packageManager).toString()
        ignored = buildSet {
            add(packageName)
            add("com.android.systemui")
            homePackage()?.let { add(it) }
        }
        GuardService.start(this)
    }

    private fun homePackage(): String? = packageManager.resolveActivity(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY,
    )?.activityInfo?.packageName

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        val type = event.eventType
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            val cls = event.className?.toString()
            if (cls != null && isActivity(pkg, cls)) {
                currentPkg = pkg
                currentActivity = cls
            } else if (pkg != currentPkg) {
                currentPkg = pkg
                currentActivity = ""
            }
        } else {
            // Cambios de contenido: limitamos a uno cada 250 ms.
            val t = SystemClock.uptimeMillis()
            if (t - lastCheck < 250) return
            lastCheck = t
        }
        if (pkg in ignored) return

        val recording = Recorder.recording
        val active = activeLists()
        val appList = active.firstOrNull { pkg in it.apps }
        if (appList != null && (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
                rootInActiveWindow?.packageName?.toString() == pkg)
        ) {
            kick("Bloqueada por la lista «${appList.name}»", back = false)
            return
        }

        // Las protecciones de Heimdall rigen mientras haya alguna lista activa.
        // Durante la activación del administrador desde el onboarding no se bloquea esa pantalla.
        val protecting = active.isNotEmpty() && !AdminSetup.inProgress()
        if (protecting && SelfGuard.isGuardedPackage(pkg) && showsOwnScreen(pkg)) {
            kick("Pantalla bloqueada por $PROTECTION_REASON", back = true)
            return
        }

        val cfg = Store.get(this).config()
        val protect = if (!protecting) emptyList()
        else cfg.protectionFingerprints().map { PROTECTION_REASON to it }
        val candidates = (active.flatMap { l -> l.fingerprints.mapNotNull { cfg.fingerprint(it)?.let { f -> "la lista «${l.name}»" to f } } } + protect)
            .filter { (_, f) -> f.pkg == pkg && f.activity == currentActivity }
        if (candidates.isEmpty() && !recording) return

        val needIds = recording || candidates.any { it.second.viewIds.isNotEmpty() }
        val root = rootInActiveWindow
        if (root != null && root.packageName?.toString() != pkg) return
        val snapshot = ScreenSnapshot(pkg, currentActivity, if (needIds && root != null) collectIds(root) else emptySet())
        if (recording && currentActivity.isNotEmpty()) Recorder.capture(snapshot)

        val hit = candidates.firstOrNull { (_, f) -> ScreenMatcher.matches(f, snapshot) } ?: return
        kick("Pantalla bloqueada por ${hit.first}", back = true)
    }

    private fun activeLists(): List<BlockList> {
        val t = SystemClock.uptimeMillis()
        if (t - cachedActiveAt > 5_000) {
            cachedActive = Policy.activeLists(this)
            cachedActiveAt = t
        }
        return cachedActive
    }

    private fun isActivity(pkg: String, cls: String): Boolean {
        val key = "$pkg/$cls"
        return isActivityCache.getOrPut(key) {
            try {
                packageManager.getActivityInfo(ComponentName(pkg, cls), 0)
                true
            } catch (e: Exception) {
                false
            }
        }
    }

    /** ¿La ventana activa es la info de Heimdall, su desinstalación o la de su administrador? */
    private fun showsOwnScreen(pkg: String): Boolean {
        val root = rootInActiveWindow ?: return false
        if (root.packageName?.toString() != pkg) return false
        val matches = root.findAccessibilityNodeInfosByText(label).orEmpty()
        if (matches.isEmpty()) return false
        return SelfGuard.showsOwnScreen(matches.map { A11yNode(it) }, label)
    }

    private class A11yNode(private val n: AccessibilityNodeInfo) : SelfGuard.Node {
        override val text get() = n.text?.toString()
        override val editable get() = n.isEditable
        override val clickable get() = n.isClickable
        override val parent: SelfGuard.Node? get() = n.parent?.let { A11yNode(it) }
    }

    private fun collectIds(root: AccessibilityNodeInfo): Set<String> {
        val out = HashSet<String>()
        val stack = ArrayDeque<AccessibilityNodeInfo>()
        stack.addLast(root)
        var visited = 0
        while (stack.isNotEmpty() && visited < 600) {
            val n = stack.removeLast()
            visited++
            n.viewIdResourceName?.let { out += it }
            for (i in 0 until n.childCount) n.getChild(i)?.let { stack.addLast(it) }
        }
        return out
    }

    private fun kick(message: String, back: Boolean) {
        if (back) performGlobalAction(GLOBAL_ACTION_BACK)
        performGlobalAction(GLOBAL_ACTION_HOME)
        val t = SystemClock.uptimeMillis()
        if (t - lastToast > 2000) {
            lastToast = t
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        }
    }

    /**
     * Android avisa (AdminReceiver.onDisableRequested) en cuanto se abre la pantalla de desactivar el
     * administrador, venga de donde venga. Se cierra sin esperar a reconocerla.
     */
    fun blockAdminRemoval() = kick("Pantalla bloqueada por $PROTECTION_REASON", back = true)

    /** El guardián avisa cuando cambian las listas activas. */
    fun invalidate() { cachedActiveAt = 0L }

    override fun onInterrupt() = Unit

    companion object {
        private const val PROTECTION_REASON = "la protección de Heimdall"
        @Volatile var instance: BlockerAccessibilityService? = null
            private set
        fun refresh() = instance?.invalidate()
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onDestroy() {
        instance = null
        super.onDestroy()
    }
}

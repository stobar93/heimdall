package dev.tobar.heimdall.rn

import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import dev.tobar.heimdall.core.AdminSetup
import dev.tobar.heimdall.core.Config
import dev.tobar.heimdall.core.DnsProfiles
import dev.tobar.heimdall.core.Fingerprint
import dev.tobar.heimdall.core.OsUpdates
import dev.tobar.heimdall.core.Policy
import dev.tobar.heimdall.core.Recorder
import dev.tobar.heimdall.core.RecoveryPhrase
import dev.tobar.heimdall.core.ScreenMatcher
import dev.tobar.heimdall.core.SecureSettings
import dev.tobar.heimdall.core.Store
import dev.tobar.heimdall.service.AdminReceiver
import dev.tobar.heimdall.service.BlockerAccessibilityService
import dev.tobar.heimdall.service.GuardService
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Puente entre la interfaz (React Native) y el núcleo nativo.
 * Los datos viajan como texto JSON para mantener el puente simple.
 * Todas las reglas (retraso de 24 h, autoprotección) se aplican aquí, nunca en JavaScript.
 */
class HeimdallModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "Heimdall"

    private fun guarded(promise: Promise, block: () -> Any?) {
        try {
            promise.resolve(block())
        } catch (e: Exception) {
            promise.reject("E_HEIMDALL", e.message ?: e.javaClass.simpleName, e)
        }
    }

    private fun background(promise: Promise, block: () -> Any?) {
        Thread { guarded(promise, block) }.start()
    }

    @ReactMethod
    fun getStatus(promise: Promise) = guarded(promise) {
        GuardService.start(ctx)
        val store = Store.get(ctx)
        val now = System.currentTimeMillis()
        val dpm = ctx.getSystemService(DevicePolicyManager::class.java)
        val pm = ctx.getSystemService(PowerManager::class.java)
        val state = store.state()
        JSONObject()
            .put("now", now)
            .put("accessibility", SecureSettings.isAccessibilityEnabled(ctx))
            .put("writeSecureSettings", SecureSettings.canWrite(ctx))
            .put("deviceAdmin", dpm.isAdminActive(AdminReceiver.component(ctx)))
            .put("batteryUnrestricted", pm.isIgnoringBatteryOptimizations(ctx.packageName))
            .put("maintenanceUntil", store.long(Store.MAINTENANCE_UNTIL))
            .put("freezeUntil", store.long(Store.FREEZE_UNTIL))
            .put("inMaintenance", Policy.inMaintenance(ctx, now))
            .put("frozen", Policy.frozen(ctx, now))
            .put("activeListIds", JSONArray(Policy.activeLists(ctx, now).map { it.id }))
            .put("activeSessionIds", JSONArray(Policy.activeSessions(Policy.currentConfig(ctx, now), now).map { it.id }))
            .put("protectionActive", Policy.protectionActive(ctx, now))
            .put("adminScreenSaved", AdminSetup.screenSaved(ctx))
            .put("onboardingDone", store.bool(Store.ONBOARDING_DONE))
            .put("pendingApplyAt", store.pending()?.applyAt ?: JSONObject.NULL)
            .put("needsVerification", store.bool(Store.NEEDS_VERIFICATION))
            .put("missingFingerprints", JSONArray(OsUpdates.missingActivities(ctx)))
            .put("hasPhrase", RecoveryPhrase.hasPhrase(ctx))
            .put("nextdnsConfigured", DnsProfiles.apiKey(ctx) != null)
            .put("nextdnsProfiles", DnsProfiles.profiles(ctx).size)
            .put("nextdnsSyncNeeded", store.bool(Store.NEXTDNS_SYNC_NEEDED))
            .put("nextdnsLastError", state.optString(Store.NEXTDNS_LAST_ERROR, ""))
            .put("nextdnsLastSync", state.optLong("nextdnsLastSync", 0))
            .put("dnsHost", SecureSettings.currentDnsHost(ctx) ?: "")
            .put("build", OsUpdates.buildId())
            .toString()
    }

    @ReactMethod
    fun getConfig(promise: Promise) = guarded(promise) { Policy.currentConfig(ctx).toJson().toString() }

    @ReactMethod
    fun getPending(promise: Promise) = guarded(promise) {
        Store.get(ctx).pending()?.let { JSONObject().put("applyAt", it.applyAt).put("config", it.config.toJson()).toString() }
    }

    /** Guarda listas y biblioteca de huellas. El contenido de las huellas siempre viene del lado nativo. */
    @ReactMethod
    fun saveConfig(json: String, promise: Promise) = guarded(promise) {
        val requested = Config.fromJson(JSONObject(json))
        val known = (Policy.currentConfig(ctx).fingerprints + (Store.get(ctx).pending()?.config?.fingerprints ?: emptyList()))
            .associateBy { it.id }
        val fps = requested.fingerprints.mapNotNull { f -> known[f.id]?.copy(name = f.name) }
        val result = Policy.save(ctx, requested.copy(fingerprints = fps))
        afterChange()
        JSONObject().put("appliedNow", result.appliedNow).put("pendingApplyAt", result.pendingApplyAt ?: JSONObject.NULL).toString()
    }

    /** Anula el cambio pendiente (eso nunca relaja nada). */
    @ReactMethod
    fun cancelPending(promise: Promise) = guarded(promise) {
        Store.get(ctx).writePending(null)
        Store.get(ctx).editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
        afterChange()
        true
    }

    private fun afterChange() {
        BlockerAccessibilityService.refresh()
        GuardService.start(ctx)
    }

    @ReactMethod
    fun getInstalledApps(promise: Promise) = background(promise) {
        val pm = ctx.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(intent, PackageManager.MATCH_ALL)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .distinctBy { it.first }
            .filter { it.first != ctx.packageName }
            .sortedBy { it.second.lowercase() }
        JSONArray(apps.map { JSONObject().put("pkg", it.first).put("label", it.second) }).toString()
    }

    // ---------- Asistente de huellas ----------

    @ReactMethod
    fun startRecording(pkg: String, promise: Promise) = guarded(promise) {
        if (!SecureSettings.isAccessibilityEnabled(ctx)) throw IllegalStateException("El servicio de accesibilidad no está activo")
        Recorder.start()
        val launch = ctx.packageManager.getLaunchIntentForPackage(pkg)
            ?: throw IllegalArgumentException("No se puede abrir $pkg")
        ctx.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    }

    /** Graba la info de Heimdall en Ajustes (para protegerla): abre directamente esa pantalla. */
    @ReactMethod
    fun startRecordingAppInfo(promise: Promise) = guarded(promise) {
        if (!SecureSettings.isAccessibilityEnabled(ctx)) throw IllegalStateException("El servicio de accesibilidad no está activo")
        Recorder.start()
        ctx.startActivity(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        true
    }

    @ReactMethod
    fun stopRecording(promise: Promise) = guarded(promise) {
        Recorder.stop()
        capturesJson()
    }

    @ReactMethod
    fun getCaptures(promise: Promise) = guarded(promise) { capturesJson() }

    private fun capturesJson() = JSONArray(Recorder.captures().map { s ->
        val label = try {
            ctx.packageManager.getApplicationInfo(s.pkg, 0).loadLabel(ctx.packageManager).toString()
        } catch (e: Exception) { s.pkg }
        JSONObject()
            .put("pkg", s.pkg)
            .put("appLabel", label)
            .put("activity", s.activity)
            .put("viewIds", JSONArray(s.viewIds.sorted()))
            .put("generic", ScreenMatcher.isGenericActivity(s.activity))
            .put("headers", JSONArray(s.headers))
    }).toString()

    /** Crea una huella nueva y la añade a las listas indicadas (añadir siempre es inmediato). */
    @ReactMethod
    fun addFingerprint(
        name: String, pkg: String, activity: String, viewIdsJson: String, header: String, listIdsJson: String, promise: Promise,
    ) =
        guarded(promise) {
            val ids = JSONArray(viewIdsJson).let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
            val listIds = JSONArray(listIdsJson).let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
            val fp = Fingerprint(
                id = "fp-" + UUID.randomUUID().toString().take(8),
                name = name.ifBlank { activity.substringAfterLast('.') },
                pkg = pkg, activity = activity, viewIds = ids, build = OsUpdates.buildId(),
                header = header.trim().ifBlank { null },
            )
            val cur = Policy.currentConfig(ctx)
            val base = Store.get(ctx).pending()?.config ?: cur
            fun Config.withFp() = copy(
                fingerprints = fingerprints + fp,
                lists = lists.map { if (it.id in listIds) it.copy(fingerprints = it.fingerprints + fp.id) else it },
            )
            Store.get(ctx).writeConfig(cur.withFp())
            Store.get(ctx).pending()?.let { Store.get(ctx).writePending(it.copy(config = base.withFp())) }
            afterChange()
            fp.id
        }

    @ReactMethod
    fun verifyFingerprint(id: String, promise: Promise) = guarded(promise) {
        OsUpdates.markVerified(ctx, id)
        true
    }

    // ---------- NextDNS ----------

    @ReactMethod
    fun setNextDnsApiKey(key: String, promise: Promise) = guarded(promise) {
        DnsProfiles.setApiKey(ctx, key)
        true
    }

    /** Sincroniza ahora. Devuelve null si fue bien o el mensaje de error. */
    @ReactMethod
    fun syncNow(promise: Promise) = background(promise) {
        val err = DnsProfiles.sync(ctx)
        if (err == null) SecureSettings.enforce(ctx)
        err
    }

    // ---------- Emergencia ----------

    /** Solo si aún no hay frase, o durante una pausa de emergencia. */
    @ReactMethod
    fun createPhrase(promise: Promise) = background(promise) {
        if (RecoveryPhrase.hasPhrase(ctx) && !Policy.inMaintenance(ctx)) throw IllegalStateException("Ya existe una frase")
        RecoveryPhrase.create(ctx)
    }

    @ReactMethod
    fun enterEmergency(phrase: String, promise: Promise) = background(promise) {
        val out = JSONObject()
        val unknown = RecoveryPhrase.unknownWords(ctx, phrase)
        if (unknown.isNotEmpty() || !RecoveryPhrase.verify(ctx, phrase)) {
            out.put("ok", false).put("unknownWords", JSONArray(unknown))
        } else {
            val until = System.currentTimeMillis() + Policy.MAINTENANCE_MS
            Store.get(ctx).editState { it.put(Store.MAINTENANCE_UNTIL, until) }
            val newPhrase = RecoveryPhrase.create(ctx) // la usada deja de servir
            afterChange()
            SecureSettings.enforce(ctx)
            out.put("ok", true).put("until", until).put("newPhrase", newPhrase)
        }
        out.toString()
    }

    @ReactMethod
    fun endMaintenance(promise: Promise) = guarded(promise) {
        Store.get(ctx).editState { it.put(Store.MAINTENANCE_UNTIL, 0L) }
        afterChange()
        SecureSettings.enforce(ctx)
        true
    }

    /** Quita el administrador para poder desinstalar. Solo sin listas activas o durante la pausa de emergencia. */
    @ReactMethod
    fun removeAdmin(promise: Promise) = guarded(promise) {
        requireProtectionResting()
        dpm().removeActiveAdmin(AdminReceiver.component(ctx))
        true
    }

    private fun dpm() = ctx.getSystemService(DevicePolicyManager::class.java)

    private fun requireProtectionResting() {
        if (Policy.protectionActive(ctx) && !Policy.inMaintenance(ctx)) {
            throw IllegalStateException("Hay una lista activa: la protección de Heimdall no se puede quitar ahora")
        }
    }

    // ---------- Administrador de dispositivo (onboarding) ----------

    /**
     * Abre la pantalla de Android para activar a Heimdall como administrador y graba su huella.
     * La huella se guarda solo si la activación funciona (ver AdminSetup / AdminReceiver.onEnabled).
     * Con reactivate = true primero quita el administrador actual (solo con la protección en reposo).
     */
    @ReactMethod
    fun activateAdmin(reactivate: Boolean, promise: Promise) = background(promise) {
        if (!SecureSettings.isAccessibilityEnabled(ctx)) {
            throw IllegalStateException("Activa primero el servicio de accesibilidad: es el que graba la pantalla")
        }
        val admin = AdminReceiver.component(ctx)
        if (dpm().isAdminActive(admin)) {
            if (!reactivate) throw IllegalStateException("Heimdall ya es administrador")
            requireProtectionResting()
            dpm().removeActiveAdmin(admin)
            var waited = 0
            while (dpm().isAdminActive(admin) && waited < 3_000) { Thread.sleep(100); waited += 100 }
        }
        // ACTION_ADD_DEVICE_ADMIN no se puede abrir como tarea nueva: hace falta la actividad actual.
        val activity = ctx.currentActivity ?: throw IllegalStateException("Abre Heimdall e inténtalo de nuevo")
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin)
            .putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Mientras haya una lista activa, Android no dejará desinstalar Heimdall.",
            )
        AdminSetup.begin()
        activity.runOnUiThread {
            try {
                activity.startActivity(intent)
            } catch (e: Exception) {
                AdminSetup.cancel()
            }
        }
        true
    }

    /** Los primeros pasos se completaron una vez: desde ahora la app ya no los exige al abrir. */
    @ReactMethod
    fun markOnboardingDone(promise: Promise) = guarded(promise) {
        Store.get(ctx).editState { it.put(Store.ONBOARDING_DONE, true) }
        true
    }

    /** Al volver a Heimdall: si no se activó, se descarta lo grabado. */
    @ReactMethod
    fun endAdminSetup(promise: Promise) = guarded(promise) {
        AdminSetup.cancel()
        AdminSetup.screenSaved(ctx)
    }

    // ---------- Ajustes del sistema ----------

    @ReactMethod
    fun openBatterySettings(promise: Promise) = guarded(promise) {
        val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.packageName))
        ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    }

    @ReactMethod
    fun openAccessibilitySettings(promise: Promise) = guarded(promise) {
        ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    }
}

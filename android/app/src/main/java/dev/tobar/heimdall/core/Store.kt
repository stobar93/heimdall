package dev.tobar.heimdall.core

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Persistencia local. Todo vive en el almacenamiento "device protected" para que los
 * servicios puedan leerlo incluso antes de desbloquear el teléfono tras reiniciar.
 * Nada en Heimdall borra datos del usuario: solo se escriben estos archivos propios.
 */
class Store private constructor(context: Context) {
    private val dir: File = context.applicationContext.createDeviceProtectedStorageContext().filesDir
    private val configFile = File(dir, "config.json")
    private val pendingFile = File(dir, "pending.json")
    private val stateFile = File(dir, "state.json")

    @Volatile private var cachedConfig: Config? = null
    @Volatile private var cachedState: JSONObject? = null

    // ---------- Configuración ----------

    @Synchronized
    fun config(): Config {
        cachedConfig?.let { return it }
        val cfg = readJson(configFile)?.let { Config.fromJson(it) } ?: Config.default().also { writeConfig(it) }
        cachedConfig = cfg
        return cfg
    }

    @Synchronized
    fun writeConfig(cfg: Config) {
        writeJson(configFile, cfg.toJson())
        cachedConfig = cfg
    }

    /**
     * Cambio que relaja algo y todavía no se puede aplicar entero.
     * requestedAt: cuándo se pidió (para el retraso de 24 h). applyAt: estimación de cuándo quedará aplicado.
     */
    data class Pending(val applyAt: Long, val config: Config, val requestedAt: Long = applyAt - Policy.RELAX_DELAY_MS)

    @Synchronized
    fun pending(): Pending? = readJson(pendingFile)?.let {
        val applyAt = it.getLong("applyAt")
        Pending(applyAt, Config.fromJson(it.getJSONObject("config")), it.optLong("requestedAt", applyAt - Policy.RELAX_DELAY_MS))
    }

    @Synchronized
    fun writePending(p: Pending?) {
        if (p == null) pendingFile.delete()
        else writeJson(
            pendingFile,
            JSONObject().put("applyAt", p.applyAt).put("requestedAt", p.requestedAt).put("config", p.config.toJson()),
        )
    }

    // ---------- Estado (valores sueltos) ----------

    @Synchronized
    fun state(): JSONObject {
        cachedState?.let { return it }
        val s = readJson(stateFile) ?: JSONObject()
        cachedState = s
        return s
    }

    @Synchronized
    fun editState(block: (JSONObject) -> Unit) {
        val s = JSONObject(state().toString())
        block(s)
        writeJson(stateFile, s)
        cachedState = s
    }

    fun long(key: String, def: Long = 0L) = state().optLong(key, def)
    fun string(key: String): String? = state().optString(key, "").ifEmpty { null }
    fun bool(key: String) = state().optBoolean(key, false)

    // ---------- Utilidades ----------

    private fun readJson(f: File): JSONObject? =
        try { if (f.exists()) JSONObject(f.readText()) else null } catch (e: Exception) { null }

    /** Escritura atómica: se escribe a un temporal y se renombra. */
    private fun writeJson(f: File, o: JSONObject) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeText(o.toString())
        if (!tmp.renameTo(f)) {
            f.writeText(o.toString())
            tmp.delete()
        }
    }

    companion object {
        @Volatile private var instance: Store? = null
        fun get(context: Context): Store =
            instance ?: synchronized(this) { instance ?: Store(context).also { instance = it } }

        // Claves de estado
        const val MAINTENANCE_UNTIL = "maintenanceUntil"
        const val FREEZE_UNTIL = "freezeUntil"
        const val CLOCK_OFFSET = "clockOffset"
        const val LAST_BUILD = "lastBuild"
        const val NEEDS_VERIFICATION = "needsVerification"
        const val PHRASE_HASH = "phraseHash"
        const val PHRASE_SALT = "phraseSalt"
        const val NEXTDNS_KEY = "nextdnsKeyEnc"
        const val NEXTDNS_PROFILES = "nextdnsProfiles"
        const val NEXTDNS_SYNC_NEEDED = "nextdnsSyncNeeded"
        const val NEXTDNS_LAST_ERROR = "nextdnsLastError"
        const val ADMIN_FP = "adminFingerprint"
        const val ONBOARDING_DONE = "onboardingDone"
    }
}

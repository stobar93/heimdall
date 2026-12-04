package dev.tobar.heimdall.core

import org.json.JSONArray
import org.json.JSONObject

/** Horario semanal. days: 1 = lunes … 7 = domingo. start/end en minutos desde medianoche (end puede ser 1440). */
data class Schedule(val days: Set<Int>, val start: Int, val end: Int) {
    fun toJson() = JSONObject()
        .put("days", JSONArray(days.sorted()))
        .put("start", start)
        .put("end", end)

    companion object {
        fun fromJson(o: JSONObject) = Schedule(
            days = o.getJSONArray("days").ints().toSet(),
            start = o.getInt("start"),
            end = o.getInt("end"),
        )
    }
}

data class BlockList(
    val id: String,
    val name: String,
    val apps: Set<String> = emptySet(),
    val domains: Set<String> = emptySet(),
    val fingerprints: Set<String> = emptySet(),
    val schedules: List<Schedule> = emptyList(),
) {
    fun toJson() = JSONObject()
        .put("id", id)
        .put("name", name)
        .put("apps", JSONArray(apps.sorted()))
        .put("domains", JSONArray(domains.sorted()))
        .put("fingerprints", JSONArray(fingerprints.sorted()))
        .put("schedules", JSONArray(schedules.map { it.toJson() }))

    companion object {
        fun fromJson(o: JSONObject) = BlockList(
            id = o.getString("id"),
            name = o.getString("name"),
            apps = o.optJSONArray("apps").strings().toSet(),
            domains = o.optJSONArray("domains").strings().map { it.lowercase().trim() }.filter { it.isNotEmpty() }.toSet(),
            fingerprints = o.optJSONArray("fingerprints").strings().toSet(),
            schedules = o.optJSONArray("schedules").objects().map { Schedule.fromJson(it) },
        )
    }
}

/** Huella de una pantalla: paquete + activity y, si la activity es genérica, el conjunto de ids de vistas. */
data class Fingerprint(
    val id: String,
    val name: String,
    val pkg: String,
    val activity: String,
    val viewIds: Set<String> = emptySet(),
    val build: String = "",
    val verified: Boolean = true,
) {
    fun toJson() = JSONObject()
        .put("id", id)
        .put("name", name)
        .put("pkg", pkg)
        .put("activity", activity)
        .put("viewIds", JSONArray(viewIds.sorted()))
        .put("build", build)
        .put("verified", verified)

    companion object {
        fun fromJson(o: JSONObject) = Fingerprint(
            id = o.getString("id"),
            name = o.getString("name"),
            pkg = o.getString("pkg"),
            activity = o.getString("activity"),
            viewIds = o.optJSONArray("viewIds").strings().toSet(),
            build = o.optString("build", ""),
            verified = o.optBoolean("verified", true),
        )
    }
}

/**
 * lists: biblioteca de listas de bloqueo. fingerprints: biblioteca de huellas.
 * protection: huellas de las pantallas que protegen a Heimdall (administrador, accesibilidad…).
 * No es una lista: se aplican mientras haya al menos una lista activa.
 */
data class Config(
    val lists: List<BlockList> = emptyList(),
    val fingerprints: List<Fingerprint> = emptyList(),
    val protection: Set<String> = emptySet(),
) {
    fun toJson() = JSONObject()
        .put("lists", JSONArray(lists.sortedBy { it.id }.map { it.toJson() }))
        .put("fingerprints", JSONArray(fingerprints.sortedBy { it.id }.map { it.toJson() }))
        .put("protection", JSONArray(protection.sorted()))

    /** Forma canónica para comparar configuraciones. */
    fun canonical(): String = toJson().toString()

    fun fingerprint(id: String) = fingerprints.firstOrNull { it.id == id }

    /** Huellas de protección que existen en la biblioteca. */
    fun protectionFingerprints() = protection.mapNotNull { fingerprint(it) }

    companion object {
        fun fromJson(o: JSONObject): Config {
            val rawLists = o.optJSONArray("lists").objects()
            // Formato anterior: la protección era una lista fija con "locked": true.
            val legacyProtection = rawLists.filter { it.optBoolean("locked", false) }
                .flatMap { it.optJSONArray("fingerprints").strings() }
            val protection = if (o.has("protection")) o.optJSONArray("protection").strings() else legacyProtection
            val cfg = Config(
                lists = rawLists.filter { !it.optBoolean("locked", false) }.map { BlockList.fromJson(it) },
                fingerprints = o.optJSONArray("fingerprints").objects().map { Fingerprint.fromJson(it) },
                protection = protection.toSet(),
            )
            return cfg.withoutLegacyAdminFingerprint()
        }

        /** Id de la huella fija que traían las primeras versiones. No coincidía con la pantalla real de One UI. */
        const val LEGACY_ADMIN_FP = "device-admin-add"

        /** Configuración inicial: una lista de ejemplo y ninguna huella. La del administrador se graba en el onboarding. */
        fun default() = Config(
            lists = listOf(
                BlockList(
                    id = "redes-sociales",
                    name = "Redes sociales",
                    apps = setOf(
                        "com.instagram.android", "com.facebook.katana", "com.facebook.lite",
                        "com.amazon.mShop.android.shopping", "com.einnovation.temu",
                    ),
                    domains = setOf(
                        "instagram.com", "cdninstagram.com", "facebook.com", "fbcdn.net",
                        "amazon.com", "temu.com",
                    ),
                    schedules = listOf(Schedule(days = setOf(1, 2, 3, 4, 5), start = 8 * 60, end = 18 * 60)),
                ),
            ),
        )
    }

    /** Quita la huella fija antigua de la biblioteca, de la protección y de las listas. */
    private fun withoutLegacyAdminFingerprint(): Config {
        val legacy = fingerprint(LEGACY_ADMIN_FP) ?: return copy(protection = protection - LEGACY_ADMIN_FP)
        if (legacy.activity != "com.android.settings.DeviceAdminAdd" || legacy.viewIds.isNotEmpty()) return this
        return Config(
            lists = lists.map { it.copy(fingerprints = it.fingerprints - LEGACY_ADMIN_FP) },
            fingerprints = fingerprints.filter { it.id != LEGACY_ADMIN_FP },
            protection = protection - LEGACY_ADMIN_FP,
        )
    }
}

internal fun JSONArray?.strings(): List<String> =
    if (this == null) emptyList() else (0 until length()).map { getString(it) }

internal fun JSONArray?.ints(): List<Int> =
    if (this == null) emptyList() else (0 until length()).map { getInt(it) }

internal fun JSONArray?.objects(): List<JSONObject> =
    if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }

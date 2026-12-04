package io.github.stobar93.heimdall.core

import android.content.Context
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Reglas de negocio: qué listas están activas ahora y cómo se aplican los cambios.
 * Endurecer es inmediato; relajar espera 24 h. La lista de autoprotección nunca se relaja.
 */
object Policy {
    const val RELAX_DELAY_MS = 24L * 60 * 60 * 1000
    const val MAINTENANCE_MS = 30L * 60 * 1000
    const val FREEZE_MS = 24L * 60 * 60 * 1000

    fun inMaintenance(ctx: Context, now: Long = System.currentTimeMillis()) =
        now < Store.get(ctx).long(Store.MAINTENANCE_UNTIL)

    fun frozen(ctx: Context, now: Long = System.currentTimeMillis()) =
        now < Store.get(ctx).long(Store.FREEZE_UNTIL)

    /** Aplica el cambio pendiente si ya pasó su retraso. Devuelve la configuración vigente. */
    fun currentConfig(ctx: Context, now: Long = System.currentTimeMillis()): Config {
        val store = Store.get(ctx)
        TimeGuard.check(ctx)
        val pending = store.pending()
        // Con la hora congelada (salto detectado) no se aplica ningún cambio que relaje.
        if (pending != null && now >= pending.applyAt && !frozen(ctx, now)) {
            store.writeConfig(keepProtection(store.config(), pending.config))
            store.writePending(null)
            Store.get(ctx).editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
        }
        return store.config()
    }

    /** Listas activas en este momento. */
    fun activeLists(ctx: Context, now: Long = System.currentTimeMillis()): List<BlockList> {
        val cfg = currentConfig(ctx, now)
        if (inMaintenance(ctx, now)) return emptyList()
        if (frozen(ctx, now)) return cfg.lists
        val t = ZonedDateTime.ofInstant(Instant.ofEpochMilli(now), ZoneId.systemDefault())
        return cfg.lists.filter { isActive(it, t) }
    }

    fun isActive(list: BlockList, t: ZonedDateTime): Boolean {
        if (list.locked) return true
        val day = t.dayOfWeek.value
        val prevDay = if (day == 1) 7 else day - 1
        val minute = t.hour * 60 + t.minute
        return list.schedules.any { s ->
            if (s.start < s.end) day in s.days && minute >= s.start && minute < s.end
            else (day in s.days && minute >= s.start) || (prevDay in s.days && minute < s.end)
        }
    }

    /** Conjunto de minutos de la semana (0..10079) en que la lista está activa. */
    fun activeMinutes(list: BlockList): BooleanArray {
        val out = BooleanArray(7 * 1440)
        if (list.locked) { out.fill(true); return out }
        for (s in list.schedules) for (d in s.days) {
            val base = (d - 1) * 1440
            if (s.start < s.end) for (m in s.start until s.end) out[base + m] = true
            else {
                for (m in s.start until 1440) out[base + m] = true
                for (m in 0 until s.end) out[(base + 1440 + m) % out.size] = true
            }
        }
        return out
    }

    data class SaveResult(val appliedNow: Boolean, val pendingApplyAt: Long?)

    /**
     * Guarda una configuración nueva. Lo que endurece se aplica ya (unión con la actual);
     * si además relaja algo, la versión exacta queda pendiente 24 h.
     */
    fun save(ctx: Context, requested: Config, now: Long = System.currentTimeMillis()): SaveResult {
        val store = Store.get(ctx)
        val current = currentConfig(ctx, now)
        val wanted = keepProtection(current, requested)
        val merged = union(current, wanted)
        store.writeConfig(merged)
        store.editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
        return if (merged.canonical() == wanted.canonical() || inMaintenance(ctx, now)) {
            if (inMaintenance(ctx, now)) store.writeConfig(wanted)
            store.writePending(null)
            SaveResult(true, null)
        } else {
            val at = now + RELAX_DELAY_MS
            store.writePending(Store.Pending(at, wanted))
            SaveResult(false, at)
        }
    }

    /** La lista de autoprotección conserva todo lo que ya tenía. */
    private fun keepProtection(current: Config, requested: Config): Config {
        val currentProt = current.lists.firstOrNull { it.locked } ?: return requested
        val reqProt = requested.lists.firstOrNull { it.id == currentProt.id }
        val prot = if (reqProt == null) currentProt else mergeList(currentProt, reqProt).copy(locked = true)
        val lists = requested.lists.filter { it.id != currentProt.id } + prot
        val neededFps = prot.fingerprints
        val fps = requested.fingerprints + current.fingerprints.filter { f ->
            f.id in neededFps && requested.fingerprints.none { it.id == f.id }
        }
        return requested.copy(lists = lists, fingerprints = fps)
    }

    fun union(a: Config, b: Config): Config {
        val ids = (a.lists.map { it.id } + b.lists.map { it.id }).distinct()
        val lists = ids.map { id ->
            val x = a.lists.firstOrNull { it.id == id }
            val y = b.lists.firstOrNull { it.id == id }
            when {
                x != null && y != null -> mergeList(x, y)
                else -> x ?: y!!
            }
        }
        // Una huella cuyo contenido cambia conserva la versión actual hasta que pase el retraso.
        val fps = b.fingerprints.map { f ->
            val old = a.fingerprint(f.id)
            if (old == null || sameScreen(old, f)) f else old
        } + a.fingerprints.filter { f -> b.fingerprints.none { it.id == f.id } }
        return Config(lists, fps)
    }

    private fun sameScreen(x: Fingerprint, y: Fingerprint) =
        x.pkg == y.pkg && x.activity == y.activity && x.viewIds == y.viewIds

    private fun mergeList(x: BlockList, y: BlockList) = BlockList(
        id = x.id,
        name = y.name,
        apps = x.apps + y.apps,
        domains = x.domains + y.domains,
        fingerprints = x.fingerprints + y.fingerprints,
        schedules = (x.schedules + y.schedules).distinct(),
        locked = x.locked || y.locked,
    )

    /** Próximo instante (ms) en que cambia el conjunto de listas activas, para programar el guardián. */
    fun nextBoundary(ctx: Context, now: Long = System.currentTimeMillis()): Long {
        val cfg = currentConfig(ctx, now)
        val t = ZonedDateTime.ofInstant(Instant.ofEpochMilli(now), ZoneId.systemDefault())
        val nowSet = cfg.lists.filter { isActive(it, t) }.map { it.id }.toSet()
        var probe = t.withSecond(0).withNano(0).plusMinutes(1)
        repeat(7 * 1440) {
            val set = cfg.lists.filter { isActive(it, probe) }.map { it.id }.toSet()
            if (set != nowSet) return probe.toInstant().toEpochMilli()
            probe = probe.plusMinutes(1)
        }
        return now + 24 * 60 * 60 * 1000
    }
}

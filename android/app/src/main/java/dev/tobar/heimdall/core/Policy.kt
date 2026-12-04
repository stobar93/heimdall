package dev.tobar.heimdall.core

import android.content.Context
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Reglas de negocio: qué listas están activas ahora y cómo se aplican los cambios.
 *
 * Una lista solo bloquea cuando una sesión la activa. Endurecer siempre es inmediato. Relajar:
 * - Quitar apps, sitios o pantallas de una lista (o borrarla): al instante si la lista no está activa;
 *   si lo está, al terminar la ventana en curso (vale para la próxima sesión que la use).
 * - Cancelar o cambiar una sesión única que aún no empezó: al instante. Una en curso no se acorta.
 * - Acortar o borrar una sesión recurrente y quitar pantallas de la protección: 24 h.
 * Las protecciones de Heimdall no son una lista: rigen mientras haya alguna lista activa.
 */
object Policy {
    const val RELAX_DELAY_MS = 24L * 60 * 60 * 1000
    const val MAINTENANCE_MS = 30L * 60 * 1000
    const val FREEZE_MS = 24L * 60 * 60 * 1000
    private const val MINUTE = 60_000L
    private const val WEEK_MINUTES = 7 * 1440

    fun inMaintenance(ctx: Context, now: Long = System.currentTimeMillis()) =
        now < Store.get(ctx).long(Store.MAINTENANCE_UNTIL)

    fun frozen(ctx: Context, now: Long = System.currentTimeMillis()) =
        now < Store.get(ctx).long(Store.FREEZE_UNTIL)

    /** Aplica lo que ya se pueda del cambio pendiente y limpia sesiones únicas terminadas. Devuelve la configuración vigente. */
    fun currentConfig(ctx: Context, now: Long = System.currentTimeMillis()): Config {
        val store = Store.get(ctx)
        TimeGuard.check(ctx)
        val frz = frozen(ctx, now)
        val maint = inMaintenance(ctx, now)
        var cur = store.config()
        if (!frz) {
            val pruned = withoutEndedSessions(cur, now)
            if (pruned != cur) { store.writeConfig(pruned); cur = pruned }
        }
        val pending = store.pending() ?: return cur
        val target = if (frz) pending.config else withoutEndedSessions(pending.config, now)
        val resolved = resolve(cur, target, now, pending.requestedAt, maint, frz)
        when {
            resolved.canonical() == target.canonical() -> {
                store.writeConfig(target)
                store.writePending(null)
                store.editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
            }
            resolved.canonical() != cur.canonical() -> {
                store.writeConfig(resolved)
                store.writePending(pending.copy(config = target, applyAt = estimate(resolved, target, now, pending.requestedAt)))
                store.editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
            }
        }
        return store.config()
    }

    private fun withoutEndedSessions(cfg: Config, now: Long): Config {
        if (cfg.sessions.none { it.once && now >= it.end }) return cfg
        return cfg.copy(sessions = cfg.sessions.filter { !(it.once && now >= it.end) })
    }

    // ---------- Listas activas ----------

    /** Listas activas en este momento. */
    fun activeLists(ctx: Context, now: Long = System.currentTimeMillis()): List<BlockList> {
        val cfg = currentConfig(ctx, now)
        if (inMaintenance(ctx, now)) return emptyList()
        if (frozen(ctx, now)) return cfg.lists
        val ids = activeListIds(cfg, now)
        return cfg.lists.filter { it.id in ids }
    }

    /** Sesiones en curso (sin contar pausa ni congelamiento). */
    fun activeSessions(cfg: Config, now: Long): List<Session> {
        val t = zoned(now)
        return cfg.sessions.filter { sessionActive(it, now, t) }
    }

    /** Ids de las listas que alguna sesión activa en este instante. */
    fun activeListIds(cfg: Config, now: Long): Set<String> =
        activeSessions(cfg, now).flatMap { it.listIds }.filter { cfg.list(it) != null }.toSet()

    /**
     * Las protecciones de Heimdall (pantallas protegidas y reactivar la accesibilidad) rigen
     * solo mientras haya alguna lista activa. Sin ninguna, Heimdall se puede desactivar libremente.
     */
    fun protectionActive(ctx: Context, now: Long = System.currentTimeMillis()) =
        activeLists(ctx, now).isNotEmpty()

    fun sessionActive(s: Session, now: Long, t: ZonedDateTime = zoned(now)): Boolean =
        if (s.once) now >= s.start && now < s.end else schedulesActive(s.schedules, t)

    fun schedulesActive(schedules: List<Schedule>, t: ZonedDateTime): Boolean {
        val day = t.dayOfWeek.value
        val prevDay = if (day == 1) 7 else day - 1
        val minute = t.hour * 60 + t.minute
        return schedules.any { s ->
            if (s.start < s.end) day in s.days && minute >= s.start && minute < s.end
            else (day in s.days && minute >= s.start) || (prevDay in s.days && minute < s.end)
        }
    }

    /** Minutos de la semana (0..10079, lunes 00:00 = 0) en que los horarios están activos. */
    fun weekMinutes(schedules: List<Schedule>): BooleanArray {
        val out = BooleanArray(WEEK_MINUTES)
        for (s in schedules) for (d in s.days) {
            val base = (d - 1) * 1440
            if (s.start < s.end) for (m in s.start until s.end) out[base + m] = true
            else {
                for (m in s.start until 1440) out[base + m] = true
                for (m in 0 until s.end) out[(base + 1440 + m) % out.size] = true
            }
        }
        return out
    }

    private fun zoned(ms: Long) = ZonedDateTime.ofInstant(Instant.ofEpochMilli(ms), ZoneId.systemDefault())

    // ---------- Guardar ----------

    data class SaveResult(val appliedNow: Boolean, val pendingApplyAt: Long?)

    /**
     * Guarda una configuración nueva. Se aplica ya todo lo que las reglas permiten;
     * el resto queda pendiente y se aplica solo cuando toque.
     */
    fun save(ctx: Context, wanted: Config, now: Long = System.currentTimeMillis()): SaveResult {
        val store = Store.get(ctx)
        val requested = withoutEndedSessions(wanted, now)
        val current = currentConfig(ctx, now)
        val resolved = resolve(current, requested, now, now, inMaintenance(ctx, now), frozen(ctx, now))
        store.writeConfig(resolved)
        store.editState { it.put(Store.NEXTDNS_SYNC_NEEDED, true) }
        return if (resolved.canonical() == requested.canonical()) {
            store.writePending(null)
            SaveResult(true, null)
        } else {
            val at = estimate(resolved, requested, now, now)
            store.writePending(Store.Pending(at, requested, now))
            SaveResult(false, at)
        }
    }

    /**
     * Qué parte de `req` se puede aplicar en `now` partiendo de `cur`. Lo que todavía no se puede
     * relajar conserva la versión actual (o la unión de ambas).
     */
    fun resolve(cur: Config, req: Config, now: Long, requestedAt: Long, maintenance: Boolean, frozen: Boolean): Config {
        if (maintenance) return req
        val relax24 = !frozen && now >= requestedAt + RELAX_DELAY_MS
        val active = if (frozen) cur.lists.map { it.id }.toSet() else activeListIds(cur, now)

        val listIds = (cur.lists.map { it.id } + req.lists.map { it.id }).distinct()
        val lists = listIds.mapNotNull { id ->
            val x = cur.list(id)
            val y = req.list(id)
            when {
                x == null -> y
                y == null -> if (id in active) x else null
                id in active -> mergeList(x, y)
                else -> y
            }
        }

        fun canDrop(s: Session) = !frozen && (if (s.once) now < s.start || now >= s.end else relax24)
        val sessionIds = (cur.sessions.map { it.id } + req.sessions.map { it.id }).distinct()
        val sessions = sessionIds.mapNotNull { id ->
            val x = cur.session(id)
            val y = req.session(id)
            when {
                x == null -> y
                y == null -> if (canDrop(x)) null else x
                x.kind != y.kind -> if (canDrop(x)) y else x
                x.once -> if (canDrop(x)) y else x.copy(name = y.name, listIds = x.listIds + y.listIds, end = maxOf(x.end, y.end))
                relax24 || covers(y, x) -> y
                else -> y.copy(listIds = x.listIds + y.listIds, schedules = (x.schedules + y.schedules).distinct())
            }
        }

        val protection = if (relax24) req.protection else cur.protection + req.protection

        // Las huellas que siguen en uso (porque su retirada aún no se aplica) se conservan.
        val used = lists.flatMap { it.fingerprints }.toSet() + protection
        val reqFps = req.fingerprints.map { it.id }.toSet()
        val fps = req.fingerprints + cur.fingerprints.filter { it.id !in reqFps && it.id in used }

        return Config(lists, fps, protection, sessions)
    }

    /** ¿La sesión recurrente `y` cubre al menos lo mismo que `x` (listas y minutos)? */
    private fun covers(y: Session, x: Session): Boolean {
        if (!y.listIds.containsAll(x.listIds)) return false
        val a = weekMinutes(x.schedules)
        val b = weekMinutes(y.schedules)
        return a.indices.all { !a[it] || b[it] }
    }

    private fun mergeList(x: BlockList, y: BlockList) = BlockList(
        id = x.id,
        name = y.name,
        apps = x.apps + y.apps,
        domains = x.domains + y.domains,
        fingerprints = x.fingerprints + y.fingerprints,
    )

    /** Estimación de cuándo `target` quedará aplicado entero, recorriendo los próximos cambios de ventana. */
    private fun estimate(cur: Config, target: Config, now: Long, requestedAt: Long): Long {
        val t24 = requestedAt + RELAX_DELAY_MS
        val goal = target.canonical()
        fun doneAt(t: Long) = resolve(cur, target, t, requestedAt, false, false).canonical() == goal
        var t = now
        repeat(64) {
            val nb = nextBoundary(cur, t)
            if (nb == null) return if (t < t24 && doneAt(t24)) t24 else maxOf(t24, t)
            t = if (t < t24 && t24 < nb) t24 else nb
            if (doneAt(t)) return t
        }
        return maxOf(t24, now)
    }

    /** Próximo instante (ms) en que cambia el conjunto de listas activas, para programar el guardián. */
    fun nextBoundary(ctx: Context, now: Long = System.currentTimeMillis()): Long =
        nextBoundary(currentConfig(ctx, now), now) ?: (now + 24 * 60 * 60 * 1000)

    /** null si no cambia en los próximos 7 días. */
    fun nextBoundary(cfg: Config, now: Long): Long? {
        val nowSet = activeListIds(cfg, now)
        var probe = now / MINUTE * MINUTE + MINUTE
        repeat(WEEK_MINUTES) {
            if (activeListIds(cfg, probe) != nowSet) return probe
            probe += MINUTE
        }
        return null
    }
}

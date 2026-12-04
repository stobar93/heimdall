package dev.tobar.heimdall.core

import android.content.Context
import org.json.JSONObject

/**
 * Bloqueo web con NextDNS sin ocupar la VPN.
 *
 * Con red (al editar listas) se crea en NextDNS un perfil permisivo (solo anuncios) y un perfil
 * por cada combinación de listas con sitios que pueda estar activa a la vez. Sin red, el guardián
 * solo cambia localmente el host del DNS privado al perfil de la combinación activa ahora.
 *
 * Clave de combinación: ids de listas ordenados y unidos con "+". "" = perfil permisivo.
 */
object DnsProfiles {
    const val PERMISSIVE = ""
    private const val PREFIX = "Heimdall: "

    fun apiKey(ctx: Context): String? = Store.get(ctx).string(Store.NEXTDNS_KEY)?.let { Crypto.decrypt(it) }

    fun setApiKey(ctx: Context, key: String?) {
        Store.get(ctx).editState {
            if (key.isNullOrBlank()) it.remove(Store.NEXTDNS_KEY) else it.put(Store.NEXTDNS_KEY, Crypto.encrypt(key.trim()))
            it.put(Store.NEXTDNS_SYNC_NEEDED, true)
        }
    }

    /** Mapa combinación -> id de perfil. */
    fun profiles(ctx: Context): Map<String, String> {
        val o = Store.get(ctx).state().optJSONObject(Store.NEXTDNS_PROFILES) ?: return emptyMap()
        return o.keys().asSequence().associateWith { o.getString(it) }
    }

    private fun saveProfiles(ctx: Context, map: Map<String, String>) {
        val o = JSONObject()
        map.forEach { (k, v) -> o.put(k, v) }
        Store.get(ctx).editState { it.put(Store.NEXTDNS_PROFILES, o) }
    }

    fun keyOf(lists: Collection<BlockList>): String =
        lists.filter { it.domains.isNotEmpty() }.map { it.id }.sorted().joinToString("+")

    /** Host de DNS privado que corresponde ahora mismo, o null si NextDNS no está configurado. */
    fun hostFor(ctx: Context): String? {
        val map = profiles(ctx)
        if (map.isEmpty()) return null
        val key = if (Policy.inMaintenance(ctx)) PERMISSIVE else keyOf(Policy.activeLists(ctx))
        val id = map[key]
            ?: map[keyOf(Policy.currentConfig(ctx).lists)] // si falta la combinación, la más estricta
            ?: map[PERMISSIVE]
            ?: return null
        return NextDnsClient.hostFor(id)
    }

    /** Todas las combinaciones que pueden darse con la configuración vigente y la pendiente. */
    fun neededKeys(ctx: Context): Set<String> {
        val store = Store.get(ctx)
        val configs = listOfNotNull(Policy.currentConfig(ctx), store.pending()?.config)
        val keys = mutableSetOf(PERMISSIVE)
        val now = System.currentTimeMillis()
        for (cfg in configs) {
            fun key(ids: Collection<String>) = keyOf(ids.mapNotNull { cfg.list(it) })
            keys += keyOf(cfg.lists) // congelamiento por cambio de hora: todas activas
            // Sesiones recurrentes: cada minuto de la semana.
            val recurring = cfg.sessions.filter { !it.once }.map { it to Policy.weekMinutes(it.schedules) }
            for (m in 0 until 7 * 1440) keys += key(recurring.filter { it.second[m] }.flatMap { it.first.listIds })
            // Sesiones únicas: lo que se combine con ellas mientras duran (hasta 7 días).
            for (s in cfg.sessions.filter { it.once && it.end > now }) {
                var t = maxOf(s.start, now / 60_000 * 60_000)
                var steps = 0
                while (t < s.end && steps < 7 * 1440) {
                    keys += key(Policy.activeListIds(cfg, t))
                    t += 60_000
                    steps++
                }
            }
        }
        return keys
    }

    /** Sincroniza con NextDNS. Requiere red; llamar en segundo plano. Devuelve un error legible o null. */
    @Synchronized
    fun sync(ctx: Context): String? {
        val store = Store.get(ctx)
        val key = apiKey(ctx) ?: return "Falta la clave de la API de NextDNS".also { setError(ctx, it) }
        return try {
            val api = NextDnsClient(key)
            val remote = api.listProfiles().map { it.id }.toSet()
            val cfg = Policy.currentConfig(ctx)
            val byId = cfg.lists.associateBy { it.id }
            val map = profiles(ctx).filterValues { it in remote }.toMutableMap()
            val needed = neededKeys(ctx)
            for (k in needed) {
                val ids = if (k.isEmpty()) emptyList() else k.split("+")
                val lists = ids.mapNotNull { byId[it] }
                val name = PREFIX + if (lists.isEmpty()) "permisivo" else lists.joinToString(" + ") { it.name }
                val id = map[k] ?: api.createProfile(name.take(60)).also { map[k] = it; saveProfiles(ctx, map) }
                api.setBlocklists(id, listOf(NextDnsClient.ADS_BLOCKLIST))
                api.setDenylist(id, lists.flatMap { it.domains }.toSet())
            }
            // Borra solo perfiles creados por Heimdall que ya no se usan.
            for ((k, id) in map.toMap()) if (k !in needed) {
                try { api.deleteProfile(id) } catch (e: Exception) { /* se reintenta en la próxima sincronización */ }
                map.remove(k)
            }
            saveProfiles(ctx, map)
            store.editState {
                it.put(Store.NEXTDNS_SYNC_NEEDED, false)
                it.remove(Store.NEXTDNS_LAST_ERROR)
                it.put("nextdnsLastSync", System.currentTimeMillis())
            }
            null
        } catch (e: Exception) {
            val msg = e.message ?: e.javaClass.simpleName
            setError(ctx, msg)
            msg
        }
    }

    private fun setError(ctx: Context, msg: String) =
        Store.get(ctx).editState { it.put(Store.NEXTDNS_LAST_ERROR, msg) }
}

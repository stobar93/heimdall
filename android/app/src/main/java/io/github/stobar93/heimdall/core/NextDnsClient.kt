package io.github.stobar93.heimdall.core

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Cliente mínimo de la API de NextDNS (https://nextdns.github.io/api/). Llamar fuera del hilo principal. */
class NextDnsClient(private val apiKey: String) {
    class ApiException(val code: Int, message: String) : IOException(message)

    data class Profile(val id: String, val name: String)

    fun listProfiles(): List<Profile> {
        val data = call("GET", "/profiles").optJSONArray("data") ?: JSONArray()
        return (0 until data.length()).map { data.getJSONObject(it) }
            .map { Profile(it.getString("id"), it.optString("name")) }
    }

    fun createProfile(name: String): String =
        call("POST", "/profiles", JSONObject().put("name", name)).getJSONObject("data").getString("id")

    fun setDenylist(id: String, domains: Collection<String>) {
        val arr = JSONArray()
        domains.sorted().forEach { arr.put(JSONObject().put("id", it).put("active", true)) }
        call("PUT", "/profiles/$id/denylist", arr)
    }

    fun setBlocklists(id: String, lists: Collection<String>) {
        val arr = JSONArray()
        lists.forEach { arr.put(JSONObject().put("id", it)) }
        call("PUT", "/profiles/$id/privacy/blocklists", arr)
    }

    fun deleteProfile(id: String) {
        call("DELETE", "/profiles/$id")
    }

    private fun call(method: String, path: String, body: Any? = null): JSONObject {
        val conn = URL(BASE + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15_000
            conn.readTimeout = 20_000
            conn.setRequestProperty("X-Api-Key", apiKey)
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) throw ApiException(code, "NextDNS $method $path -> $code ${text.take(200)}")
            return if (text.isBlank()) JSONObject() else try { JSONObject(text) } catch (e: Exception) { JSONObject() }
        } finally {
            conn.disconnect()
        }
    }

    companion object {
        const val BASE = "https://api.nextdns.io"
        const val ADS_BLOCKLIST = "nextdns-recommended"
        fun hostFor(profileId: String) = "$profileId.dns.nextdns.io"
    }
}

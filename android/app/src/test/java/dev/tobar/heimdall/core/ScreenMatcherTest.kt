package dev.tobar.heimdall.core

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenMatcherTest {
    private val ids = setOf("a:id/header", "a:id/title", "a:id/button1", "a:id/button2")
    private val info = Fingerprint("fp", "Info de Heimdall", "com.android.settings", "x.SubSettings", ids, header = "Heimdall")

    private fun screen(headers: List<String>, viewIds: Set<String> = ids) =
        ScreenSnapshot("com.android.settings", "x.SubSettings", viewIds, headers)

    @Test fun infoDeHeimdallSeBloquea() =
        assertTrue(ScreenMatcher.matches(info, screen(listOf("Información de la app", "Heimdall"))))

    @Test fun infoDeOtraAppNoSeBloquea() =
        assertFalse(ScreenMatcher.matches(info, screen(listOf("Información de la app", "Instagram"))))

    @Test fun encabezadoSinLaEstructuraNoBasta() =
        assertFalse(ScreenMatcher.matches(info, screen(listOf("Heimdall"), setOf("a:id/list", "a:id/search"))))

    @Test fun sinEncabezadoNoSeLeenTextos() =
        assertTrue(ScreenMatcher.matches(info.copy(header = null), screen(emptyList())))

    @Test fun encabezadoSeGuardaEnJson() {
        assertEquals(info, Fingerprint.fromJson(JSONObject(info.toJson().toString())))
        assertEquals(null, Fingerprint.fromJson(JSONObject(info.copy(header = null).toJson().toString())).header)
    }
}

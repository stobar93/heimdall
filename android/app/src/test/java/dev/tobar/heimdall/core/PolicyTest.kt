package dev.tobar.heimdall.core

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class PolicyTest {
    private val zone = ZoneId.systemDefault()
    private val hour = 3_600_000L

    /** Lunes 7 de diciembre de 2026 a la hora indicada. */
    private fun monday(h: Int, m: Int = 0) =
        ZonedDateTime.of(2026, 12, 7, h, m, 0, 0, zone).toInstant().toEpochMilli()

    private val social = BlockList("social", "Redes", apps = setOf("ig", "fb"), domains = setOf("instagram.com"))
    private val work = Session(
        "ses-work", "Trabajo", setOf("social"), Session.RECURRING,
        schedules = listOf(Schedule(setOf(1, 2, 3, 4, 5), 8 * 60, 18 * 60)),
    )
    private val base = Config(lists = listOf(social), sessions = listOf(work))

    private fun Config.norm() = copy(
        lists = lists.sortedBy { it.id },
        sessions = sessions.sortedBy { it.id }.map { it.copy(schedules = it.schedules.sortedBy { s -> s.start }) },
        fingerprints = fingerprints.sortedBy { it.id },
    )

    private fun resolve(cur: Config, req: Config, now: Long, requestedAt: Long = now) =
        Policy.resolve(cur, req, now, requestedAt, maintenance = false, frozen = false).norm()

    @Test fun sesionRecurrenteActivaSusListas() {
        assertEquals(setOf("social"), Policy.activeListIds(base, monday(9)))
        assertEquals(emptySet<String>(), Policy.activeListIds(base, monday(19)))
        assertEquals(monday(18), Policy.nextBoundary(base, monday(9)))
    }

    @Test fun sesionUnicaActivaSoloEnSuFranja() {
        val once = Session("o", "Ahora", setOf("social"), Session.ONCE, start = monday(20), end = monday(21))
        val cfg = base.copy(sessions = listOf(once))
        assertTrue("social" in Policy.activeListIds(cfg, monday(20, 30)))
        assertFalse("social" in Policy.activeListIds(cfg, monday(21)))
        assertEquals(monday(20), Policy.nextBoundary(cfg, monday(19)))
    }

    @Test fun quitarUnaAppDeUnaListaInactivaEsInmediato() {
        val req = base.copy(lists = listOf(social.copy(apps = setOf("ig"))))
        assertEquals(req.norm(), resolve(base, req, monday(19)))
    }

    @Test fun quitarUnaAppDeUnaListaActivaEsperaAQueTermineLaVentana() {
        val req = base.copy(lists = listOf(social.copy(apps = setOf("ig"))))
        val during = resolve(base, req, monday(9))
        assertEquals(setOf("ig", "fb"), during.list("social")!!.apps)
        // Al terminar la ventana (18:00) ya se puede aplicar, sin esperar 24 h.
        assertEquals(req.norm(), resolve(during, req, monday(18), requestedAt = monday(9)))
    }

    @Test fun anadirAUnaListaActivaEsInmediato() {
        val req = base.copy(lists = listOf(social.copy(apps = setOf("ig", "fb", "tiktok"))))
        assertEquals(req.norm(), resolve(base, req, monday(9)))
    }

    @Test fun cancelarUnaSesionUnicaQueNoEmpezoEsInmediato() {
        val once = Session("o", "Luego", setOf("social"), Session.ONCE, start = monday(20), end = monday(21))
        val cur = base.copy(sessions = listOf(work, once))
        assertEquals(base.norm(), resolve(cur, base, monday(19)))
    }

    @Test fun unaSesionUnicaEnCursoNoSeCancelaNiSeAcorta() {
        val once = Session("o", "Ahora", setOf("social"), Session.ONCE, start = monday(20), end = monday(21))
        val cur = base.copy(sessions = listOf(work, once))
        assertNotNull(resolve(cur, base, monday(20, 10)).session("o"))
        val shorter = cur.copy(sessions = listOf(work, once.copy(end = monday(20, 30))))
        assertEquals(monday(21), resolve(cur, shorter, monday(20, 10)).session("o")!!.end)
        val longer = cur.copy(sessions = listOf(work, once.copy(end = monday(22))))
        assertEquals(longer.norm(), resolve(cur, longer, monday(20, 10)))
    }

    @Test fun acortarUnaSesionRecurrenteEspera24h() {
        val req = base.copy(sessions = listOf(work.copy(schedules = listOf(Schedule(setOf(1, 2, 3, 4, 5), 9 * 60, 17 * 60)))))
        val now = monday(19)
        assertEquals(8 * 60, resolve(base, req, now).session("ses-work")!!.schedules.minOf { it.start })
        assertEquals(req.norm(), resolve(base, req, now + 24 * hour, requestedAt = now))
        assertEquals(base.copy(sessions = emptyList()).norm(), resolve(base, base.copy(sessions = emptyList()), now + 24 * hour, now))
    }

    @Test fun alargarUnaSesionRecurrenteEsInmediato() {
        val req = base.copy(sessions = listOf(work.copy(schedules = listOf(Schedule(setOf(1, 2, 3, 4, 5, 6), 7 * 60, 19 * 60)))))
        assertEquals(req.norm(), resolve(base, req, monday(9)))
    }

    @Test fun laProteccionSeAnadeYaYSeQuitaA24h() {
        val fp = Fingerprint("fp", "Admin", "com.android.settings", "X")
        val withProt = base.copy(fingerprints = listOf(fp), protection = setOf("fp"))
        assertEquals(withProt.norm(), resolve(base, withProt, monday(19)))
        val kept = resolve(withProt, base, monday(19))
        assertEquals(setOf("fp"), kept.protection)
        assertNotNull(kept.fingerprint("fp"))
        assertEquals(base.norm(), resolve(withProt, base, monday(19) + 24 * hour, monday(19)))
    }

    @Test fun losHorariosDeLasListasViejasPasanASesiones() {
        val legacy = JSONObject(
            """{"lists":[
              {"id":"heimdall-protection","name":"P","fingerprints":["device-admin-add","fp-x"],"locked":true},
              {"id":"social","name":"Redes","apps":["ig"],"schedules":[{"days":[1,2],"start":480,"end":600}]}],
             "fingerprints":[
              {"id":"device-admin-add","name":"a","pkg":"com.android.settings","activity":"com.android.settings.DeviceAdminAdd"},
              {"id":"fp-x","name":"x","pkg":"com.android.settings","activity":"Y"}]}""",
        )
        val cfg = Config.fromJson(legacy)
        assertEquals(listOf("social"), cfg.lists.map { it.id })
        assertEquals(setOf("fp-x"), cfg.protection)
        assertEquals(listOf("fp-x"), cfg.fingerprints.map { it.id })
        val s = cfg.sessions.single()
        assertEquals(setOf("social"), s.listIds)
        assertEquals(Session.RECURRING, s.kind)
        assertEquals(480, s.schedules.single().start)
        // Ida y vuelta sin perder nada.
        assertEquals(cfg, Config.fromJson(cfg.toJson()))
    }

    @Test fun unaInstalacionNuevaEmpiezaVacia() {
        val cfg = Config.default()
        assertTrue(cfg.lists.isEmpty())
        assertTrue(cfg.sessions.isEmpty())
        assertTrue(cfg.fingerprints.isEmpty())
    }
}

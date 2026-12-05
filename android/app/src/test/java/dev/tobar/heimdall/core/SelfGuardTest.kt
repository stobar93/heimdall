package dev.tobar.heimdall.core

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SelfGuardTest {
    private class N(
        override val text: String? = null,
        override val clickable: Boolean = false,
        override val editable: Boolean = false,
        override val parent: SelfGuard.Node? = null,
    ) : SelfGuard.Node

    private val label = "Heimdall"
    private val root = N()

    @Test fun encabezadoDeLaInfoDeLaAppSeBloquea() {
        val header = N(parent = N(parent = root))
        val title = N(label, parent = header)
        assertTrue(SelfGuard.showsOwnScreen(listOf(title), label))
    }

    @Test fun tituloDelDialogoDeDesinstalarSeBloquea() {
        assertTrue(SelfGuard.showsOwnScreen(listOf(N(" Heimdall ", parent = root)), label))
    }

    @Test fun filaDeUnaListaNoSeBloquea() {
        val row = N(clickable = true, parent = N(parent = root))
        val name = N(label, parent = N(parent = row))
        assertFalse(SelfGuard.showsOwnScreen(listOf(name), label))
    }

    @Test fun textoQueSoloContieneElNombreNoSeBloquea() {
        assertFalse(SelfGuard.showsOwnScreen(listOf(N("¿Desinstalar Heimdall?", parent = root)), label))
    }

    @Test fun buscadorConElNombreEscritoNoSeBloquea() {
        assertFalse(SelfGuard.showsOwnScreen(listOf(N(label, editable = true, parent = root)), label))
    }

    @Test fun paquetesVigilados() {
        assertTrue(SelfGuard.isGuardedPackage("com.android.settings"))
        assertTrue(SelfGuard.isGuardedPackage("com.google.android.packageinstaller"))
        assertTrue(SelfGuard.isGuardedPackage("com.google.android.permissioncontroller"))
        assertFalse(SelfGuard.isGuardedPackage("com.instagram.android"))
        assertFalse(SelfGuard.isGuardedPackage("com.sec.android.app.launcher"))
    }
}

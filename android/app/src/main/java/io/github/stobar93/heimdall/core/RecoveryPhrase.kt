package io.github.stobar93.heimdall.core

import android.content.Context
import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.Normalizer
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Frase de emergencia de 12 palabras (lista BIP39 en español, 128 bits + checksum).
 * Solo se guarda un hash PBKDF2; la frase la conserva el usuario en papel.
 */
object RecoveryPhrase {
    private const val ITERATIONS = 120_000
    @Volatile private var words: List<String>? = null

    private fun wordlist(ctx: Context): List<String> = words ?: ctx.assets.open("bip39_es.txt")
        .bufferedReader().readLines().map { it.trim() }.filter { it.isNotEmpty() }
        .also { require(it.size == 2048) { "Lista BIP39 inválida" }; words = it }

    fun hasPhrase(ctx: Context) = Store.get(ctx).string(Store.PHRASE_HASH) != null

    /** Genera una frase nueva, guarda su hash y la devuelve para que el usuario la anote. */
    fun create(ctx: Context): String {
        val list = wordlist(ctx)
        val entropy = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val checksum = MessageDigest.getInstance("SHA-256").digest(entropy)[0].toInt() and 0xF0
        // 132 bits = 128 de entropía + 4 de checksum -> 12 índices de 11 bits.
        val bits = StringBuilder()
        entropy.forEach { bits.append(String.format("%8s", Integer.toBinaryString(it.toInt() and 0xFF)).replace(' ', '0')) }
        bits.append(String.format("%8s", Integer.toBinaryString(checksum)).replace(' ', '0').substring(0, 4))
        val phrase = (0 until 12).joinToString(" ") { i -> list[Integer.parseInt(bits.substring(i * 11, i * 11 + 11), 2)] }
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        Store.get(ctx).editState {
            it.put(Store.PHRASE_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
            it.put(Store.PHRASE_HASH, hash(normalize(phrase), salt))
        }
        return phrase
    }

    fun verify(ctx: Context, input: String): Boolean {
        val store = Store.get(ctx)
        val saltB64 = store.string(Store.PHRASE_SALT) ?: return false
        val expected = store.string(Store.PHRASE_HASH) ?: return false
        val norm = normalize(input)
        if (norm.split(' ').size != 12) return false
        val actual = hash(norm, Base64.decode(saltB64, Base64.NO_WRAP))
        return MessageDigest.isEqual(actual.toByteArray(), expected.toByteArray())
    }

    /** Palabras que no están en la lista (para avisar de errores de escritura). */
    fun unknownWords(ctx: Context, input: String): List<String> {
        val set = wordlist(ctx).map { strip(it) }.toSet()
        return normalize(input).split(' ').filter { it.isNotEmpty() && it !in set }
    }

    /** Minúsculas, sin tildes, espacios simples. */
    fun normalize(s: String) = strip(s.lowercase()).split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")

    private fun strip(s: String) = Normalizer.normalize(s, Normalizer.Form.NFKD).replace(Regex("\\p{M}"), "")

    private fun hash(phrase: String, salt: ByteArray): String {
        val spec = PBEKeySpec(phrase.toCharArray(), salt, ITERATIONS, 256)
        val bytes = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }
}

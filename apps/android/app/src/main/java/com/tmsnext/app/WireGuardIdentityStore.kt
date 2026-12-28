package com.tmsnext.app

import android.content.Context
import com.wireguard.crypto.Key
import com.wireguard.crypto.KeyPair

data class WireGuardIdentity(val privateKey: String, val publicKey: String)

/**
 * Creates the device keypair locally. Only the public key is sent to the API;
 * the private key is encrypted with an Android Keystore-backed AES key.
 */
class WireGuardIdentityStore(context: Context) {
    private val secureStore = SecureTokenStore(context)
    private val storageKey = "wireguard_private_key"

    fun getOrCreate(): WireGuardIdentity {
        val privateKey = secureStore.readSecret(storageKey)
        val pair = if (privateKey.isNullOrBlank()) {
            KeyPair().also { secureStore.saveSecret(storageKey, it.privateKey.toBase64()) }
        } else {
            KeyPair(Key.fromBase64(privateKey))
        }
        return WireGuardIdentity(
            privateKey = pair.privateKey.toBase64(),
            publicKey = pair.publicKey.toBase64()
        )
    }

    fun deviceId(): String? = secureStore.readSecret("wg_device_id")

    fun saveDeviceId(id: String) = secureStore.saveSecret("wg_device_id", id)

    fun clear() = secureStore.clearSecret(storageKey)
}

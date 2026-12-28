package com.tmsnext.app

import android.content.Context
import android.content.Intent
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets

/**
 * Owns the official WireGuard userspace backend.
 * Configuration must be issued by the authenticated control plane. Private keys
 * are generated and retained by the client and must never be uploaded.
 */
class WireGuardController(context: Context) {
    private val appContext = context.applicationContext
    private val backend = GoBackend(appContext)
    private val tunnel = TmsTunnel()

    fun permissionIntent(): Intent? = GoBackend.VpnService.prepare(appContext)

    suspend fun connect(configuration: String): Tunnel.State = withContext(Dispatchers.IO) {
        require(configuration.isNotBlank()) { "پیکربندی تونل خالی است." }
        val config = Config.parse(ByteArrayInputStream(configuration.toByteArray(StandardCharsets.UTF_8)))
        backend.setState(tunnel, Tunnel.State.UP, config)
        val state = backend.getState(tunnel)
        check(state == Tunnel.State.UP) { "موتور WireGuard اتصال فعال را تأیید نکرد." }
        state
    }

    suspend fun disconnect(): Tunnel.State = withContext(Dispatchers.IO) {
        backend.setState(tunnel, Tunnel.State.DOWN, null)
        backend.getState(tunnel)
    }

    fun currentState(): Tunnel.State = backend.getState(tunnel)

    private class TmsTunnel : Tunnel {
        override fun getName(): String = "tms-next"
        override fun onStateChange(newState: Tunnel.State) = Unit
    }
}

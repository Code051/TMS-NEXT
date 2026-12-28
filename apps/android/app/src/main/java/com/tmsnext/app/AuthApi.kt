package com.tmsnext.app

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class TmsUser(
    val id: String,
    val email: String,
    val displayName: String,
    val role: String
)

data class EnrolledDevice(val id: String, val deviceName: String, val platform: String, val status: String, val publicKey: String = "")

data class AuthSession(
    val user: TmsUser,
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int
)

class AuthApi {
    private val http = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()
    private val baseUrl = BuildConfig.API_BASE_URL.trim().trimEnd('/')

    private fun requireApiBaseUrl() {
        if (baseUrl.isBlank() || !baseUrl.startsWith("https://")) {
            throw IOException("آدرس امن سرویس TMS NEXT هنوز در نسخه برنامه تنظیم نشده است.")
        }
    }
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    suspend fun login(email: String, password: String): AuthSession =
        post("auth/login", JSONObject().put("email", email).put("password", password))

    suspend fun register(email: String, password: String, displayName: String): AuthSession =
        post("auth/register", JSONObject().put("email", email).put("password", password).put("displayName", displayName))

    suspend fun refresh(refreshToken: String): AuthSession =
        post("auth/refresh", JSONObject().put("refreshToken", refreshToken))

    suspend fun logout(refreshToken: String) {
        withContext(Dispatchers.IO) {
            val body = JSONObject().put("refreshToken", refreshToken).toString().toRequestBody(jsonType)
            val request = Request.Builder().url("$baseUrl/v1/auth/logout").post(body).build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful && response.code != 204) throw apiError(response.code, response.body?.string())
            }
        }
    }

    suspend fun listDevices(accessToken: String): List<EnrolledDevice> = withContext(Dispatchers.IO) {\n        requireApiBaseUrl()
        val request = Request.Builder()
            .url("$baseUrl/v1/devices")
            .header("Authorization", "Bearer $accessToken")
            .get()
            .build()
        http.newCall(request).execute().use { response ->
            val raw = response.body?.string()
            if (!response.isSuccessful) throw apiError(response.code, raw)
            val array = JSONObject(raw ?: throw IOException("پاسخ سرور خالی است.")).getJSONArray("devices")
            (0 until array.length()).map { index ->
                val item = array.getJSONObject(index)
                EnrolledDevice(
                    id = item.getString("id"),
                    deviceName = item.getString("deviceName"),
                    platform = item.getString("platform"),
                    status = item.getString("status"),
                    publicKey = item.optString("publicKey", "")
                )
            }
        }
    }

    suspend fun enrollDevice(accessToken: String, deviceName: String, publicKey: String): EnrolledDevice =
        withContext(Dispatchers.IO) {
            val payload = JSONObject()
                .put("deviceName", deviceName)
                .put("platform", "android")
                .put("publicKey", publicKey)
            val body = payload.toString().toRequestBody(jsonType)
            val request = Request.Builder()
                .url("$baseUrl/v1/devices")
                .header("Authorization", "Bearer $accessToken")
                .post(body)
                .build()
            http.newCall(request).execute().use { response ->
                val raw = response.body?.string()
                if (!response.isSuccessful) throw apiError(response.code, raw)
                val device = JSONObject(raw ?: throw IOException("پاسخ سرور خالی است.")).getJSONObject("device")
                EnrolledDevice(
                    id = device.getString("id"),
                    deviceName = device.getString("deviceName"),
                    platform = device.getString("platform"),
                    status = device.getString("status"),
                    publicKey = device.optString("publicKey", publicKey)
                )
            }
        }

    private suspend fun post(path: String, payload: JSONObject): AuthSession = withContext(Dispatchers.IO) {
        requireApiBaseUrl()
        val body = payload.toString().toRequestBody(jsonType)
        val request = Request.Builder().url("$baseUrl/v1/$path").post(body).build()
        http.newCall(request).execute().use { response ->
            val raw = response.body?.string()
            if (!response.isSuccessful) throw apiError(response.code, raw)
            val root = JSONObject(raw ?: throw IOException("پاسخ سرور خالی است."))
            val userJson = root.getJSONObject("user")
            AuthSession(
                user = TmsUser(
                    id = userJson.getString("id"),
                    email = userJson.getString("email"),
                    displayName = userJson.getString("displayName"),
                    role = userJson.optString("role", "user")
                ),
                accessToken = root.getString("accessToken"),
                refreshToken = root.getString("refreshToken"),
                expiresIn = root.optInt("expiresIn", 900)
            )
        }
    }

    private fun apiError(code: Int, raw: String?): IOException {
        val message = try {
            JSONObject(raw ?: "").getJSONObject("error").optString("message", "درخواست ناموفق بود.")
        } catch (_: Exception) {
            "خطای ارتباط با سرور ($code)"
        }
        return IOException(message)
    }
}
package com.tmsnext.app

import android.os.Bundle
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val tokenStore = SecureTokenStore(applicationContext)
        val api = AuthApi()
        val identityStore = WireGuardIdentityStore(applicationContext)
        setContent {
            val colors = darkColorScheme(
                primary = Color(0xFFD8B46A),
                onPrimary = Color(0xFF17140E),
                background = Color(0xFF080B12),
                surface = Color(0xFF111A26),
                onSurface = Color(0xFFEEF3FA),
                secondary = Color(0xFF6FD6E7)
            )
            MaterialTheme(colorScheme = colors) { TmsApp(api, tokenStore, identityStore) }
        }
    }
}

@Composable
private fun TmsApp(api: AuthApi, tokenStore: SecureTokenStore, identityStore: WireGuardIdentityStore) {
    var session by remember { mutableStateOf<AuthSession?>(null) }
    var registerMode by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var messageIsError by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        val saved = tokenStore.read()
        if (!saved.isNullOrBlank()) {
            try {
                val restored = api.refresh(saved)
                tokenStore.save(restored.refreshToken)
                session = restored
                try {
                    ensureDeviceEnrollment(api, identityStore, restored)
                } catch (deviceError: Exception) {
                    message = "ورود برقرار است؛ ثبت دستگاه انجام نشد: ${deviceError.message ?: "خطای نامشخص"}"
                    messageIsError = true
                }
            } catch (_: Exception) {
                tokenStore.clear()
            }
        }
    }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        if (session == null) {
            Column(
                modifier = Modifier.fillMaxSize().background(Color(0xFF080B12))
                    .verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 38.dp),
                horizontalAlignment = Alignment.Start,
                verticalArrangement = Arrangement.Center
            ) {
                Text("T•", color = Color(0xFFD8B46A), fontSize = 42.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(20.dp))
                Text("TMS NEXT", color = Color(0xFF6FD6E7), fontSize = 12.sp, letterSpacing = 3.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Text(if (registerMode) "ساخت حساب کاربری" else "به شبکه آینده خوش آمدید", color = Color(0xFFEEF3FA), fontSize = 25.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(10.dp))
                Text("مدیریت اتصال امن در یک تجربه یکپارچه و حرفه‌ای.", color = Color(0xFF8793A7), fontSize = 13.sp)
                Spacer(Modifier.height(28.dp))
                if (registerMode) {
                    FieldValue("نام نمایشی", displayName, { displayName = it })
                    Spacer(Modifier.height(12.dp))
                }
                OutlinedTextField(
                    value = email, onValueChange = { email = it }, modifier = Modifier.fillMaxWidth(),
                    label = { Text("ایمیل") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    colors = fieldColors()
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = password, onValueChange = { password = it }, modifier = Modifier.fillMaxWidth(),
                    label = { Text("رمز عبور") }, singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    colors = fieldColors()
                )
                Spacer(Modifier.height(18.dp))
                Button(
                    onClick = {
                        scope.launch {
                            busy = true; message = ""
                            try {
                                val result = if (registerMode) api.register(email.trim(), password, displayName.trim())
                                    else api.login(email.trim(), password)
                                tokenStore.save(result.refreshToken)
                                session = result
                                try {
                                    val enrolled = ensureDeviceEnrollment(api, identityStore, result)
                                    if (enrolled) { message = "دستگاه با موفقیت ثبت شد و در انتظار آماده‌سازی سرور است."; messageIsError = false }
                                } catch (deviceError: Exception) {
                                    message = "ورود موفق بود؛ ثبت دستگاه انجام نشد: ${deviceError.message ?: "خطای نامشخص"}"
                                    messageIsError = true
                                }
                                password = ""
                            } catch (error: Exception) {
                                message = error.message ?: "ارتباط با سرور برقرار نشد."
                                messageIsError = true
                            } finally { busy = false }
                        }
                    },
                    enabled = !busy && email.isNotBlank() && password.isNotBlank() && (!registerMode || displayName.isNotBlank()),
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD8B46A), contentColor = Color(0xFF17140E))
                ) {
                    Text(if (busy) "در حال بررسی..." else if (registerMode) "ایجاد حساب" else "ورود امن", fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = { registerMode = !registerMode; message = "" },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent, contentColor = Color(0xFFD8B46A))
                ) {
                    Text(if (registerMode) "حساب دارید؟ وارد شوید" else "حساب ندارید؟ ثبت‌نام کنید")
                }
                if (message.isNotBlank()) {
                    Spacer(Modifier.height(12.dp))
                    Text(message, color = if (messageIsError) Color(0xFFFF9B9B) else Color(0xFF75DFAD), fontSize = 12.sp)
                }
                Spacer(Modifier.height(24.dp))
                Text("ثبت‌نام و ورود فقط با ایمیل و رمز عبور انجام می‌شود.", color = Color(0xFF66768B), fontSize = 11.sp)
            }
        } else {
            Dashboard(
                session = session!!,
                onLogout = {
                    scope.launch {
                        val current = session
                        try { if (current != null) api.logout(current.refreshToken) } catch (_: Exception) { }
                        tokenStore.clear()
                        session = null
                        message = "از حساب خارج شدید."
                    }
                }
            )
        }
    }
}


private suspend fun ensureDeviceEnrollment(
    api: AuthApi,
    identityStore: WireGuardIdentityStore,
    session: AuthSession
): Boolean {
    val identity = identityStore.getOrCreate()
    val existing = api.listDevices(session.accessToken).firstOrNull { it.publicKey == identity.publicKey }
    if (existing != null) {
        identityStore.saveDeviceId(existing.id)
        return false
    }
    val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().take(120).ifBlank { "Android device" }
    val device = api.enrollDevice(session.accessToken, deviceName, identity.publicKey)
    identityStore.saveDeviceId(device.id)
    return true
}

@Composable
private fun FieldValue(label: String, value: String, onChange: (String) -> Unit) {
    OutlinedTextField(value = value, onValueChange = onChange, modifier = Modifier.fillMaxWidth(),
        label = { Text(label) }, singleLine = true, colors = fieldColors())
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = Color(0xFF6FD6E7),
    unfocusedBorderColor = Color(0xFF263546),
    focusedLabelColor = Color(0xFF6FD6E7),
    unfocusedLabelColor = Color(0xFF8793A7),
    focusedTextColor = Color(0xFFEEF3FA),
    unfocusedTextColor = Color(0xFFEEF3FA),
    cursorColor = Color(0xFFD8B46A)
)

@Composable
private fun Dashboard(session: AuthSession, onLogout: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().background(Color(0xFF080B12))
            .verticalScroll(rememberScrollState()).padding(22.dp),
        horizontalAlignment = Alignment.Start
    ) {
        Text("TMS NEXT", color = Color(0xFFD8B46A), fontSize = 13.sp, letterSpacing = 3.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(28.dp))
        Text("خوش آمدید، ${session.user.displayName}", color = Color(0xFFEEF3FA), fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Text(session.user.email, color = Color(0xFF8793A7), fontSize = 12.sp)
        Spacer(Modifier.height(28.dp))
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF142231))
        ) {
            Column(Modifier.padding(22.dp)) {
                Text("وضعیت تونل امن", color = Color(0xFFD8B46A), fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(12.dp))
                Text("موتور اتصال VPN هنوز به کلاینت متصل نشده است.", color = Color(0xFFEEF3FA), fontSize = 13.sp)
                Spacer(Modifier.height(8.dp))
                Text("تا زمان اتصال و آزمایش موتور تونل واقعی، وضعیت اتصال فعال نمایش داده نمی‌شود.", color = Color(0xFF8793A7), fontSize = 11.sp)
                Spacer(Modifier.height(18.dp))
                Text("●  موتور تونل در حال توسعه", color = Color(0xFFE8C77D), fontSize = 11.sp)
            }
        }
        Spacer(Modifier.height(24.dp))
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF111A26))
        ) {
            Column(Modifier.padding(20.dp)) {
                Text("حساب کاربری", color = Color(0xFFEEF3FA), fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(10.dp))
                Text("سطح دسترسی: ${session.user.role}", color = Color(0xFF8793A7), fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(28.dp))
        Button(onClick = onLogout, modifier = Modifier.fillMaxWidth().height(50.dp)) {
            Text("خروج از حساب")
        }
    }
}

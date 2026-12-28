using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;

namespace TMSNext.Desktop.Services;

public sealed class ApiClient
{
    private readonly HttpClient _http;

    public ApiClient()
    {
        var configured = Environment.GetEnvironmentVariable("TMS_API_BASE_URL") ?? "http://127.0.0.1:8080/";
        if (!Uri.TryCreate(configured, UriKind.Absolute, out var baseUri))
            throw new InvalidOperationException("TMS_API_BASE_URL must be an absolute URL.");
        _http = new HttpClient { BaseAddress = new Uri(baseUri.AbsoluteUri.EndsWith("/") ? baseUri.AbsoluteUri : baseUri.AbsoluteUri + "/") };
    }

    public Task<AuthResponse> LoginAsync(string email, string password, CancellationToken ct = default) =>
        PostAsync<AuthResponse>("v1/auth/login", new { email, password }, ct);

    public Task<AuthResponse> RegisterAsync(string email, string password, string displayName, CancellationToken ct = default) =>
        PostAsync<AuthResponse>("v1/auth/register", new { email, password, displayName }, ct);

    public Task<AuthResponse> RefreshAsync(string refreshToken, CancellationToken ct = default) =>
        PostAsync<AuthResponse>("v1/auth/refresh", new { refreshToken }, ct);

    public async Task LogoutAsync(string refreshToken, CancellationToken ct = default)
    {
        using var response = await _http.PostAsJsonAsync("v1/auth/logout", new { refreshToken }, ct);
        if (!response.IsSuccessStatusCode && response.StatusCode != HttpStatusCode.NoContent)
            throw await CreateApiException(response);
    }

    private async Task<T> PostAsync<T>(string path, object payload, CancellationToken ct)
    {
        using var response = await _http.PostAsJsonAsync(path, payload, ct);
        if (!response.IsSuccessStatusCode) throw await CreateApiException(response);
        return (await response.Content.ReadFromJsonAsync<T>(JsonOptions, ct))
            ?? throw new InvalidOperationException("پاسخ سرور معتبر نیست.");
    }

    private static async Task<Exception> CreateApiException(HttpResponseMessage response)
    {
        try
        {
            using var json = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync());
            if (json.RootElement.TryGetProperty("error", out var error) &&
                error.TryGetProperty("message", out var message))
                return new InvalidOperationException(message.GetString() ?? "درخواست ناموفق بود.");
        }
        catch (JsonException) { }
        return new InvalidOperationException($"خطای ارتباط با سرور: {(int)response.StatusCode}");
    }

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };
}

public sealed record UserProfile(string Id, string Email, string DisplayName, string Role);
public sealed record AuthResponse(UserProfile User, string AccessToken, string RefreshToken, string TokenType, int ExpiresIn);

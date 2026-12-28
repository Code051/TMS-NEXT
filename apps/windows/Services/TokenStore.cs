using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace TMSNext.Desktop.Services;

public sealed class TokenStore
{
    private readonly string _filePath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "TMS NEXT",
        "session.bin");

    public void SaveRefreshToken(string token)
    {
        var directory = Path.GetDirectoryName(_filePath)!;
        Directory.CreateDirectory(directory);
        var encrypted = ProtectedData.Protect(Encoding.UTF8.GetBytes(token), null, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(_filePath, encrypted);
    }

    public string? ReadRefreshToken()
    {
        if (!File.Exists(_filePath)) return null;
        try
        {
            var encrypted = File.ReadAllBytes(_filePath);
            return Encoding.UTF8.GetString(ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser));
        }
        catch (CryptographicException)
        {
            Clear();
            return null;
        }
        catch (IOException)
        {
            return null;
        }
    }

    public void Clear()
    {
        try { if (File.Exists(_filePath)) File.Delete(_filePath); }
        catch (IOException) { }
    }
}
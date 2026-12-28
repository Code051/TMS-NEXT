using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace TMSNext.Desktop.Services;

/// <summary>
/// Controls the official WireGuard for Windows tunnel service.
/// The tunnel configuration is DPAPI-protected before it is handed to the service.
/// The application must be elevated for install/uninstall operations.
/// </summary>
public sealed class WireGuardServiceManager
{
    private const string TunnelName = "TMSNEXT";
    private readonly string _configDirectory = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
        "TMS NEXT",
        "WireGuard");

    public bool IsInstalled => FindSiblingExecutable("wireguard.exe") is not null;

    public async Task InstallAsync(string configuration, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(configuration))
            throw new ArgumentException("پیکربندی تونل خالی است.", nameof(configuration));

        var executable = FindWireGuardExecutable();
        Directory.CreateDirectory(_configDirectory);
        var entropy = Encoding.UTF8.GetBytes(TunnelName);
        var protectedConfig = ProtectedData.Protect(
            Encoding.UTF8.GetBytes(configuration),
            entropy,
            DataProtectionScope.LocalMachine);
        var protectedPath = Path.Combine(_configDirectory, $"{TunnelName}.conf.dpapi");
        await File.WriteAllBytesAsync(protectedPath, protectedConfig, cancellationToken);

        // wireguard.exe expects a plaintext .conf input and encrypts the installed
        // service configuration itself. Never pass the DPAPI container as a .conf.
        var temporaryConfigPath = Path.Combine(Path.GetTempPath(), $"{TunnelName}-{Guid.NewGuid():N}.conf");
        try
        {
            var plaintext = ProtectedData.Unprotect(protectedConfig, entropy, DataProtectionScope.LocalMachine);
            await File.WriteAllBytesAsync(temporaryConfigPath, plaintext, cancellationToken);
            CryptographicOperations.ZeroMemory(plaintext);
            await RunElevatedAsync(executable, ["/installtunnelservice", temporaryConfigPath], cancellationToken);
        }
        finally
        {
            if (File.Exists(temporaryConfigPath))
                File.Delete(temporaryConfigPath);
        }
    }

    public async Task UninstallAsync(CancellationToken cancellationToken = default)
    {
        var executable = FindWireGuardExecutable();
        await RunElevatedAsync(executable, ["/uninstalltunnelservice", TunnelName], cancellationToken);
        var configPath = Path.Combine(_configDirectory, $"{TunnelName}.conf.dpapi");
        if (File.Exists(configPath))
            File.Delete(configPath);
    }

    public async Task<bool> IsTunnelRunningAsync(CancellationToken cancellationToken = default)
    {
        var wg = FindSiblingExecutable("wg.exe") ?? throw new FileNotFoundException("ابزار رسمی wg.exe در نصب WireGuard پیدا نشد.");
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo
            {
                FileName = wg,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            }
        };
        process.StartInfo.ArgumentList.Add("show");
        process.StartInfo.ArgumentList.Add(TunnelName);
        process.Start();
        await process.WaitForExitAsync(cancellationToken);
        if (process.ExitCode != 0) return false;
        var output = await process.StandardOutput.ReadToEndAsync(cancellationToken);
        return output.Contains("interface:", StringComparison.OrdinalIgnoreCase);
    }

    private static async Task RunElevatedAsync(string executable, IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo
            {
                FileName = executable,
                UseShellExecute = true,
                Verb = "runas",
                WindowStyle = ProcessWindowStyle.Hidden
            }
        };
        foreach (var argument in arguments)
            process.StartInfo.ArgumentList.Add(argument);
        process.Start();
        await process.WaitForExitAsync(cancellationToken);
        if (process.ExitCode != 0)
            throw new InvalidOperationException($"WireGuard returned exit code {process.ExitCode}.");
    }

    private static string FindWireGuardExecutable()
    {
        var executable = FindSiblingExecutable("wireguard.exe");
        return executable ?? throw new FileNotFoundException("WireGuard for Windows نصب نیست یا wireguard.exe پیدا نشد.");
    }

    private static string? FindSiblingExecutable(string fileName)
    {
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, fileName),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "WireGuard", fileName),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "WireGuard", fileName)
        };
        return candidates.FirstOrDefault(File.Exists);
    }
}

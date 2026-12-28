using System.Windows;
using TMSNext.Desktop.Services;

namespace TMSNext.Desktop;

public partial class MainWindow : Window
{
    private readonly ApiClient _api = new();
    private readonly TokenStore _tokenStore = new();
    private bool _registerMode;
    private AuthResponse? _session;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += RestoreSession;
    }

    private async void RestoreSession(object sender, RoutedEventArgs e)
    {
        var savedToken = _tokenStore.ReadRefreshToken();
        if (string.IsNullOrWhiteSpace(savedToken)) return;
        try
        {
            _session = await _api.RefreshAsync(savedToken);
            _tokenStore.SaveRefreshToken(_session.RefreshToken);
            ShowDashboard(_session.User);
        }
        catch
        {
            _tokenStore.Clear();
            MessageText.Text = "نشست قبلی معتبر نبود؛ لطفاً دوباره وارد شوید.";
        }
    }

    private void Mode_Click(object sender, RoutedEventArgs e)
    {
        _registerMode = !_registerMode;
        DisplayNameLabel.Visibility = _registerMode ? Visibility.Visible : Visibility.Collapsed;
        DisplayNameInput.Visibility = _registerMode ? Visibility.Visible : Visibility.Collapsed;
        SubmitButton.Content = _registerMode ? "ایجاد حساب  ←" : "ورود به حساب  ←";
        ModeButton.Content = _registerMode ? "حساب دارید؟ وارد شوید" : "حساب ندارید؟ ثبت‌نام کنید";
        MessageText.Text = "";
    }

    private async void Submit_Click(object sender, RoutedEventArgs e)
    {
        SubmitButton.IsEnabled = false;
        MessageText.Foreground = System.Windows.Media.Brushes.LightSkyBlue;
        MessageText.Text = "در حال ارتباط امن با سرور...";
        try
        {
            var email = EmailInput.Text.Trim();
            var password = PasswordInput.Password;
            if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
                throw new InvalidOperationException("ایمیل و رمز عبور را وارد کنید.");

            _session = _registerMode
                ? await _api.RegisterAsync(email, password, DisplayNameInput.Text.Trim())
                : await _api.LoginAsync(email, password);
            _tokenStore.SaveRefreshToken(_session.RefreshToken);
            ShowDashboard(_session.User);
        }
        catch (Exception ex)
        {
            MessageText.Foreground = System.Windows.Media.Brushes.Salmon;
            MessageText.Text = ex.Message;
        }
        finally
        {
            SubmitButton.IsEnabled = true;
        }
    }

    private void ShowDashboard(UserProfile user)
    {
        AuthView.Visibility = Visibility.Collapsed;
        DashboardView.Visibility = Visibility.Visible;
        WelcomeText.Text = $"خوش آمدید، {user.DisplayName}";
        ProfileNameText.Text = user.DisplayName;
        ProfileEmailText.Text = user.Email;
        UserEmailText.Text = user.Email;
        DashboardMessage.Text = "";
    }

    private async void Logout_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            if (_session is not null)
                await _api.LogoutAsync(_session.RefreshToken);
        }
        catch (Exception ex)
        {
            DashboardMessage.Text = $"خروج از سرور کامل نشد: {ex.Message}";
        }
        finally
        {
            _session = null;
            _tokenStore.Clear();
            PasswordInput.Clear();
            DashboardView.Visibility = Visibility.Collapsed;
            AuthView.Visibility = Visibility.Visible;
            MessageText.Foreground = System.Windows.Media.Brushes.LightGreen;
            MessageText.Text = "از حساب خارج شدید.";
        }
    }
}
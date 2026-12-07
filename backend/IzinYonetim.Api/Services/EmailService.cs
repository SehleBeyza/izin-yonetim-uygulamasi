using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace IzinYonetim.Api.Services;

public interface IEmailService
{
    Task SendLeaveStatusEmailAsync(
        string toEmail,
        string fullName,
        string status,
        DateTime startDate,
        DateTime endDate);
}

public class EmailService : IEmailService
{
    private readonly IConfiguration _configuration;
    private readonly ILogger<EmailService> _logger;

    public EmailService(IConfiguration configuration, ILogger<EmailService> logger)
    {
        _configuration = configuration;
        _logger = logger;
    }

    public async Task SendLeaveStatusEmailAsync(
        string toEmail,
        string fullName,
        string status,
        DateTime startDate,
        DateTime endDate)
    {
        var host = _configuration["Smtp:Host"] ?? "localhost";
        var port = int.TryParse(_configuration["Smtp:Port"], out var parsedPort) ? parsedPort : 1025;
        var username = _configuration["Smtp:Username"];
        var password = _configuration["Smtp:Password"];
        var fromEmail = _configuration["Smtp:FromEmail"] ?? "noreply@izinyonetim.local";
        var fromName = _configuration["Smtp:FromName"] ?? "İzin Yönetim Sistemi";
        var useSsl = bool.TryParse(_configuration["Smtp:UseSsl"], out var parsedSsl) && parsedSsl;

        var statusLabel = status switch
        {
            "Approved" => "Onaylandı",
            "Rejected" => "Reddedildi",
            _ => status
        };

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromEmail));
        message.To.Add(new MailboxAddress(fullName, toEmail));
        message.Subject = $"İzin Talebiniz {statusLabel}";
        message.Body = new TextPart("plain")
        {
            Text =
                $"Merhaba {fullName},\n\n" +
                $"{startDate:dd.MM.yyyy} - {endDate:dd.MM.yyyy} tarihleri arasındaki izin talebinizin durumu güncellendi.\n" +
                $"Yeni Durum: {statusLabel}\n\n" +
                "İyi çalışmalar,\nİzin Yönetim Sistemi"
        };

        try
        {
            using var client = new SmtpClient { Timeout = 5000 };
            var socketOptions = useSsl ? SecureSocketOptions.Auto : SecureSocketOptions.None;

            await client.ConnectAsync(host, port, socketOptions);

            if (!string.IsNullOrWhiteSpace(username))
            {
                await client.AuthenticateAsync(username, password ?? string.Empty);
            }

            await client.SendAsync(message);
            await client.DisconnectAsync(true);

            _logger.LogInformation(
                "İzin durum e-postası gönderildi. Alıcı: {ToEmail}, Durum: {Status}",
                toEmail,
                status);
        }
        catch (Exception ex)
        {
            // SMTP erisim hatasinda API cokmemeli, sadece loglanmalidir.
            _logger.LogError(
                ex,
                "SMTP e-posta gönderimi başarısız oldu (Host: {Host}, Port: {Port}, Alıcı: {ToEmail}).",
                host,
                port,
                toEmail);
        }
    }
}

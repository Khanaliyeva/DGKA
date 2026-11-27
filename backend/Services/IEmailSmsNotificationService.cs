namespace DgkEsd.Api.Services;

/// <summary>
/// Xarici e-poçt və SMS bildiriş kanalları üçün abstraksiya (SMTP / Gov SMS Gateway inteqrasiyasına hazır).
/// </summary>
public interface IEmailSmsNotificationService
{
    Task SendEmailAsync(string toEmail, string subject, string body, CancellationToken cancellationToken = default);
    Task SendSmsAsync(string phoneNumber, string message, CancellationToken cancellationToken = default);
}

/// <summary>
/// MVP mərhələsi üçün log əsaslı mock e-poçt və SMS servisi.
/// </summary>
public class MockEmailSmsNotificationService : IEmailSmsNotificationService
{
    private readonly ILogger<MockEmailSmsNotificationService> _logger;

    public MockEmailSmsNotificationService(ILogger<MockEmailSmsNotificationService> logger)
    {
        _logger = logger;
    }

    public Task SendEmailAsync(string toEmail, string subject, string body, CancellationToken cancellationToken = default)
    {
        _logger.LogInformation(
            "[MOCK EMAIL] To: {Email} | Subject: {Subject} | Body: {Body}",
            toEmail,
            subject,
            body);
        return Task.CompletedTask;
    }

    public Task SendSmsAsync(string phoneNumber, string message, CancellationToken cancellationToken = default)
    {
        _logger.LogInformation(
            "[MOCK SMS] To: {Phone} | Message: {Message}",
            phoneNumber,
            message);
        return Task.CompletedTask;
    }
}

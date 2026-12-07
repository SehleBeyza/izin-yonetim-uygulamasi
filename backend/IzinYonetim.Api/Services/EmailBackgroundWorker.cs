namespace IzinYonetim.Api.Services;

public class EmailBackgroundWorker : BackgroundService
{
    private readonly BackgroundEmailQueue _emailQueue;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<EmailBackgroundWorker> _logger;

    public EmailBackgroundWorker(
        BackgroundEmailQueue emailQueue,
        IServiceScopeFactory scopeFactory,
        ILogger<EmailBackgroundWorker> logger)
    {
        _emailQueue = emailQueue;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("Arka plan e-posta kuyruğu servisi başlatıldı.");

        await foreach (var job in _emailQueue.ReadAllAsync(stoppingToken))
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

                await emailService.SendLeaveStatusEmailAsync(
                    job.ToEmail,
                    job.FullName,
                    job.Status,
                    job.StartDate,
                    job.EndDate);
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Arka plan e-posta işi işlenirken beklenmeyen hata oluştu (Alıcı: {ToEmail}).",
                    job.ToEmail);
            }
        }
    }
}

using IzinYonetim.Api.Data;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace IzinYonetim.Api.Services;

public class DatabaseHealthCheck : IHealthCheck
{
    private readonly AppDbContext _dbContext;

    public DatabaseHealthCheck(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var canConnect = await _dbContext.Database.CanConnectAsync(cancellationToken);
            return canConnect
                ? HealthCheckResult.Healthy("PostgreSQL bağlantısı aktif.")
                : HealthCheckResult.Unhealthy("PostgreSQL veritabanına erişilemiyor.");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("PostgreSQL sağlık kontrolü başarısız.", ex);
        }
    }
}

public class MemoryHealthCheck : IHealthCheck
{
    private const long DegradedThresholdBytes = 512L * 1024 * 1024;  // 512 MB
    private const long UnhealthyThresholdBytes = 1024L * 1024 * 1024; // 1 GB

    public Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var allocatedBytes = GC.GetTotalMemory(forceFullCollection: false);
        var allocatedMb = Math.Round(allocatedBytes / (1024.0 * 1024.0), 2);
        var data = new Dictionary<string, object>
        {
            ["allocatedMB"] = allocatedMb
        };

        if (allocatedBytes >= UnhealthyThresholdBytes)
        {
            return Task.FromResult(HealthCheckResult.Unhealthy(
                $"Bellek kullanımı kritik seviyede ({allocatedMb} MB).",
                data: data));
        }

        if (allocatedBytes >= DegradedThresholdBytes)
        {
            return Task.FromResult(HealthCheckResult.Degraded(
                $"Bellek kullanımı yüksek ({allocatedMb} MB).",
                data: data));
        }

        return Task.FromResult(HealthCheckResult.Healthy(
            $"Bellek kullanımı normal ({allocatedMb} MB).",
            data: data));
    }
}

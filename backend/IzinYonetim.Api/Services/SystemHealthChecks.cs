using IzinYonetim.Api.Data;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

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

public class RabbitMqHealthCheck : IHealthCheck
{
    private readonly RabbitMqOptions _options;

    public RabbitMqHealthCheck(IOptions<RabbitMqOptions> options)
    {
        _options = options.Value;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var factory = _options.CreateConnectionFactory();
            await using var connection = await factory.CreateConnectionAsync(cancellationToken);
            return connection.IsOpen
                ? HealthCheckResult.Healthy($"RabbitMQ bağlantısı aktif (Kuyruk: {_options.QueueName}).")
                : HealthCheckResult.Unhealthy("RabbitMQ bağlantısı açılamadı.");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("RabbitMQ sağlık kontrolü başarısız.", ex);
        }
    }
}

public class RedisHealthCheck : IHealthCheck
{
    private readonly IConfiguration _configuration;

    public RedisHealthCheck(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var connStr = _configuration["Redis:ConnectionString"] ?? "localhost:6379";
        try
        {
            var options = ConfigurationOptions.Parse(connStr);
            options.ConnectTimeout = 3000;
            options.SyncTimeout = 3000;
            options.AbortOnConnectFail = true;

            await using var mux = await ConnectionMultiplexer.ConnectAsync(options);
            var latency = await mux.GetDatabase().PingAsync();
            var latencyMs = Math.Round(latency.TotalMilliseconds, 2);

            return HealthCheckResult.Healthy(
                $"Redis bağlantısı aktif ({latencyMs} ms).",
                data: new Dictionary<string, object> { ["latencyMs"] = latencyMs });
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("Redis sağlık kontrolü başarısız.", ex);
        }
    }
}

using System.Text.Json;
using System.Text.Json.Serialization;
using IzinYonetim.Api.Models;
using Microsoft.Extensions.Caching.Distributed;

namespace IzinYonetim.Api.Services;

public interface ILeaveCacheService
{
    Task<List<LeaveRequest>?> GetLeavesAsync(string role, string userId, CancellationToken cancellationToken = default);

    Task SetLeavesAsync(string role, string userId, List<LeaveRequest> leaves, CancellationToken cancellationToken = default);

    Task InvalidateAsync(string requesterId, string? managerId, CancellationToken cancellationToken = default);

    Task InvalidateManagersAndOwnerAsync(IEnumerable<string> managerIds, CancellationToken cancellationToken = default);
}

public class LeaveCacheService : ILeaveCacheService
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromSeconds(60);

    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly IDistributedCache _cache;
    private readonly ILogger<LeaveCacheService> _logger;

    public LeaveCacheService(IDistributedCache cache, ILogger<LeaveCacheService> logger)
    {
        _cache = cache;
        _logger = logger;
    }

    private static string BuildKey(string role, string userId) => role switch
    {
        "Owner" => "leaves:owner",
        "Manager" => $"leaves:manager:{userId}",
        _ => $"leaves:employee:{userId}"
    };

    public async Task<List<LeaveRequest>?> GetLeavesAsync(
        string role,
        string userId,
        CancellationToken cancellationToken = default)
    {
        var key = BuildKey(role, userId);
        try
        {
            var cachedJson = await _cache.GetStringAsync(key, cancellationToken);
            if (string.IsNullOrWhiteSpace(cachedJson))
            {
                return null;
            }

            return JsonSerializer.Deserialize<List<LeaveRequest>>(cachedJson, SerializerOptions);
        }
        catch (Exception ex)
        {
            // Cache hatasinda API cokmemeli, veritabanindan okumaya devam etmelidir
            _logger.LogWarning(ex, "Cache okuma başarısız oldu (Key: {Key}), veritabanına düşülüyor.", key);
            return null;
        }
    }

    public async Task SetLeavesAsync(
        string role,
        string userId,
        List<LeaveRequest> leaves,
        CancellationToken cancellationToken = default)
    {
        var key = BuildKey(role, userId);
        try
        {
            var payload = JsonSerializer.Serialize(leaves, SerializerOptions);
            var options = new DistributedCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = CacheTtl
            };

            await _cache.SetStringAsync(key, payload, options, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Cache yazma başarısız oldu (Key: {Key}).", key);
        }
    }

    public async Task InvalidateAsync(
        string requesterId,
        string? managerId,
        CancellationToken cancellationToken = default)
    {
        var keys = new List<string>
        {
            "leaves:owner",
            $"leaves:employee:{requesterId}"
        };

        if (!string.IsNullOrWhiteSpace(managerId))
        {
            keys.Add($"leaves:manager:{managerId}");
        }

        foreach (var key in keys)
        {
            try
            {
                await _cache.RemoveAsync(key, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Cache temizleme başarısız oldu (Key: {Key}).", key);
            }
        }
    }

    public async Task InvalidateManagersAndOwnerAsync(
        IEnumerable<string> managerIds,
        CancellationToken cancellationToken = default)
    {
        var keys = new HashSet<string> { "leaves:owner" };
        foreach (var managerId in managerIds.Where(id => !string.IsNullOrWhiteSpace(id)))
        {
            keys.Add($"leaves:manager:{managerId}");
        }

        foreach (var key in keys)
        {
            try
            {
                await _cache.RemoveAsync(key, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Cache temizleme başarısız oldu (Key: {Key}).", key);
            }
        }
    }
}

using IzinYonetim.Api.Data;
using IzinYonetim.Api.Hubs;
using IzinYonetim.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace IzinYonetim.Api.Services;

public interface IDelegationService
{
    Task<List<LeaveDelegation>> GetActiveDelegationsForDelegateAsync(
        string delegateUserId,
        CancellationToken cancellationToken = default);

    Task<List<string>> GetActiveDelegateIdsForDelegatorAsync(
        string delegatorId,
        CancellationToken cancellationToken = default);

    Task<List<string>> GetActiveOwnerDelegateIdsAsync(CancellationToken cancellationToken = default);

    Task<List<LeaveDelegation>> CreateForRoleAsync(
        ApplicationUser delegator,
        string delegatorRole,
        DateTime startDate,
        DateTime endDate,
        string note,
        int? sourceLeaveRequestId = null,
        CancellationToken cancellationToken = default);

    Task DeactivateBySourceLeaveAsync(int leaveRequestId, CancellationToken cancellationToken = default);

    Task<LeaveDelegation?> RevokeAsync(
        int delegationId,
        string currentUserId,
        string currentRole,
        CancellationToken cancellationToken = default);
}

public class DelegationService : IDelegationService
{
    private readonly AppDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ILeaveCacheService _cacheService;
    private readonly IHubContext<LeaveHub> _hubContext;

    public DelegationService(
        AppDbContext context,
        UserManager<ApplicationUser> userManager,
        ILeaveCacheService cacheService,
        IHubContext<LeaveHub> hubContext)
    {
        _context = context;
        _userManager = userManager;
        _cacheService = cacheService;
        _hubContext = hubContext;
    }

    public async Task<List<LeaveDelegation>> GetActiveDelegationsForDelegateAsync(
        string delegateUserId,
        CancellationToken cancellationToken = default)
    {
        var today = DateTime.UtcNow.Date;
        return await _context.LeaveDelegations
            .Where(d => d.DelegateId == delegateUserId
                && d.IsActive
                && d.StartDate <= today
                && d.EndDate >= today)
            .OrderByDescending(d => d.CreatedAt)
            .ToListAsync(cancellationToken);
    }

    public async Task<List<string>> GetActiveDelegateIdsForDelegatorAsync(
        string delegatorId,
        CancellationToken cancellationToken = default)
    {
        var today = DateTime.UtcNow.Date;
        return await _context.LeaveDelegations
            .Where(d => d.DelegatorId == delegatorId
                && d.IsActive
                && d.StartDate <= today
                && d.EndDate >= today)
            .Select(d => d.DelegateId)
            .Distinct()
            .ToListAsync(cancellationToken);
    }

    public async Task<List<string>> GetActiveOwnerDelegateIdsAsync(CancellationToken cancellationToken = default)
    {
        var today = DateTime.UtcNow.Date;
        return await _context.LeaveDelegations
            .Where(d => d.DelegatorRole == "Owner"
                && d.IsActive
                && d.StartDate <= today
                && d.EndDate >= today)
            .Select(d => d.DelegateId)
            .Distinct()
            .ToListAsync(cancellationToken);
    }

    public async Task<List<LeaveDelegation>> CreateForRoleAsync(
        ApplicationUser delegator,
        string delegatorRole,
        DateTime startDate,
        DateTime endDate,
        string note,
        int? sourceLeaveRequestId = null,
        CancellationToken cancellationToken = default)
    {
        if (delegatorRole != "Manager" && delegatorRole != "Owner")
        {
            return [];
        }

        // Kural:
        // - 1. Mudur -> 2. Mudur'e, 2. Mudur -> 1. Mudur'e vekalet birakir
        // - Patron -> her iki Mudur'e birden vekalet birakir
        var managers = (await _userManager.GetUsersInRoleAsync("Manager"))
            .OrderBy(u => u.Email)
            .ToList();

        var targets = delegatorRole == "Owner"
            ? managers
            : managers.Where(m => m.Id != delegator.Id).ToList();

        if (targets.Count == 0)
        {
            return [];
        }

        var normalizedStart = DateTime.SpecifyKind(startDate.Date, DateTimeKind.Utc);
        var normalizedEnd = DateTime.SpecifyKind(endDate.Date, DateTimeKind.Utc);

        if (sourceLeaveRequestId.HasValue)
        {
            var existingForLeave = await _context.LeaveDelegations
                .Where(d => d.SourceLeaveRequestId == sourceLeaveRequestId.Value && d.IsActive)
                .ToListAsync(cancellationToken);

            if (existingForLeave.Count > 0)
            {
                return existingForLeave;
            }
        }

        var created = new List<LeaveDelegation>();
        foreach (var target in targets)
        {
            created.Add(new LeaveDelegation
            {
                DelegatorId = delegator.Id,
                DelegatorName = delegator.FullName,
                DelegatorRole = delegatorRole,
                DelegateId = target.Id,
                DelegateName = target.FullName,
                DelegateRole = "Manager",
                SourceLeaveRequestId = sourceLeaveRequestId,
                StartDate = normalizedStart,
                EndDate = normalizedEnd,
                Note = string.IsNullOrWhiteSpace(note)
                    ? "İzin nedeniyle otomatik vekalet"
                    : note.Trim(),
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            });
        }

        _context.LeaveDelegations.AddRange(created);
        await _context.SaveChangesAsync(cancellationToken);

        var affectedManagerIds = targets.Select(t => t.Id).Append(delegator.Id).Distinct().ToList();
        await _cacheService.InvalidateManagersAndOwnerAsync(affectedManagerIds, cancellationToken);

        foreach (var delegation in created)
        {
            await _hubContext.Clients.User(delegation.DelegateId)
                .SendAsync("DelegationChanged", delegation, cancellationToken);
        }
        await _hubContext.Clients.Group(LeaveHub.OwnerGroup)
            .SendAsync("DelegationChanged", created[0], cancellationToken);

        return created;
    }

    public async Task DeactivateBySourceLeaveAsync(int leaveRequestId, CancellationToken cancellationToken = default)
    {
        var linked = await _context.LeaveDelegations
            .Where(d => d.SourceLeaveRequestId == leaveRequestId && d.IsActive)
            .ToListAsync(cancellationToken);

        if (linked.Count == 0)
        {
            return;
        }

        foreach (var item in linked)
        {
            item.IsActive = false;
        }

        await _context.SaveChangesAsync(cancellationToken);

        var affectedManagerIds = linked.SelectMany(d => new[] { d.DelegateId, d.DelegatorId }).Distinct().ToList();
        await _cacheService.InvalidateManagersAndOwnerAsync(affectedManagerIds, cancellationToken);

        foreach (var delegation in linked)
        {
            await _hubContext.Clients.User(delegation.DelegateId)
                .SendAsync("DelegationChanged", delegation, cancellationToken);
        }
    }

    public async Task<LeaveDelegation?> RevokeAsync(
        int delegationId,
        string currentUserId,
        string currentRole,
        CancellationToken cancellationToken = default)
    {
        var delegation = await _context.LeaveDelegations.FindAsync([delegationId], cancellationToken);
        if (delegation is null)
        {
            return null;
        }

        if (currentRole != "Owner" && delegation.DelegatorId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bu vekaleti sonlandırma yetkiniz yok.");
        }

        delegation.IsActive = false;
        await _context.SaveChangesAsync(cancellationToken);

        await _cacheService.InvalidateManagersAndOwnerAsync(
            [delegation.DelegateId, delegation.DelegatorId],
            cancellationToken);

        await _hubContext.Clients.User(delegation.DelegateId)
            .SendAsync("DelegationChanged", delegation, cancellationToken);
        await _hubContext.Clients.Group(LeaveHub.OwnerGroup)
            .SendAsync("DelegationChanged", delegation, cancellationToken);

        return delegation;
    }
}

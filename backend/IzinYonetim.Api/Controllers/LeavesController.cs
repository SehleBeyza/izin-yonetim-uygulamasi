using System.Security.Claims;
using IzinYonetim.Api.Data;
using IzinYonetim.Api.Hubs;
using IzinYonetim.Api.Models;
using IzinYonetim.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace IzinYonetim.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class LeavesController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IEmailService _emailService;
    private readonly IHubContext<LeaveHub> _hubContext;

    public LeavesController(
        AppDbContext context,
        UserManager<ApplicationUser> userManager,
        IEmailService emailService,
        IHubContext<LeaveHub> hubContext)
    {
        _context = context;
        _userManager = userManager;
        _emailService = emailService;
        _hubContext = hubContext;
    }

    public record CreateLeaveDto(DateTime StartDate, DateTime EndDate, string Reason);

    private string CurrentUserId =>
        User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("UserId") ?? string.Empty;

    private string CurrentRole =>
        User.FindFirstValue(ClaimTypes.Role) ?? User.FindFirstValue("Role") ?? string.Empty;

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        if (CurrentRole == "Owner")
        {
            var all = await _context.LeaveRequests
                .OrderByDescending(l => l.CreatedAt)
                .ToListAsync();
            return Ok(all);
        }

        if (CurrentRole == "Manager")
        {
            var myEmployeeIds = await _userManager.Users
                .Where(u => u.ManagerId == CurrentUserId)
                .Select(u => u.Id)
                .ToListAsync();

            var teamLeaves = await _context.LeaveRequests
                .Where(l => myEmployeeIds.Contains(l.RequesterId))
                .OrderByDescending(l => l.CreatedAt)
                .ToListAsync();
            return Ok(teamLeaves);
        }

        // Employee: sadece kendi talepleri
        var myLeaves = await _context.LeaveRequests
            .Where(l => l.RequesterId == CurrentUserId)
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync();
        return Ok(myLeaves);
    }

    [HttpGet("audit-logs")]
    public async Task<IActionResult> GetAuditLogs()
    {
        if (CurrentRole == "Owner")
        {
            var allLogs = await _context.LeaveAuditLogs
                .OrderByDescending(a => a.CreatedAt)
                .ThenByDescending(a => a.Id)
                .Take(200)
                .ToListAsync();
            return Ok(allLogs);
        }

        if (CurrentRole == "Manager")
        {
            var myEmployeeIds = await _userManager.Users
                .Where(u => u.ManagerId == CurrentUserId)
                .Select(u => u.Id)
                .ToListAsync();

            var teamLogs = await _context.LeaveAuditLogs
                .Where(a => myEmployeeIds.Contains(a.RequesterId) || a.RequesterId == CurrentUserId)
                .OrderByDescending(a => a.CreatedAt)
                .ThenByDescending(a => a.Id)
                .Take(200)
                .ToListAsync();
            return Ok(teamLogs);
        }

        // Employee: sadece kendi izinlerine ait islem gecmisi
        var myLogs = await _context.LeaveAuditLogs
            .Where(a => a.RequesterId == CurrentUserId)
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .Take(200)
            .ToListAsync();
        return Ok(myLogs);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var leave = await _context.LeaveRequests.FindAsync(id);
        if (leave is null)
            return NotFound(new { message = "İzin talebi bulunamadı." });

        if (CurrentRole == "Owner")
            return Ok(leave);

        if (CurrentRole == "Employee" && leave.RequesterId == CurrentUserId)
            return Ok(leave);

        if (CurrentRole == "Manager")
        {
            var requester = await _userManager.FindByIdAsync(leave.RequesterId);
            if (requester?.ManagerId == CurrentUserId)
                return Ok(leave);
        }

        return Forbid();
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateLeaveDto dto)
    {
        if (dto.StartDate == default || dto.EndDate == default)
            return BadRequest(new { message = "Geçerli başlangıç ve bitiş tarihi giriniz." });

        if (dto.EndDate.Date < dto.StartDate.Date)
            return BadRequest(new { message = "Bitiş tarihi başlangıç tarihinden önce olamaz." });

        if (string.IsNullOrWhiteSpace(dto.Reason))
            return BadRequest(new { message = "İzin sebebi boş bırakılamaz." });

        if (dto.Reason.Trim().Length > 500)
            return BadRequest(new { message = "İzin sebebi en fazla 500 karakter olabilir." });

        var user = await _userManager.FindByIdAsync(CurrentUserId);
        if (user is null)
            return Unauthorized();

        var leave = new LeaveRequest
        {
            RequesterId = user.Id,
            RequesterName = user.FullName,
            RequesterRole = CurrentRole,
            StartDate = DateTime.SpecifyKind(dto.StartDate.Date, DateTimeKind.Utc),
            EndDate = DateTime.SpecifyKind(dto.EndDate.Date, DateTimeKind.Utc),
            Reason = dto.Reason.Trim(),
            Status = LeaveStatus.Pending,
            CreatedAt = DateTime.UtcNow
        };

        _context.LeaveRequests.Add(leave);
        await _context.SaveChangesAsync();

        var auditLog = new LeaveAuditLog
        {
            LeaveRequestId = leave.Id,
            RequesterId = user.Id,
            RequesterName = user.FullName,
            ActorId = user.Id,
            ActorName = user.FullName,
            ActorRole = CurrentRole,
            Action = AuditAction.Created,
            OldStatus = null,
            NewStatus = LeaveStatus.Pending,
            Description = $"{leave.StartDate:dd.MM.yyyy} - {leave.EndDate:dd.MM.yyyy} tarihleri için izin talebi oluşturuldu: {leave.Reason}",
            CreatedAt = leave.CreatedAt
        };

        _context.LeaveAuditLogs.Add(auditLog);
        await _context.SaveChangesAsync();

        // Canli bildirim: Clients.All kesinlikle kullanilmaz, yalnizca yetkili hedeflere gonderilir
        await _hubContext.Clients.User(user.Id).SendAsync("AuditLogCreated", auditLog);

        if (CurrentRole == "Employee")
        {
            if (!string.IsNullOrWhiteSpace(user.ManagerId))
            {
                await _hubContext.Clients.User(user.ManagerId).SendAsync("LeaveCreated", leave);
                await _hubContext.Clients.User(user.ManagerId).SendAsync("AuditLogCreated", auditLog);
            }

            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveCreated", leave);
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("AuditLogCreated", auditLog);
        }
        else if (CurrentRole == "Manager")
        {
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveCreated", leave);
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("AuditLogCreated", auditLog);
        }

        return CreatedAtAction(nameof(GetById), new { id = leave.Id }, leave);
    }

    [HttpPut("{id:int}/approve")]
    public Task<IActionResult> Approve(int id) => UpdateStatusAsync(id, LeaveStatus.Approved);

    [HttpPut("{id:int}/reject")]
    public Task<IActionResult> Reject(int id) => UpdateStatusAsync(id, LeaveStatus.Rejected);

    private async Task<IActionResult> UpdateStatusAsync(int id, LeaveStatus newStatus)
    {
        // Personel veya yetkisiz rol onay/red yapamaz -> 403 Forbidden
        if (CurrentRole != "Manager" && CurrentRole != "Owner")
            return Forbid();

        var leave = await _context.LeaveRequests.FindAsync(id);
        if (leave is null)
            return NotFound(new { message = "İzin talebi bulunamadı." });

        // Mudur kendi iznini onaylayamaz/reddedemez -> 403 Forbidden
        if (leave.RequesterId == CurrentUserId)
            return Forbid();

        var requester = await _userManager.FindByIdAsync(leave.RequesterId);

        // Mudur sadece kendine bagli 5 personelin iznini yonetebilir -> 403 Forbidden
        if (CurrentRole == "Manager" && requester?.ManagerId != CurrentUserId)
            return Forbid();

        var oldStatus = leave.Status;
        leave.Status = newStatus;

        var actorName = User.FindFirstValue("FullName");
        if (string.IsNullOrWhiteSpace(actorName))
        {
            var actorUser = await _userManager.FindByIdAsync(CurrentUserId);
            actorName = actorUser?.FullName ?? "Yetkili Kullanıcı";
        }

        var statusLabel = newStatus == LeaveStatus.Approved ? "onaylandı" : "reddedildi";
        var auditLog = new LeaveAuditLog
        {
            LeaveRequestId = leave.Id,
            RequesterId = leave.RequesterId,
            RequesterName = leave.RequesterName,
            ActorId = CurrentUserId,
            ActorName = actorName,
            ActorRole = CurrentRole,
            Action = newStatus == LeaveStatus.Approved ? AuditAction.Approved : AuditAction.Rejected,
            OldStatus = oldStatus,
            NewStatus = newStatus,
            Description = $"{leave.RequesterName} kullanıcısının #{leave.Id} numaralı izin talebi {statusLabel}.",
            CreatedAt = DateTime.UtcNow
        };

        _context.LeaveAuditLogs.Add(auditLog);
        await _context.SaveChangesAsync();

        if (!string.IsNullOrWhiteSpace(requester?.Email))
        {
            await _emailService.SendLeaveStatusEmailAsync(
                requester.Email,
                requester.FullName,
                newStatus.ToString(),
                leave.StartDate,
                leave.EndDate);
        }

        // Canli bildirim: talebi acan kullanicinin ekrani ve islem gecmisi aninda guncellenir
        await _hubContext.Clients.User(leave.RequesterId).SendAsync("LeaveUpdated", leave);
        await _hubContext.Clients.User(leave.RequesterId).SendAsync("AuditLogCreated", auditLog);

        // Yetki sinirini asmadan ilgili diger yonetici/patron ekranlarini da guncel tut
        if (CurrentRole == "Manager")
        {
            await _hubContext.Clients.User(CurrentUserId).SendAsync("AuditLogCreated", auditLog);
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveUpdated", leave);
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("AuditLogCreated", auditLog);
        }
        else if (CurrentRole == "Owner")
        {
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("AuditLogCreated", auditLog);
            if (!string.IsNullOrWhiteSpace(requester?.ManagerId))
            {
                await _hubContext.Clients.User(requester.ManagerId).SendAsync("LeaveUpdated", leave);
                await _hubContext.Clients.User(requester.ManagerId).SendAsync("AuditLogCreated", auditLog);
            }
        }

        return Ok(leave);
    }
}
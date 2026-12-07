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

        // Canli bildirim: Clients.All kesinlikle kullanilmaz, yalnizca yetkili hedeflere gonderilir
        if (CurrentRole == "Employee")
        {
            if (!string.IsNullOrWhiteSpace(user.ManagerId))
            {
                await _hubContext.Clients.User(user.ManagerId).SendAsync("LeaveCreated", leave);
            }

            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveCreated", leave);
        }
        else if (CurrentRole == "Manager")
        {
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveCreated", leave);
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

        leave.Status = newStatus;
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

        // Canli bildirim: talebi acan kullanicinin ekrani aninda guncellenir
        await _hubContext.Clients.User(leave.RequesterId).SendAsync("LeaveUpdated", leave);

        // Yetki sinirini asmadan ilgili diger yonetici/patron ekranlarini da guncel tut
        if (CurrentRole == "Manager")
        {
            await _hubContext.Clients.Group(LeaveHub.OwnerGroup).SendAsync("LeaveUpdated", leave);
        }
        else if (CurrentRole == "Owner" && !string.IsNullOrWhiteSpace(requester?.ManagerId))
        {
            await _hubContext.Clients.User(requester.ManagerId).SendAsync("LeaveUpdated", leave);
        }

        return Ok(leave);
    }
}
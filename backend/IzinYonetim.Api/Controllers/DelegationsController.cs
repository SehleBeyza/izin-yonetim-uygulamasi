using System.Security.Claims;
using IzinYonetim.Api.Data;
using IzinYonetim.Api.Models;
using IzinYonetim.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IzinYonetim.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DelegationsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IDelegationService _delegationService;

    public DelegationsController(
        AppDbContext context,
        UserManager<ApplicationUser> userManager,
        IDelegationService delegationService)
    {
        _context = context;
        _userManager = userManager;
        _delegationService = delegationService;
    }

    public record CreateDelegationDto(DateTime StartDate, DateTime EndDate, string? Note);

    private string CurrentUserId =>
        User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("UserId") ?? string.Empty;

    private string CurrentRole =>
        User.FindFirstValue(ClaimTypes.Role) ?? User.FindFirstValue("Role") ?? string.Empty;

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        if (CurrentRole == "Owner")
        {
            var all = await _context.LeaveDelegations
                .OrderByDescending(d => d.IsActive)
                .ThenByDescending(d => d.CreatedAt)
                .ToListAsync();
            return Ok(all);
        }

        if (CurrentRole == "Manager")
        {
            var mine = await _context.LeaveDelegations
                .Where(d => d.DelegatorId == CurrentUserId || d.DelegateId == CurrentUserId)
                .OrderByDescending(d => d.IsActive)
                .ThenByDescending(d => d.CreatedAt)
                .ToListAsync();
            return Ok(mine);
        }

        return Ok(Array.Empty<LeaveDelegation>());
    }

    [HttpGet("active-incoming")]
    public async Task<IActionResult> GetActiveIncoming()
    {
        if (CurrentRole != "Manager")
        {
            return Ok(Array.Empty<LeaveDelegation>());
        }

        var active = await _delegationService.GetActiveDelegationsForDelegateAsync(CurrentUserId);
        return Ok(active);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateDelegationDto dto)
    {
        if (CurrentRole != "Manager" && CurrentRole != "Owner")
        {
            return Forbid();
        }

        if (dto.StartDate == default || dto.EndDate == default)
        {
            return BadRequest(new { message = "Geçerli başlangıç ve bitiş tarihi giriniz." });
        }

        if (dto.EndDate.Date < dto.StartDate.Date)
        {
            return BadRequest(new { message = "Bitiş tarihi başlangıç tarihinden önce olamaz." });
        }

        var note = string.IsNullOrWhiteSpace(dto.Note)
            ? (CurrentRole == "Owner"
                ? "Patron izni / yokluğu nedeniyle her iki müdüre vekalet"
                : "Yıllık izin / yokluk nedeniyle diğer müdüre vekalet")
            : dto.Note.Trim();

        if (note.Length > 500)
        {
            return BadRequest(new { message = "Vekalet notu en fazla 500 karakter olabilir." });
        }

        var user = await _userManager.FindByIdAsync(CurrentUserId);
        if (user is null)
        {
            return Unauthorized();
        }

        var created = await _delegationService.CreateForRoleAsync(
            user,
            CurrentRole,
            dto.StartDate,
            dto.EndDate,
            note);

        if (created.Count == 0)
        {
            return BadRequest(new { message = "Vekalet devredilebilecek uygun müdür bulunamadı." });
        }

        return Ok(created);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Revoke(int id)
    {
        if (CurrentRole != "Manager" && CurrentRole != "Owner")
        {
            return Forbid();
        }

        try
        {
            var revoked = await _delegationService.RevokeAsync(id, CurrentUserId, CurrentRole);
            if (revoked is null)
            {
                return NotFound(new { message = "Vekalet kaydı bulunamadı." });
            }

            return Ok(revoked);
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
    }
}

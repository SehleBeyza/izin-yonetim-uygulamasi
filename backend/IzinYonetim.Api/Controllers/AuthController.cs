using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using IzinYonetim.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;

namespace IzinYonetim.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IConfiguration _configuration;

    public AuthController(UserManager<ApplicationUser> userManager, IConfiguration configuration)
    {
        _userManager = userManager;
        _configuration = configuration;
    }

    public record LoginRequest(string Email, string Password);

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new { message = "E-posta ve şifre zorunludur." });

        var user = await _userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !await _userManager.CheckPasswordAsync(user, request.Password))
            return Unauthorized(new { message = "Geçersiz e-posta veya şifre." });

        var roles = await _userManager.GetRolesAsync(user);
        var role = roles.FirstOrDefault() ?? "Employee";

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id),
            new("UserId", user.Id),
            new("FullName", user.FullName),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new(ClaimTypes.Role, role),
            new("Role", role),
            new("ManagerId", user.ManagerId ?? string.Empty)
        };

        var jwtKey = string.IsNullOrWhiteSpace(_configuration["Jwt:Key"])
            ? "SuperGizliIzinYonetimJwtAnahtari2026EnAz32Karakter!"
            : _configuration["Jwt:Key"]!;
        var jwtIssuer = string.IsNullOrWhiteSpace(_configuration["Jwt:Issuer"])
            ? "IzinYonetimApi"
            : _configuration["Jwt:Issuer"]!;
        var jwtAudience = string.IsNullOrWhiteSpace(_configuration["Jwt:Audience"])
            ? "IzinYonetimClient"
            : _configuration["Jwt:Audience"]!;

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: jwtIssuer,
            audience: jwtAudience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(8),
            signingCredentials: creds
        );

        return Ok(new
        {
            token = new JwtSecurityTokenHandler().WriteToken(token),
            user = new
            {
                id = user.Id,
                fullName = user.FullName,
                email = user.Email,
                role,
                managerId = user.ManagerId
            }
        });
    }

    [HttpGet("me")]
    [Authorize]
    public IActionResult Me()
    {
        return Ok(new
        {
            id = User.FindFirstValue("UserId") ?? User.FindFirstValue(ClaimTypes.NameIdentifier),
            fullName = User.FindFirstValue("FullName"),
            email = User.FindFirstValue(ClaimTypes.Email),
            role = User.FindFirstValue("Role") ?? User.FindFirstValue(ClaimTypes.Role),
            managerId = User.FindFirstValue("ManagerId")
        });
    }
}

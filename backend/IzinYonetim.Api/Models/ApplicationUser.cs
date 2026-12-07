using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Identity;

namespace IzinYonetim.Api.Models;

public class ApplicationUser : IdentityUser
{
    public string FullName { get; set; } = string.Empty;

    public string? ManagerId { get; set; }

    [JsonIgnore]
    public ApplicationUser? Manager { get; set; }

    [JsonIgnore]
    public ICollection<ApplicationUser> Subordinates { get; set; } = new List<ApplicationUser>();
}

using System.Text.Json.Serialization;

namespace IzinYonetim.Api.Models;

public enum AuditAction
{
    Created,
    Approved,
    Rejected
}

public class LeaveAuditLog
{
    public int Id { get; set; }

    public int LeaveRequestId { get; set; }

    public string RequesterId { get; set; } = string.Empty;

    public string RequesterName { get; set; } = string.Empty;

    public string ActorId { get; set; } = string.Empty;

    public string ActorName { get; set; } = string.Empty;

    public string ActorRole { get; set; } = string.Empty;

    public AuditAction Action { get; set; }

    public LeaveStatus? OldStatus { get; set; }

    public LeaveStatus NewStatus { get; set; }

    public string Description { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [JsonIgnore]
    public LeaveRequest? LeaveRequest { get; set; }
}

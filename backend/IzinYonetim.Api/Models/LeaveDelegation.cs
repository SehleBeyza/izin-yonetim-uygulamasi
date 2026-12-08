using System.Text.Json.Serialization;

namespace IzinYonetim.Api.Models;

public class LeaveDelegation
{
    public int Id { get; set; }

    public string DelegatorId { get; set; } = string.Empty;

    public string DelegatorName { get; set; } = string.Empty;

    public string DelegatorRole { get; set; } = string.Empty;

    public string DelegateId { get; set; } = string.Empty;

    public string DelegateName { get; set; } = string.Empty;

    public string DelegateRole { get; set; } = string.Empty;

    public int? SourceLeaveRequestId { get; set; }

    public DateTime StartDate { get; set; }

    public DateTime EndDate { get; set; }

    public string Note { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [JsonIgnore]
    public LeaveRequest? SourceLeaveRequest { get; set; }
}

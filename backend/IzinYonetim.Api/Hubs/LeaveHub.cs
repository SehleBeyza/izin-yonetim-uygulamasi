using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace IzinYonetim.Api.Hubs;

[Authorize]
public class LeaveHub : Hub
{
    public const string OwnerGroup = "Owner";

    private readonly ILogger<LeaveHub> _logger;

    public LeaveHub(ILogger<LeaveHub> logger)
    {
        _logger = logger;
    }

    public override async Task OnConnectedAsync()
    {
        var userId = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? Context.User?.FindFirstValue("UserId");
        var role = Context.User?.FindFirstValue(ClaimTypes.Role)
            ?? Context.User?.FindFirstValue("Role");

        if (role == "Owner")
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, OwnerGroup);
        }

        _logger.LogInformation(
            "SignalR bağlantısı açıldı. ConnectionId: {ConnectionId}, UserId: {UserId}, Role: {Role}",
            Context.ConnectionId,
            userId,
            role);

        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _logger.LogInformation(
            "SignalR bağlantısı kapandı. ConnectionId: {ConnectionId}",
            Context.ConnectionId);

        await base.OnDisconnectedAsync(exception);
    }
}

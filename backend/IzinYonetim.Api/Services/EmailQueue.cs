using System.Threading.Channels;

namespace IzinYonetim.Api.Services;

public record EmailNotificationJob(
    string ToEmail,
    string FullName,
    string Status,
    DateTime StartDate,
    DateTime EndDate);

public interface IEmailQueue
{
    ValueTask EnqueueAsync(EmailNotificationJob job, CancellationToken cancellationToken = default);

    IAsyncEnumerable<EmailNotificationJob> ReadAllAsync(CancellationToken cancellationToken);
}

public class BackgroundEmailQueue : IEmailQueue
{
    private readonly Channel<EmailNotificationJob> _channel;

    public BackgroundEmailQueue()
    {
        var options = new BoundedChannelOptions(500)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = false
        };

        _channel = Channel.CreateBounded<EmailNotificationJob>(options);
    }

    public ValueTask EnqueueAsync(EmailNotificationJob job, CancellationToken cancellationToken = default)
        => _channel.Writer.WriteAsync(job, cancellationToken);

    public IAsyncEnumerable<EmailNotificationJob> ReadAllAsync(CancellationToken cancellationToken)
        => _channel.Reader.ReadAllAsync(cancellationToken);
}

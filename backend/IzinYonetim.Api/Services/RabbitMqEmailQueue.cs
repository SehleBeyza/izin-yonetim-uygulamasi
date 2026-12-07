using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;

namespace IzinYonetim.Api.Services;

public class RabbitMqOptions
{
    public bool Enabled { get; set; }

    public string Host { get; set; } = "localhost";

    public int Port { get; set; } = 5672;

    public string Username { get; set; } = "guest";

    public string Password { get; set; } = "guest";

    public string QueueName { get; set; } = "leave-email-notifications";

    public ConnectionFactory CreateConnectionFactory() => new()
    {
        HostName = Host,
        Port = Port,
        UserName = Username,
        Password = Password,
        RequestedConnectionTimeout = TimeSpan.FromSeconds(5)
    };
}

public class RabbitMqEmailQueue : IEmailQueue, IAsyncDisposable
{
    private readonly RabbitMqOptions _options;
    private readonly ILogger<RabbitMqEmailQueue> _logger;
    private readonly SemaphoreSlim _lock = new(1, 1);

    private IConnection? _connection;
    private IChannel? _channel;

    public RabbitMqEmailQueue(
        IOptions<RabbitMqOptions> options,
        ILogger<RabbitMqEmailQueue> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public async ValueTask EnqueueAsync(EmailNotificationJob job, CancellationToken cancellationToken = default)
    {
        await _lock.WaitAsync(cancellationToken);
        try
        {
            var channel = await EnsureChannelAsync(cancellationToken);
            var payload = JsonSerializer.Serialize(job);
            var body = Encoding.UTF8.GetBytes(payload);
            var properties = new BasicProperties
            {
                Persistent = true,
                ContentType = "application/json"
            };

            await channel.BasicPublishAsync(
                exchange: string.Empty,
                routingKey: _options.QueueName,
                mandatory: false,
                basicProperties: properties,
                body: body,
                cancellationToken: cancellationToken);

            _logger.LogInformation(
                "E-posta bildirimi RabbitMQ kuyruğuna eklendi (Kuyruk: {Queue}, Alıcı: {ToEmail}, Durum: {Status}).",
                _options.QueueName,
                job.ToEmail,
                job.Status);
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "RabbitMQ kuyruğuna mesaj eklenemedi (Host: {Host}, Kuyruk: {Queue}, Alıcı: {ToEmail}).",
                _options.Host,
                _options.QueueName,
                job.ToEmail);
        }
        finally
        {
            _lock.Release();
        }
    }

    private async Task<IChannel> EnsureChannelAsync(CancellationToken cancellationToken)
    {
        if (_connection is not { IsOpen: true })
        {
            if (_channel is not null)
            {
                await _channel.DisposeAsync();
                _channel = null;
            }
            if (_connection is not null)
            {
                await _connection.DisposeAsync();
            }

            var factory = _options.CreateConnectionFactory();
            _connection = await factory.CreateConnectionAsync(cancellationToken);
        }

        if (_channel is not { IsOpen: true })
        {
            if (_channel is not null)
            {
                await _channel.DisposeAsync();
            }

            _channel = await _connection.CreateChannelAsync(cancellationToken: cancellationToken);
            await _channel.QueueDeclareAsync(
                queue: _options.QueueName,
                durable: true,
                exclusive: false,
                autoDelete: false,
                arguments: null,
                cancellationToken: cancellationToken);
        }

        return _channel;
    }

    public async ValueTask DisposeAsync()
    {
        if (_channel is not null)
        {
            await _channel.DisposeAsync();
        }
        if (_connection is not null)
        {
            await _connection.DisposeAsync();
        }
        _lock.Dispose();
    }
}

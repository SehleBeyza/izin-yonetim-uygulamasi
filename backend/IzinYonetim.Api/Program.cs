using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using IzinYonetim.Api.Data;
using IzinYonetim.Api.Hubs;
using IzinYonetim.Api.Models;
using IzinYonetim.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

// Docker container saglik kontrolu icin dahili CLI modu (curl gerektirmez)
if (args.Contains("--healthcheck"))
{
    var healthUrl = Environment.GetEnvironmentVariable("HEALTHCHECK_URL") ?? "http://127.0.0.1:8080/health";
    try
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
        var response = await http.GetAsync(healthUrl);
        Environment.Exit(response.IsSuccessStatusCode ? 0 : 1);
    }
    catch
    {
        Environment.Exit(1);
    }
}

var builder = WebApplication.CreateBuilder(args);

// PostgreSQL & EF Core
var connStr = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Host=localhost;Port=5432;Database=izindb;Username=postgres;Password=postgres";

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connStr));

// ASP.NET Core Identity
builder.Services.AddIdentityCore<ApplicationUser>(options =>
{
    options.Password.RequireDigit = true;
    options.Password.RequiredLength = 6;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
})
.AddRoles<IdentityRole>()
.AddEntityFrameworkStores<AppDbContext>();

// JWT Authentication
var jwtKey = string.IsNullOrWhiteSpace(builder.Configuration["Jwt:Key"])
    ? "SuperGizliIzinYonetimJwtAnahtari2026EnAz32Karakter!"
    : builder.Configuration["Jwt:Key"]!;
var jwtIssuer = string.IsNullOrWhiteSpace(builder.Configuration["Jwt:Issuer"])
    ? "IzinYonetimApi"
    : builder.Configuration["Jwt:Issuer"]!;
var jwtAudience = string.IsNullOrWhiteSpace(builder.Configuration["Jwt:Audience"])
    ? "IzinYonetimClient"
    : builder.Configuration["Jwt:Audience"]!;

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ClockSkew = TimeSpan.Zero,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };

        // Tarayici WebSocket baglantilari Authorization header gonderemedigi icin
        // SignalR /hubs/leaves isteklerinde JWT token'i query string'den (?access_token=...) oku
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;

                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/leaves"))
                {
                    context.Token = accessToken;
                }

                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddScoped<IEmailService, EmailService>();

// E-posta kuyrugu: RabbitMQ etkinse kalici RabbitMQ kuyrugu, degilse bellek ici Channel yedegi
builder.Services.Configure<RabbitMqOptions>(builder.Configuration.GetSection("RabbitMq"));
var rabbitMqEnabled = builder.Configuration.GetValue<bool>("RabbitMq:Enabled");

var healthChecks = builder.Services.AddHealthChecks()
    .AddCheck<DatabaseHealthCheck>("postgresql")
    .AddCheck<MemoryHealthCheck>("memory");

if (rabbitMqEnabled)
{
    builder.Services.AddSingleton<IEmailQueue, RabbitMqEmailQueue>();
    builder.Services.AddHostedService<RabbitMqEmailConsumer>();
    healthChecks.AddCheck<RabbitMqHealthCheck>("rabbitmq");
}
else
{
    builder.Services.AddSingleton<BackgroundEmailQueue>();
    builder.Services.AddSingleton<IEmailQueue>(sp => sp.GetRequiredService<BackgroundEmailQueue>());
    builder.Services.AddHostedService<EmailBackgroundWorker>();
}

// Onbellekleme (Cache): Redis etkinse dagitik Redis cache, degilse yerel bellek cache
var redisEnabled = builder.Configuration.GetValue<bool>("Redis:Enabled");
if (redisEnabled)
{
    builder.Services.AddStackExchangeRedisCache(options =>
    {
        options.Configuration = builder.Configuration["Redis:ConnectionString"] ?? "localhost:6379";
        options.InstanceName = builder.Configuration["Redis:InstanceName"] ?? "IzinYonetim:";
    });
    healthChecks.AddCheck<RedisHealthCheck>("redis");
}
else
{
    builder.Services.AddDistributedMemoryCache();
}

builder.Services.AddScoped<ILeaveCacheService, LeaveCacheService>();
builder.Services.AddScoped<IDelegationService, DelegationService>();

// Ani istek patlamalarina karsi IP / Kullanici bazli Rate Limiting (varsayilan: 60 istek / dakika)
var rateLimitPermit = int.TryParse(builder.Configuration["RateLimiting:PermitLimit"], out var parsedPermit) && parsedPermit > 0
    ? parsedPermit
    : 60;

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        var payload = JsonSerializer.Serialize(new
        {
            message = "Çok fazla istek gönderildi. Lütfen kısa bir süre sonra tekrar deneyin."
        });
        await context.HttpContext.Response.WriteAsync(payload, cancellationToken);
    };

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        if (httpContext.Request.Path.StartsWithSegments("/health"))
        {
            return RateLimitPartition.GetNoLimiter("health");
        }

        var partitionKey = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? httpContext.Connection.RemoteIpAddress?.ToString()
            ?? "anonymous";

        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = rateLimitPermit,
                Window = TimeSpan.FromMinutes(1),
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0
            });
    });
});

// Frontend ve SignalR erisimi icin kimlik dogrulamali (AllowCredentials) CORS
var allowedOrigins = (builder.Configuration["Cors:AllowedOrigins"]
        ?? "http://localhost:5173,http://localhost:3000")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders("X-Total-Count", "X-Page", "X-Page-Size", "X-Total-Pages", "X-Cache"));
});

builder.Services.AddSignalR()
    .AddJsonProtocol(options =>
    {
        options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });
builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowFrontend");
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();
app.MapHub<LeaveHub>("/hubs/leaves");
app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = async (context, report) =>
    {
        context.Response.ContentType = "application/json; charset=utf-8";
        var result = new
        {
            status = report.Status.ToString(),
            checks = report.Entries.ToDictionary(
                entry => entry.Key,
                entry => new
                {
                    status = entry.Value.Status.ToString(),
                    description = entry.Value.Description,
                    data = entry.Value.Data
                })
        };
        await context.Response.WriteAsync(JsonSerializer.Serialize(result));
    }
});

// Acilista migration ve Bogus mock verileri otomatik uygula (ef tools design-time haric)
if (!EF.IsDesignTime)
{
    await DbSeeder.SeedAsync(app.Services);
}

app.Run();
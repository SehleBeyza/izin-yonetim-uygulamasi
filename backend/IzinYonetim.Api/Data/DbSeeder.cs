using Bogus;
using IzinYonetim.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IzinYonetim.Api.Data;

public static class DbSeeder
{
    public const string DefaultPassword = "Sifre123!";

    private static readonly string[] Roles = ["Owner", "Manager", "Employee"];

    private static readonly string[] LeaveReasons =
    [
        "Yıllık izin",
        "Aile ziyareti",
        "Doktor randevusu ve sağlık kontrolü",
        "Resmi kurum işlemleri",
        "Ev taşınma ve yerleşme süreci",
        "Kısa dinlenme izni",
        "Sınav ve eğitim izni",
        "Özel ailevi mazeret"
    ];

    public static async Task SeedAsync(IServiceProvider serviceProvider)
    {
        using var scope = serviceProvider.CreateScope();
        var services = scope.ServiceProvider;
        var logger = services.GetRequiredService<ILoggerFactory>().CreateLogger("DbSeeder");
        var context = services.GetRequiredService<AppDbContext>();
        var userManager = services.GetRequiredService<UserManager<ApplicationUser>>();
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole>>();

        // PostgreSQL container'inin hazir olmasi icin kisa retry ile migration uygula
        const int maxRetries = 5;
        for (var attempt = 1; attempt <= maxRetries; attempt++)
        {
            try
            {
                await context.Database.MigrateAsync();
                break;
            }
            catch (Exception ex) when (attempt < maxRetries)
            {
                logger.LogWarning(ex, "Veritabani migration denemesi {Attempt}/{MaxRetries} basarisiz, tekrar deneniyor...", attempt, maxRetries);
                await Task.Delay(TimeSpan.FromSeconds(2));
            }
        }

        // Rolleri olustur
        foreach (var roleName in Roles)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var roleResult = await roleManager.CreateAsync(new IdentityRole(roleName));
                if (!roleResult.Succeeded)
                {
                    var errors = string.Join(", ", roleResult.Errors.Select(e => e.Description));
                    throw new InvalidOperationException($"Rol olusturulamadi ({roleName}): {errors}");
                }
            }
        }

        // Deterministik Bogus verileri icin sabit seed
        Randomizer.Seed = new Random(2026);
        var faker = new Faker("tr");

        // Kullanicilar bossa 1 Patron, 2 Mudur, 10 Personel olustur
        if (!await userManager.Users.AnyAsync())
        {
            logger.LogInformation("Veritabani bos, Bogus ile 13 kullanici olusturuluyor...");

            await CreateUserAsync(userManager, "patron@sirket.com", faker.Name.FullName(), "Owner", managerId: null);

            var manager1 = await CreateUserAsync(userManager, "mudur1@sirket.com", faker.Name.FullName(), "Manager", managerId: null);
            var manager2 = await CreateUserAsync(userManager, "mudur2@sirket.com", faker.Name.FullName(), "Manager", managerId: null);

            for (var i = 1; i <= 5; i++)
            {
                await CreateUserAsync(userManager, $"personel{i}@sirket.com", faker.Name.FullName(), "Employee", manager1.Id);
            }

            for (var i = 6; i <= 10; i++)
            {
                await CreateUserAsync(userManager, $"personel{i}@sirket.com", faker.Name.FullName(), "Employee", manager2.Id);
            }

            logger.LogInformation("1 Patron, 2 Mudur ve 10 Personel basariyla olusturuldu.");
        }

        // Izin talepleri bossa Bogus ile 20 adet ornek izin talebi olustur
        if (!await context.LeaveRequests.AnyAsync())
        {
            logger.LogInformation("Bogus ile 20 ornek izin talebi olusturuluyor...");

            var employees = (await userManager.GetUsersInRoleAsync("Employee"))
                .OrderBy(u => u.Email!.Length)
                .ThenBy(u => u.Email)
                .ToList();
            var managers = (await userManager.GetUsersInRoleAsync("Manager"))
                .OrderBy(u => u.Email)
                .ToList();

            var statuses = new[] { LeaveStatus.Pending, LeaveStatus.Approved, LeaveStatus.Rejected };
            var leaveRequests = new List<LeaveRequest>();

            // Her personele en az 1 talep (10 talep)
            for (var i = 0; i < employees.Count; i++)
            {
                var status = statuses[i % statuses.Length];
                leaveRequests.Add(BuildMockLeave(faker, employees[i], "Employee", status));
            }

            // Her mudur ekibine 3'er ek talep (1. mudur: 8, 2. mudur: 8 -> toplam 16 personel talebi)
            var extraIndices = new[] { 0, 1, 2, 5, 6, 7 };
            for (var i = 0; i < extraIndices.Length; i++)
            {
                var emp = employees[extraIndices[i] % employees.Count];
                var status = i % 2 == 0 ? LeaveStatus.Pending : faker.PickRandom(statuses);
                leaveRequests.Add(BuildMockLeave(faker, emp, "Employee", status));
            }

            // 2 mudur icin 4 talep (Patron onay/red senaryosu icin)
            for (var i = 0; i < managers.Count; i++)
            {
                leaveRequests.Add(BuildMockLeave(faker, managers[i], "Manager", LeaveStatus.Pending));
                leaveRequests.Add(BuildMockLeave(faker, managers[i], "Manager", i == 0 ? LeaveStatus.Approved : LeaveStatus.Rejected));
            }

            context.LeaveRequests.AddRange(leaveRequests);
            await context.SaveChangesAsync();

            logger.LogInformation("{Count} adet mock izin talebi veritabanina eklendi.", leaveRequests.Count);
        }

        // Audit log tablosu bossa mevcut izin talepleri icin baslangic islem gecmisi olustur
        if (!await context.LeaveAuditLogs.AnyAsync())
        {
            var allUsers = await userManager.Users.ToDictionaryAsync(u => u.Id);
            var owner = (await userManager.GetUsersInRoleAsync("Owner")).FirstOrDefault();
            var existingLeaves = await context.LeaveRequests
                .OrderBy(l => l.CreatedAt)
                .ToListAsync();

            var auditLogs = new List<LeaveAuditLog>();
            foreach (var leave in existingLeaves)
            {
                auditLogs.Add(new LeaveAuditLog
                {
                    LeaveRequestId = leave.Id,
                    RequesterId = leave.RequesterId,
                    RequesterName = leave.RequesterName,
                    ActorId = leave.RequesterId,
                    ActorName = leave.RequesterName,
                    ActorRole = leave.RequesterRole,
                    Action = AuditAction.Created,
                    OldStatus = null,
                    NewStatus = LeaveStatus.Pending,
                    Description = $"{leave.StartDate:dd.MM.yyyy} - {leave.EndDate:dd.MM.yyyy} tarihleri için izin talebi oluşturuldu.",
                    CreatedAt = leave.CreatedAt
                });

                if (leave.Status != LeaveStatus.Pending)
                {
                    ApplicationUser? reviewer = null;
                    var reviewerRole = "Owner";

                    if (leave.RequesterRole == "Employee"
                        && allUsers.TryGetValue(leave.RequesterId, out var reqUser)
                        && !string.IsNullOrWhiteSpace(reqUser.ManagerId)
                        && allUsers.TryGetValue(reqUser.ManagerId, out var mgr))
                    {
                        reviewer = mgr;
                        reviewerRole = "Manager";
                    }
                    else
                    {
                        reviewer = owner;
                        reviewerRole = "Owner";
                    }

                    if (reviewer is not null)
                    {
                        var action = leave.Status == LeaveStatus.Approved
                            ? AuditAction.Approved
                            : AuditAction.Rejected;
                        var statusText = leave.Status == LeaveStatus.Approved ? "onaylandı" : "reddedildi";

                        auditLogs.Add(new LeaveAuditLog
                        {
                            LeaveRequestId = leave.Id,
                            RequesterId = leave.RequesterId,
                            RequesterName = leave.RequesterName,
                            ActorId = reviewer.Id,
                            ActorName = reviewer.FullName,
                            ActorRole = reviewerRole,
                            Action = action,
                            OldStatus = LeaveStatus.Pending,
                            NewStatus = leave.Status,
                            Description = $"{leave.RequesterName} kullanıcısının #{leave.Id} numaralı izin talebi {statusText}.",
                            CreatedAt = DateTime.SpecifyKind(leave.CreatedAt.AddHours(2), DateTimeKind.Utc)
                        });
                    }
                }
            }

            if (auditLogs.Count > 0)
            {
                context.LeaveAuditLogs.AddRange(auditLogs);
                await context.SaveChangesAsync();
                logger.LogInformation("{Count} adet baslangic audit log kaydi eklendi.", auditLogs.Count);
            }
        }
    }

    private static async Task<ApplicationUser> CreateUserAsync(
        UserManager<ApplicationUser> userManager,
        string email,
        string fullName,
        string role,
        string? managerId)
    {
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FullName = fullName,
            ManagerId = managerId
        };

        var createResult = await userManager.CreateAsync(user, DefaultPassword);
        if (!createResult.Succeeded)
        {
            var errors = string.Join(", ", createResult.Errors.Select(e => e.Description));
            throw new InvalidOperationException($"Kullanici olusturulamadi ({email}): {errors}");
        }

        var roleResult = await userManager.AddToRoleAsync(user, role);
        if (!roleResult.Succeeded)
        {
            var errors = string.Join(", ", roleResult.Errors.Select(e => e.Description));
            throw new InvalidOperationException($"Rol atanamadi ({email} -> {role}): {errors}");
        }

        return user;
    }

    private static LeaveRequest BuildMockLeave(
        Faker faker,
        ApplicationUser requester,
        string role,
        LeaveStatus status)
    {
        var startDate = DateTime.SpecifyKind(
            DateTime.UtcNow.Date.AddDays(faker.Random.Int(-15, 45)),
            DateTimeKind.Utc);
        var endDate = DateTime.SpecifyKind(
            startDate.AddDays(faker.Random.Int(1, 7)),
            DateTimeKind.Utc);
        var createdAt = DateTime.SpecifyKind(
            DateTime.UtcNow.AddDays(-faker.Random.Int(1, 20)),
            DateTimeKind.Utc);

        return new LeaveRequest
        {
            RequesterId = requester.Id,
            RequesterName = requester.FullName,
            RequesterRole = role,
            StartDate = startDate,
            EndDate = endDate,
            Reason = faker.PickRandom(LeaveReasons),
            Status = status,
            CreatedAt = createdAt
        };
    }
}

using IzinYonetim.Api.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace IzinYonetim.Api.Data;

public class AppDbContext : IdentityDbContext<ApplicationUser>
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<LeaveRequest> LeaveRequests => Set<LeaveRequest>();

    public DbSet<LeaveAuditLog> LeaveAuditLogs => Set<LeaveAuditLog>();

    public DbSet<LeaveDelegation> LeaveDelegations => Set<LeaveDelegation>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(entity =>
        {
            entity.Property(u => u.FullName)
                .IsRequired()
                .HasMaxLength(150);

            entity.HasOne(u => u.Manager)
                .WithMany(m => m.Subordinates)
                .HasForeignKey(u => u.ManagerId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<LeaveRequest>(entity =>
        {
            entity.HasKey(l => l.Id);

            entity.Property(l => l.RequesterId)
                .IsRequired();

            entity.Property(l => l.RequesterName)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(l => l.RequesterRole)
                .IsRequired()
                .HasMaxLength(50);

            entity.Property(l => l.Reason)
                .IsRequired()
                .HasMaxLength(500);

            entity.Property(l => l.Status)
                .HasConversion<string>()
                .HasMaxLength(20)
                .IsRequired();

            entity.HasOne(l => l.Requester)
                .WithMany()
                .HasForeignKey(l => l.RequesterId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(l => l.CreatedAt);
            entity.HasIndex(l => new { l.RequesterId, l.CreatedAt });
        });

        builder.Entity<LeaveAuditLog>(entity =>
        {
            entity.HasKey(a => a.Id);

            entity.Property(a => a.RequesterId)
                .IsRequired();

            entity.Property(a => a.RequesterName)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(a => a.ActorId)
                .IsRequired();

            entity.Property(a => a.ActorName)
                .IsRequired()
                .HasMaxLength(150);

            entity.Property(a => a.ActorRole)
                .IsRequired()
                .HasMaxLength(50);

            entity.Property(a => a.Action)
                .HasConversion<string>()
                .HasMaxLength(20)
                .IsRequired();

            entity.Property(a => a.OldStatus)
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.Property(a => a.NewStatus)
                .HasConversion<string>()
                .HasMaxLength(20)
                .IsRequired();

            entity.Property(a => a.Description)
                .IsRequired()
                .HasMaxLength(500);

            entity.HasOne(a => a.LeaveRequest)
                .WithMany()
                .HasForeignKey(a => a.LeaveRequestId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(a => a.CreatedAt);
            entity.HasIndex(a => a.LeaveRequestId);
            entity.HasIndex(a => a.RequesterId);
            entity.HasIndex(a => new { a.RequesterId, a.CreatedAt });
        });

        builder.Entity<LeaveDelegation>(entity =>
        {
            entity.HasKey(d => d.Id);

            entity.Property(d => d.DelegatorId).IsRequired();
            entity.Property(d => d.DelegatorName).IsRequired().HasMaxLength(150);
            entity.Property(d => d.DelegatorRole).IsRequired().HasMaxLength(50);

            entity.Property(d => d.DelegateId).IsRequired();
            entity.Property(d => d.DelegateName).IsRequired().HasMaxLength(150);
            entity.Property(d => d.DelegateRole).IsRequired().HasMaxLength(50);

            entity.Property(d => d.Note).HasMaxLength(500);

            entity.HasOne(d => d.SourceLeaveRequest)
                .WithMany()
                .HasForeignKey(d => d.SourceLeaveRequestId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(d => new { d.DelegateId, d.IsActive, d.StartDate, d.EndDate });
            entity.HasIndex(d => new { d.DelegatorId, d.IsActive });
        });
    }
}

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
        });
    }
}

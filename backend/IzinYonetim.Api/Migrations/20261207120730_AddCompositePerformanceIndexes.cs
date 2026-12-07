using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IzinYonetim.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCompositePerformanceIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LeaveRequests_RequesterId",
                table: "LeaveRequests");

            migrationBuilder.CreateIndex(
                name: "IX_LeaveRequests_CreatedAt",
                table: "LeaveRequests",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_LeaveRequests_RequesterId_CreatedAt",
                table: "LeaveRequests",
                columns: new[] { "RequesterId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_LeaveAuditLogs_RequesterId_CreatedAt",
                table: "LeaveAuditLogs",
                columns: new[] { "RequesterId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_LeaveRequests_CreatedAt",
                table: "LeaveRequests");

            migrationBuilder.DropIndex(
                name: "IX_LeaveRequests_RequesterId_CreatedAt",
                table: "LeaveRequests");

            migrationBuilder.DropIndex(
                name: "IX_LeaveAuditLogs_RequesterId_CreatedAt",
                table: "LeaveAuditLogs");

            migrationBuilder.CreateIndex(
                name: "IX_LeaveRequests_RequesterId",
                table: "LeaveRequests",
                column: "RequesterId");
        }
    }
}

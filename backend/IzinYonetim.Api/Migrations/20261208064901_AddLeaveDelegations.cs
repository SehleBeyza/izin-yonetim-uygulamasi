using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace IzinYonetim.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddLeaveDelegations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "LeaveDelegations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DelegatorId = table.Column<string>(type: "text", nullable: false),
                    DelegatorName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    DelegatorRole = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    DelegateId = table.Column<string>(type: "text", nullable: false),
                    DelegateName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    DelegateRole = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    SourceLeaveRequestId = table.Column<int>(type: "integer", nullable: true),
                    StartDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    EndDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Note = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeaveDelegations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LeaveDelegations_LeaveRequests_SourceLeaveRequestId",
                        column: x => x.SourceLeaveRequestId,
                        principalTable: "LeaveRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_LeaveDelegations_DelegateId_IsActive_StartDate_EndDate",
                table: "LeaveDelegations",
                columns: new[] { "DelegateId", "IsActive", "StartDate", "EndDate" });

            migrationBuilder.CreateIndex(
                name: "IX_LeaveDelegations_DelegatorId_IsActive",
                table: "LeaveDelegations",
                columns: new[] { "DelegatorId", "IsActive" });

            migrationBuilder.CreateIndex(
                name: "IX_LeaveDelegations_SourceLeaveRequestId",
                table: "LeaveDelegations",
                column: "SourceLeaveRequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LeaveDelegations");
        }
    }
}

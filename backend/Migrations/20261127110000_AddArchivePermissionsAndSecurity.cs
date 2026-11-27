using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DgkEsd.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddArchivePermissionsAndSecurity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ArchiveFolderCode",
                table: "documents",
                type: "varchar(50)",
                maxLength: 50,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<string>(
                name: "ArchiveReason",
                table: "documents",
                type: "varchar(500)",
                maxLength: 500,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "documents",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ArchivedByUserId",
                table: "documents",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "documents",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "RetentionYears",
                table: "documents",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "SecurityRestricted",
                table: "documents",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "role_permissions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    RoleId = table.Column<int>(type: "int", nullable: false),
                    Permission = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_role_permissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_role_permissions_roles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "roles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "system_settings",
                columns: table => new
                {
                    Key = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    Value = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    Description = table.Column<string>(type: "varchar(300)", maxLength: 300, nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    UpdatedAt = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_system_settings", x => x.Key);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateIndex(
                name: "IX_documents_ArchiveFolderCode",
                table: "documents",
                column: "ArchiveFolderCode");

            migrationBuilder.CreateIndex(
                name: "IX_documents_ArchivedByUserId",
                table: "documents",
                column: "ArchivedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_documents_IsArchived",
                table: "documents",
                column: "IsArchived");

            migrationBuilder.CreateIndex(
                name: "IX_role_permissions_RoleId_Permission",
                table: "role_permissions",
                columns: new[] { "RoleId", "Permission" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_documents_users_ArchivedByUserId",
                table: "documents",
                column: "ArchivedByUserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_documents_users_ArchivedByUserId",
                table: "documents");

            migrationBuilder.DropTable(
                name: "role_permissions");

            migrationBuilder.DropTable(
                name: "system_settings");

            migrationBuilder.DropIndex(
                name: "IX_documents_ArchiveFolderCode",
                table: "documents");

            migrationBuilder.DropIndex(
                name: "IX_documents_ArchivedByUserId",
                table: "documents");

            migrationBuilder.DropIndex(
                name: "IX_documents_IsArchived",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "ArchiveFolderCode",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "ArchiveReason",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "ArchivedByUserId",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "RetentionYears",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "SecurityRestricted",
                table: "documents");
        }
    }
}

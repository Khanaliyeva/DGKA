using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DgkEsd.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCustomReceiverAndDispatchAction : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CustomReceiverDepartment",
                table: "documents",
                type: "varchar(250)",
                maxLength: 250,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<string>(
                name: "DispatchActionType",
                table: "documents",
                type: "varchar(50)",
                maxLength: 50,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CustomReceiverDepartment",
                table: "documents");

            migrationBuilder.DropColumn(
                name: "DispatchActionType",
                table: "documents");
        }
    }
}

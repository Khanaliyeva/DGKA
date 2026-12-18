using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DgkEsd.Api.Migrations
{
    /// <inheritdoc />
    public partial class UpgradeSequentialParallelWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ExecutionMode",
                table: "document_approval_steps",
                type: "varchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Sequential")
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<string>(
                name: "ReturnTarget",
                table: "document_approval_steps",
                type: "varchar(30)",
                maxLength: 30,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<int>(
                name: "StageNumber",
                table: "document_approval_steps",
                type: "int",
                nullable: false,
                defaultValue: 1);

            // Preserve existing sequential order as StageNumber for pre-existing rows
            migrationBuilder.Sql(
                "UPDATE document_approval_steps SET StageNumber = StepOrder WHERE StageNumber = 1 AND StepOrder > 1;");

            migrationBuilder.CreateIndex(
                name: "IX_document_approval_steps_DocumentId_StageNumber",
                table: "document_approval_steps",
                columns: new[] { "DocumentId", "StageNumber" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_document_approval_steps_DocumentId_StageNumber",
                table: "document_approval_steps");

            migrationBuilder.DropColumn(
                name: "ExecutionMode",
                table: "document_approval_steps");

            migrationBuilder.DropColumn(
                name: "ReturnTarget",
                table: "document_approval_steps");

            migrationBuilder.DropColumn(
                name: "StageNumber",
                table: "document_approval_steps");
        }
    }
}

using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.DTOs;

// ==================== ARCHIVE & REGISTRY ====================

public class ArchiveDocumentRequest
{
    [Required(ErrorMessage = "Arxivləmə səbəbi daxil edilməlidir.")]
    [MaxLength(500)]
    public string ArchiveReason { get; set; } = "İcra olunmuş sənəd";

    [MaxLength(50)]
    public string? ArchiveFolderCode { get; set; }

    [Range(1, 100)]
    public int RetentionYears { get; set; } = 5;
}

public class ArchiveFolderDto
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int DocumentCount { get; set; }
    public DateTime? LastArchivedAt { get; set; }
}

public class ArchivedDocumentItemDto
{
    public int Id { get; set; }
    public string RegistrationNumber { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
    public string Title { get; set; } = string.Empty;
    public string DocumentType { get; set; } = string.Empty;
    public string Direction { get; set; } = string.Empty;
    public string? NomenclatureCode { get; set; }
    public string ArchiveFolderCode { get; set; } = string.Empty;
    public string? ArchiveReason { get; set; }
    public int? RetentionYears { get; set; }
    public DateTime? ArchivedAt { get; set; }
    public string? ArchivedByUserName { get; set; }
    public string SenderDepartmentCode { get; set; } = string.Empty;
    public string ReceiverDepartmentCode { get; set; } = string.Empty;
    public int CurrentVersion { get; set; }
}

// ==================== ADMIN: USERS, ROLES, PERMISSIONS, DEPARTMENTS ====================

public class AdminUserDto
{
    public int Id { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? FatherName { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Position { get; set; }
    public string? PhoneNumber { get; set; }
    public int RoleId { get; set; }
    public string RoleName { get; set; } = string.Empty;
    public int DepartmentId { get; set; }
    public string DepartmentCode { get; set; } = string.Empty;
    public string DepartmentName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
}

public class UpdateAdminUserRequest
{
    [MaxLength(200)]
    public string? FullName { get; set; }

    [MaxLength(100)]
    public string? FirstName { get; set; }

    [MaxLength(100)]
    public string? LastName { get; set; }

    [MaxLength(100)]
    public string? FatherName { get; set; }

    [MaxLength(255)]
    public string? Email { get; set; }

    [MaxLength(128)]
    public string? Password { get; set; }

    [MaxLength(30)]
    public string? PhoneNumber { get; set; }

    [Range(1, int.MaxValue)]
    public int RoleId { get; set; }

    [Range(1, int.MaxValue)]
    public int DepartmentId { get; set; }

    [MaxLength(150)]
    public string? Position { get; set; }

    public bool IsActive { get; set; } = true;
}

public class CreateAdminUserRequest
{
    [MaxLength(200)]
    public string? FullName { get; set; }

    [MaxLength(100)]
    public string? FirstName { get; set; }

    [MaxLength(100)]
    public string? LastName { get; set; }

    [MaxLength(100)]
    public string? FatherName { get; set; }

    [Required(ErrorMessage = "E-poçt ünvanı daxil edilməlidir.")]
    [MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "İlkin şifrə daxil edilməlidir.")]
    [MaxLength(128)]
    public string Password { get; set; } = string.Empty;

    [MaxLength(150)]
    public string? Position { get; set; }

    [MaxLength(30)]
    public string? PhoneNumber { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Rol seçilməlidir.")]
    public int RoleId { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Struktur bölməsi seçilməlidir.")]
    public int DepartmentId { get; set; }

    public bool IsActive { get; set; } = true;
}

public class RoleWithPermissionsDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int UserCount { get; set; }
    public IReadOnlyList<string> Permissions { get; set; } = Array.Empty<string>();
}

public class UpdateRolePermissionsRequest
{
    [Required]
    public List<string> Permissions { get; set; } = new();
}

public class UpsertDepartmentRequest
{
    [Required(ErrorMessage = "Bölmə kodu daxil edilməlidir.")]
    [MaxLength(20)]
    public string Code { get; set; } = string.Empty;

    [Required(ErrorMessage = "Bölmə adı daxil edilməlidir.")]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Description { get; set; }

    public bool IsActive { get; set; } = true;
}

public class ToggleDepartmentStatusRequest
{
    public bool IsActive { get; set; }
}

// ==================== SECURITY POLICY ====================

public class SecurityPolicyDto
{
    public bool RestrictPrintCopyExport { get; set; }
    public bool WatermarkEnabled { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpdateSecurityPolicyRequest
{
    public bool RestrictPrintCopyExport { get; set; }
    public bool WatermarkEnabled { get; set; } = true;
}

// ==================== ANALYTICS & REPORTING ====================

public class CountBreakdownDto
{
    public string Label { get; set; } = string.Empty;
    public int Count { get; set; }
    public double Percentage { get; set; }
}

public class DepartmentWorkloadDto
{
    public int DepartmentId { get; set; }
    public string DepartmentCode { get; set; } = string.Empty;
    public string DepartmentName { get; set; } = string.Empty;
    public int SentDocuments { get; set; }
    public int ReceivedDocuments { get; set; }
    public int ActiveTasks { get; set; }
    public int OverdueTasks { get; set; }
    public int CompletedTasks { get; set; }
}

public class MonthlyVelocityDto
{
    public string MonthLabel { get; set; } = string.Empty;
    public int RegisteredCount { get; set; }
    public int ApprovedOrArchivedCount { get; set; }
}

public class DashboardAnalyticsDto
{
    public int TotalDepartments { get; set; }
    public int TotalUsers { get; set; }
    public int TotalDocuments { get; set; }
    public int DraftDocuments { get; set; }
    public int PendingApprovalDocuments { get; set; }
    public int InProgressDocuments { get; set; }
    public int ApprovedDocuments { get; set; }
    public int ArchivedDocuments { get; set; }
    public int TotalTasks { get; set; }
    public int OverdueTasks { get; set; }
    public int DueSoonTasks { get; set; }
    public int CompletedTasks { get; set; }
    public double AverageTurnaroundDays { get; set; }
    public double OnTimeCompletionRate { get; set; }
    public IReadOnlyList<CountBreakdownDto> StatusBreakdown { get; set; } = Array.Empty<CountBreakdownDto>();
    public IReadOnlyList<CountBreakdownDto> TypeBreakdown { get; set; } = Array.Empty<CountBreakdownDto>();
    public IReadOnlyList<DepartmentWorkloadDto> DepartmentWorkloads { get; set; } = Array.Empty<DepartmentWorkloadDto>();
    public IReadOnlyList<MonthlyVelocityDto> MonthlyVelocity { get; set; } = Array.Empty<MonthlyVelocityDto>();
    public IReadOnlyList<string> RolePermissions { get; set; } = Array.Empty<string>();
    public IReadOnlyList<DocumentSummaryDto> RecentDocuments { get; set; } = Array.Empty<DocumentSummaryDto>();
}

// ==================== EXTERNAL INTEGRATIONS WEBHOOK ====================

public class ExternalDocumentIngestRequest
{
    [Required(ErrorMessage = "Xarici istinad nömrəsi daxil edilməlidir.")]
    [MaxLength(100)]
    public string ExternalReferenceNumber { get; set; } = string.Empty;

    [Required(ErrorMessage = "Göndərən təşkilat/sistem adı daxil edilməlidir.")]
    [MaxLength(250)]
    public string ExternalSender { get; set; } = string.Empty;

    [Required(ErrorMessage = "Sənəd başlığı daxil edilməlidir.")]
    [MaxLength(300)]
    public string Title { get; set; } = string.Empty;

    [Required(ErrorMessage = "Sənəd məzmunu daxil edilməlidir.")]
    public string Content { get; set; } = string.Empty;

    [MaxLength(50)]
    public string DocumentType { get; set; } = "Məktub";

    [MaxLength(30)]
    public string Priority { get; set; } = "Adi";

    [MaxLength(20)]
    public string? TargetDepartmentCode { get; set; }

    [MaxLength(50)]
    public string? NomenclatureCode { get; set; }

    [MaxLength(100)]
    public string? Category { get; set; }

    public DateTime? ExternalDate { get; set; }
}

public class ExternalDocumentIngestResponse
{
    public int DocumentId { get; set; }
    public string RegistrationNumber { get; set; } = string.Empty;
    public string BarcodeValue { get; set; } = string.Empty;
    public string QrCodeValue { get; set; } = string.Empty;
    public string SourceSystem { get; set; } = string.Empty;
    public DateTime ReceivedAt { get; set; }
}

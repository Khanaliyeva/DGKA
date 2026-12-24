using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.DTOs;

public class CreateDocumentRequest
{
    [Required(ErrorMessage = "Sənədin başlığı daxil edilməlidir.")]
    [MaxLength(300, ErrorMessage = "Başlıq 300 simvoldan uzun ola bilməz.")]
    public string Title { get; set; } = string.Empty;

    [Required(ErrorMessage = "Sənədin məzmunu daxil edilməlidir.")]
    public string Content { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    [Required(ErrorMessage = "Sənəd növü seçilməlidir.")]
    public string DocumentType { get; set; } = "Məktub";

    [Required(ErrorMessage = "Sənəd istiqaməti seçilməlidir.")]
    public string Direction { get; set; } = "Daxili";

    [MaxLength(100)]
    public string? Category { get; set; }

    [MaxLength(50)]
    public string? NomenclatureCode { get; set; }

    public string Status { get; set; } = "Qaralama";

    public string Priority { get; set; } = "Adi";

    public DateTime? RegistrationDate { get; set; }

    public int SenderDepartmentId { get; set; }

    public int ReceiverDepartmentId { get; set; }

    [MaxLength(250)]
    public string? CustomReceiverDepartment { get; set; }

    [MaxLength(50)]
    public string? DispatchActionType { get; set; }

    [MaxLength(250)]
    public string? ExternalSender { get; set; }

    [MaxLength(250)]
    public string? ExternalReceiver { get; set; }

    public int? AssignedToUserId { get; set; }

    [MaxLength(50)]
    public string? AssignedActionType { get; set; }

    public DateTime? DueDate { get; set; }
    public bool SecurityRestricted { get; set; }

    /// <summary>
    /// İxtiyari olaraq sənəd yaradılan anda çoxmərhələli razılıq/imza marşrutu təyin edilə bilər.
    /// </summary>
    public string? WorkflowExecutionMode { get; set; }
    public List<CreateApprovalStepItem>? InitialWorkflowSteps { get; set; }
}

public class UpdateDocumentRequest
{
    [Required(ErrorMessage = "Sənədin başlığı daxil edilməlidir.")]
    [MaxLength(300, ErrorMessage = "Başlıq 300 simvoldan uzun ola bilməz.")]
    public string Title { get; set; } = string.Empty;

    [Required(ErrorMessage = "Sənədin məzmunu daxil edilməlidir.")]
    public string Content { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    [Required(ErrorMessage = "Sənəd növü seçilməlidir.")]
    public string DocumentType { get; set; } = "Məktub";

    [Required(ErrorMessage = "Sənəd istiqaməti seçilməlidir.")]
    public string Direction { get; set; } = "Daxili";

    [MaxLength(100)]
    public string? Category { get; set; }

    [MaxLength(50)]
    public string? NomenclatureCode { get; set; }

    [Required(ErrorMessage = "Status seçilməlidir.")]
    public string Status { get; set; } = "Qaralama";

    public string Priority { get; set; } = "Adi";

    public DateTime? RegistrationDate { get; set; }

    public int SenderDepartmentId { get; set; }

    public int ReceiverDepartmentId { get; set; }

    [MaxLength(250)]
    public string? CustomReceiverDepartment { get; set; }

    [MaxLength(50)]
    public string? DispatchActionType { get; set; }

    [MaxLength(250)]
    public string? ExternalSender { get; set; }

    [MaxLength(250)]
    public string? ExternalReceiver { get; set; }

    public int? AssignedToUserId { get; set; }

    [MaxLength(50)]
    public string? AssignedActionType { get; set; }

    public DateTime? DueDate { get; set; }

    public bool SecurityRestricted { get; set; }

    [MaxLength(500)]
    public string? ChangeNote { get; set; }

    /// <summary>
    /// Yalnız istifadəçi redaktə ekranında marşrutu dəyişdikdə true göndərilir.
    /// </summary>
    public bool UpdateWorkflowSteps { get; set; }
    public string? WorkflowExecutionMode { get; set; }
    public List<CreateApprovalStepItem>? WorkflowSteps { get; set; }
}

public class UpdateDocumentStatusRequest
{
    [Required(ErrorMessage = "Yeni status seçilməlidir.")]
    public string Status { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? ChangeNote { get; set; }
}

public class DocumentFilterQuery
{
    public string? RegistrationNumber { get; set; }
    public DateTime? DateFrom { get; set; }
    public DateTime? DateTo { get; set; }
    public string? DocumentType { get; set; }
    public string? Direction { get; set; }
    public string? Status { get; set; }
    public string? Priority { get; set; }
    public int? AuthorId { get; set; }
    public string? AuthorSearch { get; set; }
    public string? Category { get; set; }
    public string? NomenclatureCode { get; set; }
    public string? Search { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 10;
}

public class DocumentListItemDto
{
    public int Id { get; set; }
    public string RegistrationNumber { get; set; } = string.Empty;
    public DateTime RegistrationDate { get; set; }
    public string Title { get; set; } = string.Empty;
    public string DocumentType { get; set; } = string.Empty;
    public string Direction { get; set; } = string.Empty;
    public string? Category { get; set; }
    public string? NomenclatureCode { get; set; }
    public string Status { get; set; } = string.Empty;
    public string Priority { get; set; } = string.Empty;
    public int SenderDepartmentId { get; set; }
    public string SenderDepartmentCode { get; set; } = string.Empty;
    public string SenderDepartmentName { get; set; } = string.Empty;
    public int ReceiverDepartmentId { get; set; }
    public string ReceiverDepartmentCode { get; set; } = string.Empty;
    public string ReceiverDepartmentName { get; set; } = string.Empty;
    public string? CustomReceiverDepartment { get; set; }
    public string? DispatchActionType { get; set; }
    public string? ExternalSender { get; set; }
    public string? ExternalReceiver { get; set; }
    public int CreatedByUserId { get; set; }
    public string CreatedByUserName { get; set; } = string.Empty;
    public int? AssignedToUserId { get; set; }
    public string? AssignedToUserName { get; set; }
    public string BarcodeValue { get; set; } = string.Empty;
    public int CurrentVersion { get; set; }
    public DateTime? DueDate { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class DocumentDetailDto : DocumentListItemDto
{
    public string? Description { get; set; }
    public string Content { get; set; } = string.Empty;
    public string QrCodeValue { get; set; } = string.Empty;
    public string? QrPdfToken { get; set; }
    public string? QrPdfBaseUrl { get; set; }
    public string CreatedByUserEmail { get; set; } = string.Empty;
    public string CreatedByUserRole { get; set; } = string.Empty;
    public bool SecurityRestricted { get; set; }
    public bool IsArchived { get; set; }
    public DateTime? ArchivedAt { get; set; }
    public string? ArchiveFolderCode { get; set; }
    public string? ArchiveReason { get; set; }
    public int? RetentionYears { get; set; }
    public int? CurrentWorkflowStepId { get; set; }
    public int WorkflowStepCount { get; set; }
    public IReadOnlyList<DocumentVersionDto> Versions { get; set; } = Array.Empty<DocumentVersionDto>();
    public IReadOnlyList<AuditLogDto> AuditLogs { get; set; } = Array.Empty<AuditLogDto>();
}

public class DocumentVersionDto
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public int VersionNumber { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public string DocumentType { get; set; } = string.Empty;
    public string Direction { get; set; } = string.Empty;
    public string? Category { get; set; }
    public string? NomenclatureCode { get; set; }
    public string Status { get; set; } = string.Empty;
    public string Priority { get; set; } = string.Empty;
    public string? ChangeNote { get; set; }
    public int CreatedByUserId { get; set; }
    public string CreatedByUserName { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class AuditLogDto
{
    public int Id { get; set; }
    public int? DocumentId { get; set; }
    public string? DocumentRegistrationNumber { get; set; }
    public string? DocumentTitle { get; set; }
    public int UserId { get; set; }
    public string UserFullName { get; set; } = string.Empty;
    public string UserEmail { get; set; } = string.Empty;
    public string UserRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string ActionDisplayName { get; set; } = string.Empty;
    public int? VersionNumber { get; set; }
    public string? OldStatus { get; set; }
    public string? NewStatus { get; set; }
    public string? Details { get; set; }
    public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class PagedResultDto<T>
{
    public IReadOnlyList<T> Items { get; set; } = Array.Empty<T>();
    public int TotalCount { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling((double)TotalCount / PageSize);
}

public class UserOptionDto
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string DepartmentCode { get; set; } = string.Empty;
}

public class NomenclatureOptionDto
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
}

public class DocumentMetadataDto
{
    public IReadOnlyList<string> DocumentTypes { get; set; } = Array.Empty<string>();
    public IReadOnlyList<string> Directions { get; set; } = Array.Empty<string>();
    public IReadOnlyList<string> Statuses { get; set; } = Array.Empty<string>();
    public IReadOnlyList<string> Priorities { get; set; } = Array.Empty<string>();
    public IReadOnlyList<string> DispatchActionTypes { get; set; } = Array.Empty<string>();
    public IReadOnlyList<NomenclatureOptionDto> NomenclatureCodes { get; set; } = Array.Empty<NomenclatureOptionDto>();
    public IReadOnlyList<DepartmentDto> Departments { get; set; } = Array.Empty<DepartmentDto>();
    public IReadOnlyList<UserOptionDto> Users { get; set; } = Array.Empty<UserOptionDto>();
}

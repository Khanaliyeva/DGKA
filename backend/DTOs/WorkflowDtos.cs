using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.DTOs;

// ==================== WORKFLOW & DIGITAL SIGNATURE ====================

public class SetupWorkflowRequest
{
    /// <summary>
    /// Ümumi rejim: Sequential (Ardıcıl) və ya Parallel (Paralel).
    /// Fərdi addımlarda StageNumber verilərsə, eyni StageNumber paralel qrup yaradır.
    /// </summary>
    [MaxLength(20)]
    public string ExecutionMode { get; set; } = "Sequential";

    [Required]
    [MinLength(1, ErrorMessage = "Ən azı 1 razılaşdırma mərhələsi əlavə edilməlidir.")]
    public List<CreateApprovalStepItem> Steps { get; set; } = new();
}

public class CreateApprovalStepItem
{
    [Required(ErrorMessage = "Mərhələ adı daxil edilməlidir.")]
    [MaxLength(150)]
    public string StepTitle { get; set; } = string.Empty;

    /// <summary>
    /// Razılıq (Approve), Rəy (Review), İmza (Sign), Məlumatlandırma (Notify).
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string ActionType { get; set; } = "Razılıq";

    [Range(1, int.MaxValue, ErrorMessage = "Məsul əməkdaş seçilməlidir.")]
    public int ApproverUserId { get; set; }

    /// <summary>
    /// Ardıcıl mərhələ nömrəsi (1, 2, 3...). Eyni nömrə verildikdə paralel qrup olur.
    /// </summary>
    public int? StageNumber { get; set; }
}

public class ApprovalDecisionRequest
{
    /// <summary>
    /// Approve (Razılıq), Review (Rəy), Sign (İmza), Notify / Acknowledge (Məlumatlandırma) və ya Reject (Geri qaytar / İmtina).
    /// </summary>
    [Required]
    public string Decision { get; set; } = "Approve";

    [MaxLength(1500)]
    public string? Comment { get; set; }

    /// <summary>
    /// Reject zamanı geri qaytarma hədəfi: Creator (sənədi yaradana) və ya PreviousStage (əvvəlki mərhələyə).
    /// </summary>
    [MaxLength(30)]
    public string? ReturnTarget { get; set; }

    /// <summary>
    /// Elektron imza (SİMA / Asan İmza simulyasiya) istifadə olunubsa true.
    /// </summary>
    public bool UseDigitalSignature { get; set; }

    /// <summary>
    /// SİMA və ya Asan İmza.
    /// </summary>
    [MaxLength(40)]
    public string? SignatureProvider { get; set; }

    /// <summary>
    /// FİN kod (SİMA) və ya Mobil nömrə / İstifadəçi ID (Asan İmza).
    /// </summary>
    [MaxLength(80)]
    public string? SignerIdentifier { get; set; }

    /// <summary>
    /// Təsdiq PIN/yoxlama kodu (simulyasiya).
    /// </summary>
    [MaxLength(20)]
    public string? VerificationCode { get; set; }
}

public class ForwardDocumentRequest
{
    [Range(1, int.MaxValue, ErrorMessage = "Yönləndiriləcək əməkdaş seçilməlidir.")]
    public int TargetUserId { get; set; }

    [Required(ErrorMessage = "Yönləndirmə qeydi / səbəbi daxil edilməlidir.")]
    [MaxLength(1500)]
    public string Note { get; set; } = string.Empty;
}

public class AddWorkflowStepRequest
{
    [Required(ErrorMessage = "Mərhələ adı daxil edilməlidir.")]
    [MaxLength(150)]
    public string StepTitle { get; set; } = string.Empty;

    [Required(ErrorMessage = "Əməliyyat növü seçilməlidir.")]
    [MaxLength(50)]
    public string ActionType { get; set; } = "Razılıq";

    [Range(1, int.MaxValue, ErrorMessage = "Məsul əməkdaş seçilməlidir.")]
    public int ApproverUserId { get; set; }

    /// <summary>
    /// Əlavə edilmə mövqeyi: BeforeFinal (susmaya görə — Yekun məsul şəxsdən əvvəl), AfterActive (cari mərhələdən dərhal sonra) və ya End (ən sona).
    /// </summary>
    [MaxLength(30)]
    public string? Position { get; set; }

    /// <summary>
    /// Köhnə uyğunluq sahəsi (Position verilmədikdə susmaya görə BeforeFinal istifadə olunur).
    /// </summary>
    public bool InsertAfterActive { get; set; } = true;

    [MaxLength(1000)]
    public string? Note { get; set; }
}

public class UpdateWorkflowStepRequest
{
    [Required(ErrorMessage = "Mərhələ adı daxil edilməlidir.")]
    [MaxLength(150)]
    public string StepTitle { get; set; } = string.Empty;

    [Required(ErrorMessage = "Əməliyyat növü seçilməlidir.")]
    [MaxLength(50)]
    public string ActionType { get; set; } = "Razılıq";

    [Range(1, int.MaxValue, ErrorMessage = "Məsul əməkdaş seçilməlidir.")]
    public int ApproverUserId { get; set; }
}

public class ApprovalStepDto
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public int StepOrder { get; set; }
    public int StageNumber { get; set; }
    public string ExecutionMode { get; set; } = "Sequential";
    public string StepTitle { get; set; } = string.Empty;
    public string ActionType { get; set; } = string.Empty;
    public int ApproverUserId { get; set; }
    public string ApproverFullName { get; set; } = string.Empty;
    public string ApproverEmail { get; set; } = string.Empty;
    public string ApproverRole { get; set; } = string.Empty;
    public string ApproverDepartmentCode { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? Comment { get; set; }
    public string? ReturnTarget { get; set; }
    public DateTime? DecisionAt { get; set; }
    public bool IsDigitallySigned { get; set; }
    public string? SignatureProvider { get; set; }
    public string? SignerIdentifier { get; set; }
    public string? CertificateSerial { get; set; }
    public string? SignatureHash { get; set; }
    public DateTime? SignedAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class PendingApprovalItemDto
{
    public int StepId { get; set; }
    public int DocumentId { get; set; }
    public string DocumentRegistrationNumber { get; set; } = string.Empty;
    public string DocumentTitle { get; set; } = string.Empty;
    public string DocumentType { get; set; } = string.Empty;
    public string DocumentPriority { get; set; } = string.Empty;
    public string DocumentStatus { get; set; } = string.Empty;
    public int StepOrder { get; set; }
    public int StageNumber { get; set; }
    public int TotalStages { get; set; }
    public string ExecutionMode { get; set; } = "Sequential";
    public string StepTitle { get; set; } = string.Empty;
    public string ActionType { get; set; } = string.Empty;
    public int ApproverUserId { get; set; }
    public string ApproverFullName { get; set; } = string.Empty;
    public string CreatedByUserName { get; set; } = string.Empty;
    public DateTime AssignedAt { get; set; }
}

// ==================== RESOLUTIONS & TASKS ====================

public class CreateTaskRequest
{
    [Required(ErrorMessage = "Dərkənar mətni daxil edilməlidir.")]
    [MaxLength(2000)]
    public string ResolutionText { get; set; } = string.Empty;

    [Range(1, int.MaxValue, ErrorMessage = "Məsul icraçı seçilməlidir.")]
    public int AssignedToUserId { get; set; }

    [Required(ErrorMessage = "Son icra tarixi seçilməlidir.")]
    public DateTime DueDate { get; set; }

    [MaxLength(30)]
    public string Priority { get; set; } = "Adi";
}

public class UpdateTaskProgressRequest
{
    [Range(0, 100, ErrorMessage = "İcra faizi 0 ilə 100 arasında olmalıdır.")]
    public int ProgressPercent { get; set; }

    [MaxLength(4000)]
    public string? ExecutionReport { get; set; }

    public bool MarkCompleted { get; set; }
}

public class DocumentTaskDto
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public string DocumentRegistrationNumber { get; set; } = string.Empty;
    public string DocumentTitle { get; set; } = string.Empty;
    public string ResolutionText { get; set; } = string.Empty;
    public int AssignedToUserId { get; set; }
    public string AssignedToUserName { get; set; } = string.Empty;
    public string AssignedToDepartmentCode { get; set; } = string.Empty;
    public int AssignedByUserId { get; set; }
    public string AssignedByUserName { get; set; } = string.Empty;
    public string Priority { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public int ProgressPercent { get; set; }
    public string? ExecutionReport { get; set; }
    public DateTime DueDate { get; set; }
    public DateTime? AcceptedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public bool IsOverdue { get; set; }
    public bool IsDueSoon { get; set; }
    public int DaysRemaining { get; set; }
}

public class TaskListResponseDto
{
    public IReadOnlyList<DocumentTaskDto> Items { get; set; } = Array.Empty<DocumentTaskDto>();
    public int TotalCount { get; set; }
    public int OverdueCount { get; set; }
    public int DueSoonCount { get; set; }
    public int InProgressCount { get; set; }
    public int CompletedCount { get; set; }
}

// ==================== NOTIFICATIONS ====================

public class NotificationDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public int? DocumentId { get; set; }
    public int? TaskId { get; set; }
    public string? ActionUrl { get; set; }
    public bool IsRead { get; set; }
    public DateTime? ReadAt { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class NotificationsResponseDto
{
    public int UnreadCount { get; set; }
    public IReadOnlyList<NotificationDto> Items { get; set; } = Array.Empty<NotificationDto>();
}

// ==================== ATTACHMENTS ====================

public class DocumentAttachmentDto
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public string OriginalFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public string FileExtension { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public string Sha256Hash { get; set; } = string.Empty;
    public int UploadedByUserId { get; set; }
    public string UploadedByUserName { get; set; } = string.Empty;
    public DateTime UploadedAt { get; set; }
}

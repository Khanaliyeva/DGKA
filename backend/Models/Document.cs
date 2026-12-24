using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Elektron Sənəd Dövrüyyəsi (ESD) əsas sənəd modeli.
/// </summary>
public class Document
{
    public int Id { get; set; }

    /// <summary>
    /// Avtomatik unikal qeydiyyat nömrəsi (məs: DGK-2026-00001).
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string RegistrationNumber { get; set; } = string.Empty;

    public DateTime RegistrationDate { get; set; } = DateTime.UtcNow;

    [Required]
    [MaxLength(300)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    /// <summary>
    /// Sənədin tam məzmunu / mətni.
    /// </summary>
    [Required]
    public string Content { get; set; } = string.Empty;

    /// <summary>
    /// Növ: Əmr, Məktub, Protokol, Müqavilə, Akt.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string DocumentType { get; set; } = "Məktub";

    /// <summary>
    /// İstiqamət: Daxil olan, Çıxan, Daxili.
    /// </summary>
    [Required]
    [MaxLength(30)]
    public string Direction { get; set; } = "Daxili";

    /// <summary>
    /// Kateqoriya adı (məs: Gömrük nəzarəti, Maliyyə-tarif, Hüquq və s.).
    /// </summary>
    [MaxLength(100)]
    public string? Category { get; set; }

    /// <summary>
    /// İşlər nomenklaturası kodu (məs: 01-01, 02-04).
    /// </summary>
    [MaxLength(50)]
    public string? NomenclatureCode { get; set; }

    /// <summary>
    /// Status: Qaralama, Razılaşdırmada, İcrada, Təsdiqlənmiş, Arxiv.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string Status { get; set; } = "Qaralama";

    /// <summary>
    /// Vaciblik dərəcəsi: Adi, Təcili, Məxfi.
    /// </summary>
    [Required]
    [MaxLength(30)]
    public string Priority { get; set; } = "Adi";

    public int SenderDepartmentId { get; set; }
    public Department SenderDepartment { get; set; } = null!;

    public int ReceiverDepartmentId { get; set; }
    public Department ReceiverDepartment { get; set; } = null!;

    /// <summary>
    /// Çıxan sənədlərdə əl ilə yazılan alan struktur bölməsi / qurum adı.
    /// </summary>
    [MaxLength(250)]
    public string? CustomReceiverDepartment { get; set; }

    /// <summary>
    /// Göndərilən / çıxan sənəd üçün əməliyyat növü: Məlumatlandırma, Razılıq, Rəy.
    /// </summary>
    [MaxLength(50)]
    public string? DispatchActionType { get; set; }

    /// <summary>
    /// Daxil olan sənədlərdə xarici göndərən təşkilat / şəxs.
    /// </summary>
    [MaxLength(250)]
    public string? ExternalSender { get; set; }

    /// <summary>
    /// Çıxan sənədlərdə xarici alıcı təşkilat / şəxs.
    /// </summary>
    [MaxLength(250)]
    public string? ExternalReceiver { get; set; }

    /// <summary>
    /// Avtomatik generasiya olunan barkod dəyəri (məs: DGK202600001).
    /// </summary>
    [Required]
    [MaxLength(120)]
    public string BarcodeValue { get; set; } = string.Empty;

    /// <summary>
    /// QR kod üçün strukturlaşdırılmış yoxlama mətni.
    /// </summary>
    [Required]
    [MaxLength(500)]
    public string QrCodeValue { get; set; } = string.Empty;

    /// <summary>
    /// Cari aktiv versiya nömrəsi (1-dən başlayır).
    /// </summary>
    public int CurrentVersion { get; set; } = 1;

    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public int? AssignedToUserId { get; set; }
    public User? AssignedToUser { get; set; }

    public DateTime? DueDate { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    // Elektron Arxiv məlumatları
    public bool IsArchived { get; set; }

    public DateTime? ArchivedAt { get; set; }

    public int? ArchivedByUserId { get; set; }
    public User? ArchivedByUser { get; set; }

    [MaxLength(50)]
    public string? ArchiveFolderCode { get; set; }

    [MaxLength(500)]
    public string? ArchiveReason { get; set; }

    public int? RetentionYears { get; set; }

    /// <summary>
    /// Sənəd üzrə çap, kopyalama və ixrac məhdudiyyəti.
    /// </summary>
    public bool SecurityRestricted { get; set; }

    public ICollection<DocumentVersion> Versions { get; set; } = new List<DocumentVersion>();
    public ICollection<AuditLog> AuditLogs { get; set; } = new List<AuditLog>();
    public ICollection<DocumentApprovalStep> ApprovalSteps { get; set; } = new List<DocumentApprovalStep>();
    public ICollection<DocumentTask> Tasks { get; set; } = new List<DocumentTask>();
    public ICollection<DocumentAttachment> Attachments { get; set; } = new List<DocumentAttachment>();
}

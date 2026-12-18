using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Sənəd üçün çoxmərhələli (ardıcıl və ya paralel qrup) razılıq, rəy və elektron imza addımı.
/// </summary>
public class DocumentApprovalStep
{
    public int Id { get; set; }

    public int DocumentId { get; set; }
    public Document Document { get; set; } = null!;

    /// <summary>
    /// Unikal sıralama nömrəsi (1, 2, 3...).
    /// </summary>
    public int StepOrder { get; set; }

    /// <summary>
    /// Mərhələ nömrəsi (1, 2, 3...). Eyni StageNumber-ə malik addımlar paralel qrup kimi icra olunur.
    /// </summary>
    public int StageNumber { get; set; } = 1;

    /// <summary>
    /// İcra rejimi: Sequential (Ardıcıl) və ya Parallel (Paralel qrup).
    /// </summary>
    [Required]
    [MaxLength(20)]
    public string ExecutionMode { get; set; } = "Sequential";

    /// <summary>
    /// Məsələn: Hazırlayan / İcraçı, Şöbə müdiri, Rəhbərlik (Yekun İmza).
    /// </summary>
    [Required]
    [MaxLength(150)]
    public string StepTitle { get; set; } = string.Empty;

    /// <summary>
    /// Əməliyyat növü: Razılıq, Rəy, İmza (köhnə Viza/Razılaşdırma/Təsdiq dəyərləri də dəstəklənir).
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string ActionType { get; set; } = "Razılıq";

    public int ApproverUserId { get; set; }
    public User ApproverUser { get; set; } = null!;

    /// <summary>
    /// Gözləyir, Aktiv, Təsdiqləndi, İmzalandı, Rəy verildi, Geri qaytarıldı, Ləğv edildi.
    /// </summary>
    [Required]
    [MaxLength(40)]
    public string Status { get; set; } = "Gözləyir";

    [MaxLength(1500)]
    public string? Comment { get; set; }

    /// <summary>
    /// Geri qaytarma hədəfi: PreviousStage və ya Creator.
    /// </summary>
    [MaxLength(30)]
    public string? ReturnTarget { get; set; }

    public DateTime? DecisionAt { get; set; }

    // Elektron İmza (SİMA / Asan İmza - simulyasiya)
    public bool IsDigitallySigned { get; set; }

    [MaxLength(40)]
    public string? SignatureProvider { get; set; }

    [MaxLength(80)]
    public string? SignerIdentifier { get; set; }

    [MaxLength(100)]
    public string? CertificateSerial { get; set; }

    [MaxLength(128)]
    public string? SignatureHash { get; set; }

    public DateTime? SignedAt { get; set; }

    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

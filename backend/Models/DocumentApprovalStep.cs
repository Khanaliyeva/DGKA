using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Sənəd üçün ardıcıl razılaşdırma, vizalama, təsdiq və elektron imza addımı.
/// </summary>
public class DocumentApprovalStep
{
    public int Id { get; set; }

    public int DocumentId { get; set; }
    public Document Document { get; set; } = null!;

    /// <summary>
    /// Ardıcıllıq nömrəsi (1, 2, 3...).
    /// </summary>
    public int StepOrder { get; set; }

    /// <summary>
    /// Məsələn: Şöbə müdiri, Hüquq/İdarə rəisi, Sədr müavini.
    /// </summary>
    [Required]
    [MaxLength(150)]
    public string StepTitle { get; set; } = string.Empty;

    /// <summary>
    /// Viza, Razılaşdırma, Təsdiq.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string ActionType { get; set; } = "Viza";

    public int ApproverUserId { get; set; }
    public User ApproverUser { get; set; } = null!;

    /// <summary>
    /// Gözləyir, Aktiv, Təsdiqləndi, İmtina edildi, Ləğv edildi.
    /// </summary>
    [Required]
    [MaxLength(40)]
    public string Status { get; set; } = "Gözləyir";

    [MaxLength(1500)]
    public string? Comment { get; set; }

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

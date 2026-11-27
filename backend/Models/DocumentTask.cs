using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Sənəd üzrə dərkənar (rezolyusiya) və tapşırıq icra nəzarəti.
/// </summary>
public class DocumentTask
{
    public int Id { get; set; }

    public int DocumentId { get; set; }
    public Document Document { get; set; } = null!;

    [Required]
    [MaxLength(2000)]
    public string ResolutionText { get; set; } = string.Empty;

    public int AssignedToUserId { get; set; }
    public User AssignedToUser { get; set; } = null!;

    public int AssignedByUserId { get; set; }
    public User AssignedByUser { get; set; } = null!;

    /// <summary>
    /// Adi, Yüksək, Təcili.
    /// </summary>
    [Required]
    [MaxLength(30)]
    public string Priority { get; set; } = "Adi";

    /// <summary>
    /// Yeni, Qəbul edilib, İcradadır, Tamamlandı.
    /// </summary>
    [Required]
    [MaxLength(40)]
    public string Status { get; set; } = "Yeni";

    /// <summary>
    /// İcra faizi (0-100).
    /// </summary>
    public int ProgressPercent { get; set; }

    [MaxLength(4000)]
    public string? ExecutionReport { get; set; }

    public DateTime DueDate { get; set; }

    public DateTime? AcceptedAt { get; set; }

    public DateTime? CompletedAt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

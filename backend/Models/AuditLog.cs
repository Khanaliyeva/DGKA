using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Sənəd üzərində bütün əməliyyatların (yaradılma, baxış, redaktə, status dəyişikliyi) audit jurnalı.
/// </summary>
public class AuditLog
{
    public int Id { get; set; }

    public int? DocumentId { get; set; }
    public Document? Document { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    /// <summary>
    /// Created, Viewed, Updated, StatusChanged.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string Action { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string ActionDisplayName { get; set; } = string.Empty;

    public int? VersionNumber { get; set; }

    [MaxLength(50)]
    public string? OldStatus { get; set; }

    [MaxLength(50)]
    public string? NewStatus { get; set; }

    [MaxLength(1000)]
    public string? Details { get; set; }

    [MaxLength(64)]
    public string? IpAddress { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

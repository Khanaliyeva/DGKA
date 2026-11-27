using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Models;

/// <summary>
/// Rol və İcazə (Permission) əlaqə cədvəli.
/// </summary>
public class RolePermission
{
    public int Id { get; set; }

    public int RoleId { get; set; }
    public Role Role { get; set; } = null!;

    [Required]
    [MaxLength(50)]
    public string Permission { get; set; } = string.Empty;
}

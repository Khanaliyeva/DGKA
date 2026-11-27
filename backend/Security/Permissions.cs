namespace DgkEsd.Api.Security;

/// <summary>
/// Sistem üzrə icazə (Permission) sabitləri və standart rol-icazə matrisi.
/// </summary>
public static class Permissions
{
    public const string ClaimType = "permission";

    public const string Read = "Read";
    public const string Create = "Create";
    public const string Edit = "Edit";
    public const string Approve = "Approve";
    public const string Delete = "Delete";
    public const string Archive = "Archive";
    public const string ManageUsers = "ManageUsers";
    public const string ManageSystem = "ManageSystem";

    public static readonly string[] All =
    {
        Read,
        Create,
        Edit,
        Approve,
        Delete,
        Archive,
        ManageUsers,
        ManageSystem
    };

    public static readonly IReadOnlyDictionary<string, string[]> DefaultRolePermissions =
        new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["Admin"] = new[] { Read, Create, Edit, Approve, Delete, Archive, ManageUsers, ManageSystem },
            ["Rəhbərlik"] = new[] { Read, Create, Edit, Approve, Archive },
            ["Kargüzar"] = new[] { Read, Create, Edit, Archive },
            ["İcraçı"] = new[] { Read, Create, Edit }
        };
}

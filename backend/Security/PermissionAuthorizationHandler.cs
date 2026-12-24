using System.Security.Claims;
using DgkEsd.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Security;

public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public PermissionRequirement(string permission)
    {
        Permission = permission;
    }

    public string Permission { get; }
}

/// <summary>
/// JWT claim-lərini yoxlayır; rol/icazə bazada yeniləndiyi halda köhnə tokenlə 403 almamaq üçün
/// canlı verilənlər bazasından istifadəçinin aktual rol və icazələrini də təsdiqləyir.
/// </summary>
public sealed class PermissionAuthorizationHandler : AuthorizationHandler<PermissionRequirement>
{
    private readonly AppDbContext _db;

    public PermissionAuthorizationHandler(AppDbContext db)
    {
        _db = db;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        if (context.User.Identity?.IsAuthenticated != true)
        {
            return;
        }

        // 1. Fast path: check Admin role or explicit permission claim in JWT
        if (IsAdminClaims(context.User) ||
            context.User.Claims.Any(c =>
                c.Type == Permissions.ClaimType &&
                string.Equals(c.Value, requirement.Permission, StringComparison.OrdinalIgnoreCase)))
        {
            context.Succeed(requirement);
            return;
        }

        // 2. Live DB verification fallback (handles role upgrades or RBAC edits without forcing immediate re-login)
        var userIdRaw =
            context.User.FindFirstValue(ClaimTypes.NameIdentifier) ??
            context.User.FindFirstValue("sub");

        if (!int.TryParse(userIdRaw, out var userId))
        {
            return;
        }

        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user is null || !user.IsActive)
        {
            return;
        }

        if (string.Equals(user.Role.Name, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            context.Succeed(requirement);
            return;
        }

        var effectivePermissions =
            user.Role.RolePermissions is not null && user.Role.RolePermissions.Count > 0
                ? user.Role.RolePermissions.Select(rp => rp.Permission)
                : Permissions.DefaultRolePermissions.TryGetValue(user.Role.Name, out var defaults)
                    ? defaults
                    : Array.Empty<string>();

        if (effectivePermissions.Any(p =>
                string.Equals(p, requirement.Permission, StringComparison.OrdinalIgnoreCase)))
        {
            context.Succeed(requirement);
            return;
        }

        // 3. Document participant Read guarantee: Creator, AssignedToUserId, Workflow Approver, or Task Assignee
        // always has full read access to the specific document they are involved in.
        if (string.Equals(requirement.Permission, Permissions.Read, StringComparison.OrdinalIgnoreCase) &&
            context.Resource is HttpContext httpContext)
        {
            var routeDocIdRaw =
                httpContext.Request.RouteValues["documentId"]?.ToString() ??
                httpContext.Request.RouteValues["id"]?.ToString();

            if (int.TryParse(routeDocIdRaw, out var docId) && docId > 0)
            {
                var isParticipant = await _db.Documents
                    .AsNoTracking()
                    .AnyAsync(d =>
                        d.Id == docId &&
                        (d.CreatedByUserId == userId ||
                         d.AssignedToUserId == userId ||
                         d.ApprovalSteps.Any(s => s.ApproverUserId == userId) ||
                         d.Tasks.Any(t => t.AssignedToUserId == userId || t.AssignedByUserId == userId)));

                if (isParticipant)
                {
                    context.Succeed(requirement);
                }
            }
        }
    }

    private static bool IsAdminClaims(ClaimsPrincipal principal)
    {
        if (principal.IsInRole("Admin"))
        {
            return true;
        }

        return principal.Claims.Any(c =>
            (c.Type == ClaimTypes.Role || string.Equals(c.Type, "role", StringComparison.OrdinalIgnoreCase)) &&
            (string.Equals(c.Value, "Admin", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(c.Value, "Administrator", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(c.Value, "System Administrator", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(c.Value, "Sistem Administratoru", StringComparison.OrdinalIgnoreCase)));
    }
}

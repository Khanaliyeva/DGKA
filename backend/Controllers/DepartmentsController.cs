using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DepartmentsController : ControllerBase
{
    private readonly AppDbContext _db;

    public DepartmentsController(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Aktiv DGK struktur bölmələrinin siyahısı (qeydiyyat formu və bölmələr səhifəsi üçün).
    /// </summary>
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(IReadOnlyList<DepartmentDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<DepartmentDto>>> GetAll(
        [FromQuery] bool includeInactive = false,
        CancellationToken cancellationToken = default)
    {
        var canIncludeInactive =
            includeInactive &&
            User.Identity?.IsAuthenticated == true &&
            (User.IsInRole("Admin") ||
             User.Claims.Any(c =>
                 string.Equals(c.Type, "permission", StringComparison.OrdinalIgnoreCase) &&
                 string.Equals(c.Value, "ManageUsers", StringComparison.OrdinalIgnoreCase)));

        var query = _db.Departments.AsNoTracking();
        if (!canIncludeInactive)
        {
            query = query.Where(d => d.IsActive);
        }

        var departments = await query
            .OrderByDescending(d => d.IsActive)
            .ThenBy(d => d.Id)
            .Select(d => new DepartmentDto
            {
                Id = d.Id,
                Code = d.Code,
                Name = d.Name,
                Description = d.Description,
                IsActive = d.IsActive,
                UserCount = d.Users.Count,
                ActiveUserCount = d.Users.Count(u => u.IsActive)
            })
            .ToListAsync(cancellationToken);

        return Ok(departments);
    }

    [HttpGet("{id:int}")]
    [Authorize]
    [ProducesResponseType(typeof(DepartmentDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DepartmentDto>> GetById(int id, CancellationToken cancellationToken)
    {
        var department = await _db.Departments
            .AsNoTracking()
            .Where(d => d.Id == id)
            .Select(d => new DepartmentDto
            {
                Id = d.Id,
                Code = d.Code,
                Name = d.Name,
                Description = d.Description,
                IsActive = d.IsActive,
                UserCount = d.Users.Count,
                ActiveUserCount = d.Users.Count(u => u.IsActive)
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (department is null)
        {
            return NotFound(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status404NotFound,
                Message = "Struktur bölməsi tapılmadı."
            });
        }

        return Ok(department);
    }

    /// <summary>
    /// Müəyyən struktur bölməsinə bağlı bütün əməkdaşların siyahısı.
    /// </summary>
    [HttpGet("{id:int}/users")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<DepartmentMemberDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DepartmentMemberDto>>> GetDepartmentUsers(
        int id,
        CancellationToken cancellationToken)
    {
        var deptExists = await _db.Departments
            .AsNoTracking()
            .AnyAsync(d => d.Id == id, cancellationToken);

        if (!deptExists)
        {
            return NotFound(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status404NotFound,
                Message = "Struktur bölməsi tapılmadı."
            });
        }

        var members = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Department)
            .Where(u => u.DepartmentId == id)
            .OrderByDescending(u => u.IsActive)
            .ThenBy(u => u.FirstName)
            .ThenBy(u => u.LastName)
            .ToListAsync(cancellationToken);

        var result = members.Select(u => new DepartmentMemberDto
        {
            Id = u.Id,
            FirstName = u.FirstName,
            LastName = u.LastName,
            FatherName = u.FatherName,
            FullName = u.FullName,
            Email = u.Email,
            Position = u.Position,
            PhoneNumber = u.PhoneNumber,
            RoleId = u.RoleId,
            RoleName = u.Role.Name,
            RoleDisplayName = u.Role.DisplayName,
            DepartmentId = u.DepartmentId,
            DepartmentCode = u.Department.Code,
            DepartmentName = u.Department.Name,
            IsActive = u.IsActive,
            CreatedAt = u.CreatedAt,
            LastLoginAt = u.LastLoginAt
        }).ToList();

        return Ok(result);
    }

    /// <summary>
    /// Sistemdəki bütün rollar və onların RBAC imtiyazları (bütün daxil olmuş istifadəçilər üçün baxış).
    /// </summary>
    [HttpGet("roles-matrix")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<RoleWithPermissionsDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RoleWithPermissionsDto>>> GetRolesMatrix(
        CancellationToken cancellationToken)
    {
        var roles = await _db.Roles
            .AsNoTracking()
            .Include(r => r.RolePermissions)
            .Include(r => r.Users)
            .OrderBy(r => r.Id)
            .ToListAsync(cancellationToken);

        return Ok(roles.Select(r => new RoleWithPermissionsDto
        {
            Id = r.Id,
            Name = r.Name,
            DisplayName = r.DisplayName,
            Description = r.Description,
            UserCount = r.Users.Count,
            Permissions = r.RolePermissions.Select(p => p.Permission).OrderBy(p => p).ToList()
        }).ToList());
    }
}

using System.Security.Claims;
using System.Text;
using System.Text.Json;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using DgkEsd.Api.Validators;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Authorize]
public class AdminController : ControllerBase
{
    public const string RestrictPrintCopyKey = "Security.RestrictPrintCopyExport";
    public const string WatermarkEnabledKey = "Security.WatermarkEnabled";

    private readonly AppDbContext _db;

    public AdminController(AppDbContext db)
    {
        _db = db;
    }

    // ==================== SECURITY POLICY (READABLE BY ALL AUTH USERS) ====================

    [HttpGet("api/security/policy")]
    [ProducesResponseType(typeof(SecurityPolicyDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SecurityPolicyDto>> GetSecurityPolicy(CancellationToken cancellationToken)
    {
        var settings = await _db.SystemSettings
            .AsNoTracking()
            .Where(s => s.Key == RestrictPrintCopyKey || s.Key == WatermarkEnabledKey)
            .ToDictionaryAsync(s => s.Key, s => s, cancellationToken);

        var restrict = settings.TryGetValue(RestrictPrintCopyKey, out var rSetting) &&
                       string.Equals(rSetting.Value, "true", StringComparison.OrdinalIgnoreCase);

        var watermark = !settings.TryGetValue(WatermarkEnabledKey, out var wSetting) ||
                        string.Equals(wSetting.Value, "true", StringComparison.OrdinalIgnoreCase);

        var updatedAt = settings.Values.Select(s => s.UpdatedAt).DefaultIfEmpty(DateTime.UtcNow).Max();

        return Ok(new SecurityPolicyDto
        {
            RestrictPrintCopyExport = restrict,
            WatermarkEnabled = watermark,
            UpdatedAt = updatedAt
        });
    }

    [HttpPut("api/admin/security/policy")]
    [Authorize(Policy = Permissions.ManageSystem)]
    [ProducesResponseType(typeof(SecurityPolicyDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SecurityPolicyDto>> UpdateSecurityPolicy(
        [FromBody] UpdateSecurityPolicyRequest request,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;

        await UpsertSettingAsync(
            RestrictPrintCopyKey,
            request.RestrictPrintCopyExport ? "true" : "false",
            "Sənəd baxış ekranında çap, kopyalama və ixrac məhdudiyyəti",
            now,
            cancellationToken);

        await UpsertSettingAsync(
            WatermarkEnabledKey,
            request.WatermarkEnabled ? "true" : "false",
            "Məhdudiyyətli sənədlərdə istifadəçi su nişanı (watermark)",
            now,
            cancellationToken);

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new SecurityPolicyDto
        {
            RestrictPrintCopyExport = request.RestrictPrintCopyExport,
            WatermarkEnabled = request.WatermarkEnabled,
            UpdatedAt = now
        });
    }

    // ==================== USERS MANAGEMENT ====================

    [HttpGet("api/admin/users")]
    [Authorize(Policy = Permissions.ManageUsers)]
    [ProducesResponseType(typeof(IReadOnlyList<AdminUserDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AdminUserDto>>> GetUsers(CancellationToken cancellationToken)
    {
        var users = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Department)
            .OrderBy(u => u.Id)
            .ToListAsync(cancellationToken);

        return Ok(users.Select(u => new AdminUserDto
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
            DepartmentId = u.DepartmentId,
            DepartmentCode = u.Department.Code,
            DepartmentName = u.Department.Name,
            IsActive = u.IsActive,
            CreatedAt = u.CreatedAt,
            LastLoginAt = u.LastLoginAt
        }).ToList());
    }

    [HttpPost("api/admin/users")]
    [Authorize(Policy = Permissions.ManageUsers)]
    [ProducesResponseType(typeof(AdminUserDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateUser(
        [FromBody] CreateAdminUserRequest request,
        CancellationToken cancellationToken)
    {
        const string requiredEmailDomain = "@customs.gov.az";

        var firstName = request.FirstName?.Trim() ?? string.Empty;
        var lastName = request.LastName?.Trim() ?? string.Empty;
        var fatherName = string.IsNullOrWhiteSpace(request.FatherName) ? null : request.FatherName.Trim();

        if ((string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName)) &&
            !string.IsNullOrWhiteSpace(request.FullName))
        {
            var parts = request.FullName
                .Trim()
                .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            if (parts.Length < 2)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Əməkdaşın adı və soyadı tam daxil edilməlidir (məsələn: Orxan Məmmədov)."
                });
            }

            firstName = parts[0];
            lastName = parts[1];
            if (parts.Length >= 3 && string.IsNullOrWhiteSpace(fatherName))
            {
                fatherName = string.Join(" ", parts.Skip(2));
            }
        }

        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "Əməkdaşın adı və soyadı boş ola bilməz."
            });
        }

        var passwordErrors = PasswordPolicyValidator.Validate(request.Password);
        if (passwordErrors.Count > 0)
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "İlkin şifrə təhlükəsizlik tələblərinə cavab vermir.",
                Errors = passwordErrors
            });
        }

        var rawEmail = request.Email.Trim().ToLowerInvariant();
        if (!rawEmail.Contains('@') && !string.IsNullOrWhiteSpace(rawEmail))
        {
            rawEmail += requiredEmailDomain;
        }

        if (!rawEmail.EndsWith(requiredEmailDomain, StringComparison.OrdinalIgnoreCase) ||
            rawEmail.Length <= requiredEmailDomain.Length ||
            rawEmail.IndexOf('@') != rawEmail.Length - requiredEmailDomain.Length)
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "Yalnız @customs.gov.az domenli xidməti e-poçt ünvanı qəbul olunur."
            });
        }

        var emailExists = await _db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Email == rawEmail, cancellationToken);

        if (emailExists)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status409Conflict,
                Message = "Bu e-poçt ünvanı artıq sistemdə qeydiyyatdan keçib."
            });
        }

        var role = await _db.Roles.FirstOrDefaultAsync(r => r.Id == request.RoleId, cancellationToken);
        var department = await _db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId && d.IsActive, cancellationToken);

        if (role is null || department is null)
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "Seçilmiş rol və ya struktur bölməsi mövcud deyil."
            });
        }

        var user = new User
        {
            FirstName = firstName,
            LastName = lastName,
            FatherName = fatherName,
            Email = rawEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, workFactor: 11),
            Position = string.IsNullOrWhiteSpace(request.Position) ? null : request.Position.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            RoleId = role.Id,
            DepartmentId = department.Id,
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.Users.Add(user);
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status409Conflict,
                Message = "Bu e-poçt ünvanı artıq sistemdə mövcuddur."
            });
        }

        return StatusCode(StatusCodes.Status201Created, new AdminUserDto
        {
            Id = user.Id,
            FirstName = user.FirstName,
            LastName = user.LastName,
            FatherName = user.FatherName,
            FullName = user.FullName,
            Email = user.Email,
            Position = user.Position,
            PhoneNumber = user.PhoneNumber,
            RoleId = role.Id,
            RoleName = role.Name,
            DepartmentId = department.Id,
            DepartmentCode = department.Code,
            DepartmentName = department.Name,
            IsActive = user.IsActive,
            CreatedAt = user.CreatedAt,
            LastLoginAt = user.LastLoginAt
        });
    }

    [HttpPut("api/admin/users/{id:int}")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> UpdateUser(
        int id,
        [FromBody] UpdateAdminUserRequest request,
        CancellationToken cancellationToken)
    {
        const string requiredEmailDomain = "@customs.gov.az";

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (user is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "İstifadəçi tapılmadı." });
        }

        var targetRole = await _db.Roles.FirstOrDefaultAsync(r => r.Id == request.RoleId, cancellationToken);
        var targetDept = await _db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId, cancellationToken);
        if (targetRole is null || targetDept is null)
        {
            return BadRequest(new ApiErrorResponse { StatusCode = 400, Message = "Seçilmiş rol və ya struktur bölməsi mövcud deyil." });
        }

        var isPrimaryAdmin = string.Equals(user.Email, "admin@customs.gov.az", StringComparison.OrdinalIgnoreCase);

        // Protect primary system admin account from accidental role downgrade or deactivation
        if (isPrimaryAdmin)
        {
            if (!string.Equals(targetRole.Name, "Admin", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Əsas sistem administratoru (admin@customs.gov.az) hesabının rolu Admin-dən başqa rola dəyişdirilə bilməz."
                });
            }

            if (!request.IsActive)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Əsas sistem administratoru (admin@customs.gov.az) hesabı deaktiv edilə bilməz."
                });
            }
        }

        // Optional name updates
        if (!string.IsNullOrWhiteSpace(request.FirstName) || !string.IsNullOrWhiteSpace(request.LastName))
        {
            if (string.IsNullOrWhiteSpace(request.FirstName) || string.IsNullOrWhiteSpace(request.LastName))
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Ad və soyad boş ola bilməz."
                });
            }

            user.FirstName = request.FirstName.Trim();
            user.LastName = request.LastName.Trim();
            if (request.FatherName is not null)
            {
                user.FatherName = string.IsNullOrWhiteSpace(request.FatherName) ? null : request.FatherName.Trim();
            }
        }
        else if (!string.IsNullOrWhiteSpace(request.FullName))
        {
            var parts = request.FullName
                .Trim()
                .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            if (parts.Length < 2)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Əməkdaşın adı və soyadı tam daxil edilməlidir."
                });
            }

            user.FirstName = parts[0];
            user.LastName = parts[1];
            user.FatherName = parts.Length >= 3 ? string.Join(" ", parts.Skip(2)) : null;
        }

        // Optional email update
        if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            if (!normalizedEmail.Contains('@'))
            {
                normalizedEmail += requiredEmailDomain;
            }

            if (!normalizedEmail.EndsWith(requiredEmailDomain, StringComparison.OrdinalIgnoreCase) ||
                normalizedEmail.Length <= requiredEmailDomain.Length ||
                normalizedEmail.IndexOf('@') != normalizedEmail.Length - requiredEmailDomain.Length)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Yalnız @customs.gov.az domenli xidməti e-poçt ünvanı qəbul olunur."
                });
            }

            if (isPrimaryAdmin && !string.Equals(normalizedEmail, "admin@customs.gov.az", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Əsas sistem administratorunun (admin@customs.gov.az) e-poçt ünvanı dəyişdirilə bilməz."
                });
            }

            if (!string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
            {
                var duplicateEmail = await _db.Users
                    .AsNoTracking()
                    .AnyAsync(u => u.Email == normalizedEmail && u.Id != id, cancellationToken);

                if (duplicateEmail)
                {
                    return Conflict(new ApiErrorResponse
                    {
                        StatusCode = StatusCodes.Status409Conflict,
                        Message = "Bu e-poçt ünvanı artıq başqa əməkdaşda istifadə olunur."
                    });
                }

                user.Email = normalizedEmail;
            }
        }

        // Optional password update (if empty, keep existing hash)
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            var passwordErrors = PasswordPolicyValidator.Validate(request.Password);
            if (passwordErrors.Count > 0)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = "Yeni şifrə təhlükəsizlik tələblərinə cavab vermir.",
                    Errors = passwordErrors
                });
            }

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, workFactor: 11);
        }

        if (request.PhoneNumber is not null)
        {
            user.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        }

        user.RoleId = request.RoleId;
        user.DepartmentId = request.DepartmentId;
        user.Position = string.IsNullOrWhiteSpace(request.Position) ? null : request.Position.Trim();
        user.IsActive = request.IsActive;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status409Conflict,
                Message = "İstifadəçi yenilənərkən məlumat konflikti baş verdi. E-poçt ünvanının unikal olduğunu yoxlayın."
            });
        }

        return Ok(new
        {
            message = "İstifadəçi məlumatları yeniləndi.",
            user = new AdminUserDto
            {
                Id = user.Id,
                FirstName = user.FirstName,
                LastName = user.LastName,
                FatherName = user.FatherName,
                FullName = user.FullName,
                Email = user.Email,
                Position = user.Position,
                PhoneNumber = user.PhoneNumber,
                RoleId = targetRole.Id,
                RoleName = targetRole.Name,
                DepartmentId = targetDept.Id,
                DepartmentCode = targetDept.Code,
                DepartmentName = targetDept.Name,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt,
                LastLoginAt = user.LastLoginAt
            }
        });
    }

    [HttpDelete("api/admin/users/{id:int}")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> RemoveUser(int id, CancellationToken cancellationToken)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (user is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "Əməkdaş tapılmadı." });
        }

        var currentIdRaw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (int.TryParse(currentIdRaw, out var currentUserId) && currentUserId == id)
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "Öz hesabınızı bölmədən çıxara və ya silə bilməzsiniz."
            });
        }

        var hasDocuments = await _db.Documents.AnyAsync(
            d => d.CreatedByUserId == id || d.ArchivedByUserId == id,
            cancellationToken);
        var hasVersions = await _db.DocumentVersions.AnyAsync(v => v.CreatedByUserId == id, cancellationToken);
        var hasSteps = await _db.DocumentApprovalSteps.AnyAsync(s => s.ApproverUserId == id, cancellationToken);
        var hasTasks = await _db.DocumentTasks.AnyAsync(
            t => t.AssignedByUserId == id || t.AssignedToUserId == id,
            cancellationToken);
        var hasAttachments = await _db.DocumentAttachments.AnyAsync(a => a.UploadedByUserId == id, cancellationToken);
        var hasAudit = await _db.AuditLogs.AnyAsync(a => a.UserId == id, cancellationToken);

        if (hasDocuments || hasVersions || hasSteps || hasTasks || hasAttachments || hasAudit)
        {
            user.IsActive = false;
            await _db.SaveChangesAsync(cancellationToken);

            return Ok(new
            {
                removed = false,
                deactivated = true,
                message = $"{user.FullName} üzrə sənəd və ya audit tarixçəsi mövcud olduğu üçün qeydlərin bütövlüyü qorunaraq hesabı deaktiv edildi. Başqa bölməyə keçirmək üçün redaktə düyməsindən istifadə edə bilərsiniz."
            });
        }

        var userNotifications = await _db.Notifications
            .Where(n => n.UserId == id)
            .ToListAsync(cancellationToken);
        if (userNotifications.Count > 0)
        {
            _db.Notifications.RemoveRange(userNotifications);
        }

        _db.Users.Remove(user);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            removed = true,
            deactivated = false,
            message = $"{user.FullName} bölmədən və sistemdən uğurla çıxarıldı."
        });
    }

    // ==================== ROLES & PERMISSIONS MATRIX ====================

    [HttpGet("api/admin/roles")]
    [Authorize(Policy = Permissions.ManageUsers)]
    [ProducesResponseType(typeof(IReadOnlyList<RoleWithPermissionsDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RoleWithPermissionsDto>>> GetRoles(CancellationToken cancellationToken)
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

    [HttpPut("api/admin/roles/{id:int}/permissions")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> UpdateRolePermissions(
        int id,
        [FromBody] UpdateRolePermissionsRequest request,
        CancellationToken cancellationToken)
    {
        var role = await _db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken);

        if (role is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "Rol tapılmadı." });
        }

        var validPermissions = request.Permissions
            .Where(p => Permissions.All.Contains(p))
            .Distinct()
            .ToList();

        // Prevent Admin self-lockout: Read, ManageUsers and ManageSystem must remain enabled for Admin
        if (string.Equals(role.Name, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            var requiredAdminPermissions = new[] { Permissions.Read, Permissions.ManageUsers, Permissions.ManageSystem };
            var missingRequired = requiredAdminPermissions
                .Where(req => !validPermissions.Contains(req))
                .ToList();

            if (missingRequired.Count > 0)
            {
                return BadRequest(new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status400BadRequest,
                    Message = $"Admin rolunun sistemdən kilidlənməməsi üçün bu icazələr çıxarıla bilməz: {string.Join(", ", missingRequired)}."
                });
            }
        }

        _db.RolePermissions.RemoveRange(role.RolePermissions);
        foreach (var perm in validPermissions)
        {
            _db.RolePermissions.Add(new RolePermission
            {
                RoleId = role.Id,
                Permission = perm
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new
        {
            message = $"'{role.Name}' rolu üzrə icazələr yeniləndi.",
            permissions = validPermissions
        });
    }

    // ==================== DEPARTMENTS CRUD ====================

    [HttpPost("api/admin/departments")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> CreateDepartment(
        [FromBody] UpsertDepartmentRequest request,
        CancellationToken cancellationToken)
    {
        var code = request.Code.Trim().ToUpperInvariant();
        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status400BadRequest,
                Message = "Bölmə kodu və bölmə adı boş ola bilməz."
            });
        }

        if (await _db.Departments.AnyAsync(d => d.Code == code, cancellationToken))
        {
            return Conflict(new ApiErrorResponse { StatusCode = 409, Message = "Bu bölmə kodu artıq mövcuddur." });
        }

        var dept = new Department
        {
            Code = code,
            Name = name,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow
        };

        _db.Departments.Add(dept);
        await _db.SaveChangesAsync(cancellationToken);

        return StatusCode(StatusCodes.Status201Created, new DepartmentDto
        {
            Id = dept.Id,
            Code = dept.Code,
            Name = dept.Name,
            Description = dept.Description,
            IsActive = dept.IsActive,
            UserCount = 0,
            ActiveUserCount = 0
        });
    }

    [HttpPut("api/admin/departments/{id:int}")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> UpdateDepartment(
        int id,
        [FromBody] UpsertDepartmentRequest request,
        CancellationToken cancellationToken)
    {
        var dept = await _db.Departments
            .Include(d => d.Users)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (dept is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "Struktur bölməsi tapılmadı." });
        }

        var code = request.Code.Trim().ToUpperInvariant();
        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
        {
            return BadRequest(new ApiErrorResponse
            {
                StatusCode = 400,
                Message = "Bölmə kodu və bölmə adı boş ola bilməz."
            });
        }

        var duplicate = await _db.Departments.AnyAsync(d => d.Code == code && d.Id != id, cancellationToken);
        if (duplicate)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = 409,
                Message = $"\"{code}\" bölmə kodu artıq başqa struktur bölməsində istifadə olunur."
            });
        }

        if (!request.IsActive)
        {
            var currentIdRaw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
            if (int.TryParse(currentIdRaw, out var currentUserId))
            {
                var currentUserDeptId = await _db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == currentUserId)
                    .Select(u => (int?)u.DepartmentId)
                    .FirstOrDefaultAsync(cancellationToken);

                if (currentUserDeptId == id)
                {
                    return BadRequest(new ApiErrorResponse
                    {
                        StatusCode = StatusCodes.Status400BadRequest,
                        Message = "Öz təhkim olunduğunuz struktur bölməsini deaktiv edə bilməzsiniz."
                    });
                }
            }
        }

        dept.Code = code;
        dept.Name = name;
        dept.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        dept.IsActive = request.IsActive;

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = 409,
                Message = "Struktur bölməsi yenilənərkən məlumat konflikti baş verdi. Bölmə kodunun unikal olduğunu yoxlayın."
            });
        }

        return Ok(new DepartmentDto
        {
            Id = dept.Id,
            Code = dept.Code,
            Name = dept.Name,
            Description = dept.Description,
            IsActive = dept.IsActive,
            UserCount = dept.Users.Count,
            ActiveUserCount = dept.Users.Count(u => u.IsActive)
        });
    }

    [HttpPatch("api/admin/departments/{id:int}/status")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> ToggleDepartmentStatus(
        int id,
        [FromBody] ToggleDepartmentStatusRequest request,
        CancellationToken cancellationToken)
    {
        var dept = await _db.Departments
            .Include(d => d.Users)
            .FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

        if (dept is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "Struktur bölməsi tapılmadı." });
        }

        if (!request.IsActive)
        {
            var currentIdRaw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
            if (int.TryParse(currentIdRaw, out var currentUserId))
            {
                var currentUserDeptId = await _db.Users
                    .AsNoTracking()
                    .Where(u => u.Id == currentUserId)
                    .Select(u => (int?)u.DepartmentId)
                    .FirstOrDefaultAsync(cancellationToken);

                if (currentUserDeptId == id)
                {
                    return BadRequest(new ApiErrorResponse
                    {
                        StatusCode = StatusCodes.Status400BadRequest,
                        Message = "Öz təhkim olunduğunuz struktur bölməsini deaktiv edə bilməzsiniz."
                    });
                }
            }
        }

        dept.IsActive = request.IsActive;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = request.IsActive
                ? $"\"{dept.Code} — {dept.Name}\" struktur bölməsi yenidən aktivləşdirildi."
                : $"\"{dept.Code} — {dept.Name}\" struktur bölməsi deaktiv edildi.",
            department = new DepartmentDto
            {
                Id = dept.Id,
                Code = dept.Code,
                Name = dept.Name,
                Description = dept.Description,
                IsActive = dept.IsActive,
                UserCount = dept.Users.Count,
                ActiveUserCount = dept.Users.Count(u => u.IsActive)
            }
        });
    }

    [HttpDelete("api/admin/departments/{id:int}")]
    [Authorize(Policy = Permissions.ManageUsers)]
    public async Task<IActionResult> DeleteDepartment(int id, CancellationToken cancellationToken)
    {
        var dept = await _db.Departments.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (dept is null)
        {
            return NotFound(new ApiErrorResponse { StatusCode = 404, Message = "Struktur bölməsi tapılmadı." });
        }

        var linkedUsersCount = await _db.Users.CountAsync(u => u.DepartmentId == id, cancellationToken);
        var linkedDocumentsCount = await _db.Documents.CountAsync(
            d => d.SenderDepartmentId == id || d.ReceiverDepartmentId == id,
            cancellationToken);

        if (linkedUsersCount > 0 || linkedDocumentsCount > 0)
        {
            var reasons = new List<string>();
            if (linkedUsersCount > 0) reasons.Add($"{linkedUsersCount} əməkdaş");
            if (linkedDocumentsCount > 0) reasons.Add($"{linkedDocumentsCount} sənəd");

            return Conflict(new ApiErrorResponse
            {
                StatusCode = 409,
                Message = $"\"{dept.Code} — {dept.Name}\" bölməsi silinə bilməz, çünki bu bölməyə bağlı {string.Join(" və ", reasons)} mövcuddur. Əvvəlcə əlaqəli qeydləri başqa bölməyə köçürün."
            });
        }

        _db.Departments.Remove(dept);
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new ApiErrorResponse
            {
                StatusCode = 409,
                Message = $"\"{dept.Code} — {dept.Name}\" bölməsi başqa qeydlərlə əlaqəli olduğu üçün silinə bilmədi."
            });
        }

        return Ok(new { message = $"\"{dept.Code} — {dept.Name}\" struktur bölməsi uğurla silindi." });
    }

    // ==================== DATABASE BACKUP EXPORT (ADMIN ONLY) ====================

    /// <summary>
    /// Admin üçün verilənlər bazasının JSON və ya SQL ehtiyat nüsxə ixracı.
    /// </summary>
    [HttpGet("api/admin/backup/export")]
    [Authorize(Policy = Permissions.ManageSystem)]
    public async Task<IActionResult> ExportBackup(
        [FromQuery] string format = "json",
        CancellationToken cancellationToken = default)
    {
        var timestamp = DateTime.UtcNow.ToString("yyyyMMdd_HHmmss");

        var departments = await _db.Departments.AsNoTracking().OrderBy(d => d.Id).ToListAsync(cancellationToken);
        var roles = await _db.Roles.AsNoTracking().OrderBy(r => r.Id).ToListAsync(cancellationToken);
        var rolePermissions = await _db.RolePermissions.AsNoTracking().OrderBy(rp => rp.Id).ToListAsync(cancellationToken);
        var users = await _db.Users.AsNoTracking().OrderBy(u => u.Id).Select(u => new
        {
            u.Id,
            u.FirstName,
            u.LastName,
            u.FatherName,
            u.Email,
            u.Position,
            u.PhoneNumber,
            u.RoleId,
            u.DepartmentId,
            u.IsActive,
            u.CreatedAt,
            u.LastLoginAt
        }).ToListAsync(cancellationToken);

        var documents = await _db.Documents.AsNoTracking().OrderBy(d => d.Id).ToListAsync(cancellationToken);
        var versions = await _db.DocumentVersions.AsNoTracking().OrderBy(v => v.Id).ToListAsync(cancellationToken);
        var approvalSteps = await _db.DocumentApprovalSteps.AsNoTracking().OrderBy(s => s.Id).ToListAsync(cancellationToken);
        var tasks = await _db.DocumentTasks.AsNoTracking().OrderBy(t => t.Id).ToListAsync(cancellationToken);
        var attachments = await _db.DocumentAttachments.AsNoTracking().OrderBy(a => a.Id).ToListAsync(cancellationToken);
        var auditLogs = await _db.AuditLogs.AsNoTracking().OrderBy(a => a.Id).ToListAsync(cancellationToken);
        var settings = await _db.SystemSettings.AsNoTracking().ToListAsync(cancellationToken);

        if (string.Equals(format, "sql", StringComparison.OrdinalIgnoreCase))
        {
            var sb = new StringBuilder();
            sb.AppendLine($"-- DGK ESD Database Logical Backup ({DateTime.UtcNow:O})");
            sb.AppendLine($"-- Departments: {departments.Count}, Users: {users.Count}, Documents: {documents.Count}, AuditLogs: {auditLogs.Count}");
            sb.AppendLine("SET NAMES utf8mb4;");
            sb.AppendLine();

            foreach (var d in departments)
            {
                sb.AppendLine($"INSERT IGNORE INTO departments (Id, Code, Name, Description, IsActive, CreatedAt) VALUES ({d.Id}, {SqlStr(d.Code)}, {SqlStr(d.Name)}, {SqlStr(d.Description)}, {(d.IsActive ? 1 : 0)}, {SqlDate(d.CreatedAt)});");
            }
            sb.AppendLine();

            foreach (var doc in documents)
            {
                sb.AppendLine($"INSERT IGNORE INTO documents (Id, RegistrationNumber, RegistrationDate, Title, Content, DocumentType, Direction, Status, Priority, SenderDepartmentId, ReceiverDepartmentId, CreatedByUserId, BarcodeValue, QrCodeValue, CurrentVersion, IsArchived, SecurityRestricted, CreatedAt, UpdatedAt) VALUES ({doc.Id}, {SqlStr(doc.RegistrationNumber)}, {SqlDate(doc.RegistrationDate)}, {SqlStr(doc.Title)}, {SqlStr(doc.Content)}, {SqlStr(doc.DocumentType)}, {SqlStr(doc.Direction)}, {SqlStr(doc.Status)}, {SqlStr(doc.Priority)}, {doc.SenderDepartmentId}, {doc.ReceiverDepartmentId}, {doc.CreatedByUserId}, {SqlStr(doc.BarcodeValue)}, {SqlStr(doc.QrCodeValue)}, {doc.CurrentVersion}, {(doc.IsArchived ? 1 : 0)}, {(doc.SecurityRestricted ? 1 : 0)}, {SqlDate(doc.CreatedAt)}, {SqlDate(doc.UpdatedAt)});");
            }

            var bytes = Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "application/sql", $"dgk_esd_backup_{timestamp}.sql");
        }

        var snapshot = new
        {
            exportedAtUtc = DateTime.UtcNow,
            system = "DGK Elektron Sənəd Dövrüyyəsi (ESD)",
            counts = new
            {
                departments = departments.Count,
                roles = roles.Count,
                users = users.Count,
                documents = documents.Count,
                versions = versions.Count,
                approvalSteps = approvalSteps.Count,
                tasks = tasks.Count,
                attachments = attachments.Count,
                auditLogs = auditLogs.Count
            },
            data = new
            {
                departments,
                roles,
                rolePermissions,
                users,
                documents,
                versions,
                approvalSteps,
                tasks,
                attachments,
                auditLogs,
                systemSettings = settings
            }
        };

        var json = JsonSerializer.Serialize(snapshot, new JsonSerializerOptions { WriteIndented = true });
        return File(Encoding.UTF8.GetBytes(json), "application/json", $"dgk_esd_backup_{timestamp}.json");
    }

    private async Task UpsertSettingAsync(string key, string value, string description, DateTime now, CancellationToken ct)
    {
        var existing = await _db.SystemSettings.FirstOrDefaultAsync(s => s.Key == key, ct);
        if (existing is null)
        {
            _db.SystemSettings.Add(new SystemSetting
            {
                Key = key,
                Value = value,
                Description = description,
                UpdatedAt = now
            });
        }
        else
        {
            existing.Value = value;
            existing.Description = description;
            existing.UpdatedAt = now;
        }
    }

    private static string SqlStr(string? value) =>
        value is null ? "NULL" : $"'{value.Replace("'", "''")}'";

    private static string SqlDate(DateTime dt) => $"'{dt:yyyy-MM-dd HH:mm:ss}'";
}

using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using DgkEsd.Api.Validators;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public class AuthService : IAuthService
{
    private const string DefaultRegistrationRole = "İcraçı";
    private const string RequiredEmailDomain = "@customs.gov.az";

    private readonly AppDbContext _db;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly ILogger<AuthService> _logger;

    public AuthService(AppDbContext db, IJwtTokenService jwtTokenService, ILogger<AuthService> logger)
    {
        _db = db;
        _jwtTokenService = jwtTokenService;
        _logger = logger;
    }

    public async Task<ServiceResult<AuthResponse>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
        var passwordErrors = PasswordPolicyValidator.Validate(request.Password);
        if (passwordErrors.Count > 0)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status400BadRequest,
                ErrorMessage: "Şifrə təhlükəsizlik tələblərinə cavab vermir.",
                Errors: passwordErrors
            );
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        if (!normalizedEmail.EndsWith(RequiredEmailDomain, StringComparison.OrdinalIgnoreCase) ||
            normalizedEmail.Length <= RequiredEmailDomain.Length ||
            normalizedEmail.IndexOf('@') != normalizedEmail.Length - RequiredEmailDomain.Length)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status400BadRequest,
                ErrorMessage: "Qeydiyyat üçün yalnız @customs.gov.az domenli xidməti e-poçt ünvanı qəbul olunur."
            );
        }

        var emailExists = await _db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Email == normalizedEmail, cancellationToken);

        if (emailExists)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status409Conflict,
                ErrorMessage: "Bu e-poçt ünvanı artıq sistemdə qeydiyyatdan keçib. Zəhmət olmasa fərqli e-poçt ünvanı istifadə edin və ya daxil olun."
            );
        }

        var department = await _db.Departments
            .FirstOrDefaultAsync(d => d.Id == request.DepartmentId && d.IsActive, cancellationToken);

        if (department is null)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status400BadRequest,
                ErrorMessage: "Seçilmiş struktur bölməsi mövcud deyil və ya aktiv deyil."
            );
        }

        var defaultRole = await _db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.Name == DefaultRegistrationRole, cancellationToken);

        if (defaultRole is null)
        {
            _logger.LogError("Default role '{RoleName}' not found in database.", DefaultRegistrationRole);
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status500InternalServerError,
                ErrorMessage: "Sistem rolları konfiqurasiya edilməyib. Administratorla əlaqə saxlayın."
            );
        }

        var user = new User
        {
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim(),
            FatherName = string.IsNullOrWhiteSpace(request.FatherName) ? null : request.FatherName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password, workFactor: 11),
            Position = string.IsNullOrWhiteSpace(request.Position) ? null : request.Position.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            RoleId = defaultRole.Id,
            Role = defaultRole,
            DepartmentId = department.Id,
            Department = department,
            IsActive = true,
            CreatedAt = DateTime.UtcNow,
            LastLoginAt = null
        };

        _db.Users.Add(user);

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Duplicate registration conflict for email {Email}", normalizedEmail);
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status409Conflict,
                ErrorMessage: "Bu e-poçt ünvanı artıq sistemdə qeydiyyatdan keçib."
            );
        }

        var (token, expiresAt) = _jwtTokenService.GenerateToken(user);

        return new ServiceResult<AuthResponse>(
            IsSuccess: true,
            StatusCode: StatusCodes.Status201Created,
            Data: new AuthResponse
            {
                AccessToken = token,
                ExpiresAt = expiresAt,
                User = MapToProfile(user)
            }
        );
    }

    public async Task<ServiceResult<AuthResponse>> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        var user = await _db.Users
            .Include(u => u.Role).ThenInclude(r => r.RolePermissions)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Email == normalizedEmail, cancellationToken);

        if (user is null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status401Unauthorized,
                ErrorMessage: "E-poçt ünvanı və ya şifrə yanlışdır."
            );
        }

        if (!user.IsActive)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status403Forbidden,
                ErrorMessage: "Hesabınız deaktiv edilib. Zəhmət olmasa sistem administratoru ilə əlaqə saxlayın."
            );
        }

        user.LastLoginAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        var (token, expiresAt) = _jwtTokenService.GenerateToken(user);

        return new ServiceResult<AuthResponse>(
            IsSuccess: true,
            StatusCode: StatusCodes.Status200OK,
            Data: new AuthResponse
            {
                AccessToken = token,
                ExpiresAt = expiresAt,
                User = MapToProfile(user)
            }
        );
    }

    public async Task<ServiceResult<UserProfileDto>> GetCurrentUserAsync(int userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role).ThenInclude(r => r.RolePermissions)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
        {
            return new ServiceResult<UserProfileDto>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status404NotFound,
                ErrorMessage: "İstifadəçi tapılmadı."
            );
        }

        return new ServiceResult<UserProfileDto>(
            IsSuccess: true,
            StatusCode: StatusCodes.Status200OK,
            Data: MapToProfile(user)
        );
    }

    public async Task<ServiceResult<AuthResponse>> RefreshTokenAsync(int userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role).ThenInclude(r => r.RolePermissions)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status404NotFound,
                ErrorMessage: "İstifadəçi tapılmadı."
            );
        }

        if (!user.IsActive)
        {
            return new ServiceResult<AuthResponse>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status403Forbidden,
                ErrorMessage: "Hesabınız deaktiv edilib. Zəhmət olmasa sistem administratoru ilə əlaqə saxlayın."
            );
        }

        var (token, expiresAt) = _jwtTokenService.GenerateToken(user);

        return new ServiceResult<AuthResponse>(
            IsSuccess: true,
            StatusCode: StatusCodes.Status200OK,
            Data: new AuthResponse
            {
                AccessToken = token,
                ExpiresAt = expiresAt,
                User = MapToProfile(user)
            }
        );
    }

    private static UserProfileDto MapToProfile(User user)
    {
        var isAdminRole = string.Equals(user.Role.Name, "Admin", StringComparison.OrdinalIgnoreCase);

        IReadOnlyList<string> effectivePermissions = isAdminRole
            ? Permissions.All
            : user.Role.RolePermissions != null && user.Role.RolePermissions.Count > 0
                ? user.Role.RolePermissions.Select(rp => rp.Permission).Distinct(StringComparer.OrdinalIgnoreCase).ToList()
                : (Permissions.DefaultRolePermissions.TryGetValue(user.Role.Name, out var defaults)
                    ? defaults
                    : new[] { Permissions.Read });

        return new UserProfileDto
        {
            Id = user.Id,
            FirstName = user.FirstName,
            LastName = user.LastName,
            FatherName = user.FatherName,
            FullName = user.FullName,
            Email = user.Email,
            Position = user.Position,
            PhoneNumber = user.PhoneNumber,
            Role = user.Role.Name,
            RoleDisplayName = user.Role.DisplayName,
            DepartmentId = user.DepartmentId,
            DepartmentCode = user.Department.Code,
            DepartmentName = user.Department.Name,
            IsActive = user.IsActive,
            CreatedAt = user.CreatedAt,
            LastLoginAt = user.LastLoginAt,
            Permissions = effectivePermissions
        };
    }
}

using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using Microsoft.IdentityModel.Tokens;

namespace DgkEsd.Api.Services;

public class JwtTokenService : IJwtTokenService
{
    private readonly IConfiguration _configuration;

    public JwtTokenService(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public (string Token, DateTime ExpiresAt) GenerateToken(User user)
    {
        var key = _configuration["Jwt:Key"]
            ?? throw new InvalidOperationException("Jwt:Key konfiqurasiyası təyin edilməyib.");
        var issuer = _configuration["Jwt:Issuer"] ?? "DgkEsd.Api";
        var audience = _configuration["Jwt:Audience"] ?? "DgkEsd.Client";
        var expiresInMinutes = _configuration.GetValue("Jwt:ExpiresInMinutes", 480);

        var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key));
        var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);
        var expiresAt = DateTime.UtcNow.AddMinutes(expiresInMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Name, user.FullName),
            new(ClaimTypes.Role, user.Role.Name),
            new("role", user.Role.Name),
            new("roleDisplayName", user.Role.DisplayName),
            new("departmentId", user.DepartmentId.ToString()),
            new("departmentCode", user.Department.Code),
            new("departmentName", user.Department.Name),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var isAdminRole = string.Equals(user.Role.Name, "Admin", StringComparison.OrdinalIgnoreCase);

        var rolePermissions = isAdminRole
            ? Permissions.All.ToList()
            : user.Role.RolePermissions?.Select(rp => rp.Permission).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        if (rolePermissions == null || rolePermissions.Count == 0)
        {
            rolePermissions = Permissions.DefaultRolePermissions.TryGetValue(user.Role.Name, out var defaults)
                ? defaults.ToList()
                : new List<string> { Permissions.Read };
        }

        foreach (var permission in rolePermissions)
        {
            claims.Add(new Claim(Permissions.ClaimType, permission));
        }

        var tokenDescriptor = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expiresAt,
            signingCredentials: credentials
        );

        var tokenString = new JwtSecurityTokenHandler().WriteToken(tokenDescriptor);
        return (tokenString, expiresAt);
    }
}

using DgkEsd.Api.Models;

namespace DgkEsd.Api.Services;

public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAt) GenerateToken(User user);
}

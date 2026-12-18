using DgkEsd.Api.DTOs;

namespace DgkEsd.Api.Services;

public sealed record ServiceResult<T>(
    bool IsSuccess,
    int StatusCode,
    T? Data = default,
    string? ErrorMessage = null,
    IReadOnlyList<string>? Errors = null
);

public interface IAuthService
{
    Task<ServiceResult<AuthResponse>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default);
    Task<ServiceResult<AuthResponse>> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default);
    Task<ServiceResult<UserProfileDto>> GetCurrentUserAsync(int userId, CancellationToken cancellationToken = default);
    Task<ServiceResult<AuthResponse>> RefreshTokenAsync(int userId, CancellationToken cancellationToken = default);
}

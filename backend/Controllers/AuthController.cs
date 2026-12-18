using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Services;
using DgkEsd.Api.Validators;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;

    public AuthController(IAuthService authService)
    {
        _authService = authService;
    }

    /// <summary>
    /// Yeni istifadəçi qeydiyyatı (unikal e-poçt və güclü şifrə siyasəti ilə).
    /// </summary>
    [HttpPost("register")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken cancellationToken)
    {
        var result = await _authService.RegisterAsync(request, cancellationToken);

        if (!result.IsSuccess)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Qeydiyyat zamanı xəta baş verdi.",
                Errors = result.Errors
            });
        }

        return StatusCode(StatusCodes.Status201Created, result.Data);
    }

    /// <summary>
    /// Sistemə giriş və JWT token verilməsi.
    /// </summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var result = await _authService.LoginAsync(request, cancellationToken);

        if (!result.IsSuccess)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Giriş zamanı xəta baş verdi."
            });
        }

        return Ok(result.Data);
    }

    /// <summary>
    /// Cari autentifikasiya olunmuş istifadəçinin profil məlumatları.
    /// </summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(userIdClaim, out var userId))
        {
            return Unauthorized(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status401Unauthorized,
                Message = "Etibarsız autentifikasiya tokeni."
            });
        }

        var result = await _authService.GetCurrentUserAsync(userId, cancellationToken);

        if (!result.IsSuccess)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "İstifadəçi tapılmadı."
            });
        }

        return Ok(result.Data);
    }

    /// <summary>
    /// Bazadakı aktual rol və icazə claim-ləri ilə yeni JWT token qaytarır.
    /// </summary>
    [HttpPost("refresh")]
    [Authorize]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Refresh(CancellationToken cancellationToken)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!int.TryParse(userIdClaim, out var userId))
        {
            return Unauthorized(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status401Unauthorized,
                Message = "Etibarsız autentifikasiya tokeni."
            });
        }

        var result = await _authService.RefreshTokenAsync(userId, cancellationToken);
        if (!result.IsSuccess)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Sessiya yenilənə bilmədi."
            });
        }

        return Ok(result.Data);
    }

    /// <summary>
    /// Aktiv şifrə təhlükəsizliyi siyasətini qaytarır.
    /// </summary>
    [HttpGet("password-policy")]
    [AllowAnonymous]
    public IActionResult GetPasswordPolicy()
    {
        return Ok(new
        {
            minimumLength = PasswordPolicyValidator.MinimumLength,
            requireUppercase = true,
            requireLowercase = true,
            requireDigit = true,
            requireSpecialCharacter = true
        });
    }
}

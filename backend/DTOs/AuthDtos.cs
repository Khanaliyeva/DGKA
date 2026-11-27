using System.ComponentModel.DataAnnotations;
using DgkEsd.Api.Validators;

namespace DgkEsd.Api.DTOs;

public class RegisterRequest
{
    [Required(ErrorMessage = "Ad daxil edilməlidir.")]
    [MaxLength(100, ErrorMessage = "Ad 100 simvoldan uzun ola bilməz.")]
    public string FirstName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Soyad daxil edilməlidir.")]
    [MaxLength(100, ErrorMessage = "Soyad 100 simvoldan uzun ola bilməz.")]
    public string LastName { get; set; } = string.Empty;

    [MaxLength(100, ErrorMessage = "Ata adı 100 simvoldan uzun ola bilməz.")]
    public string? FatherName { get; set; }

    [Required(ErrorMessage = "E-poçt ünvanı daxil edilməlidir.")]
    [EmailAddress(ErrorMessage = "Düzgün e-poçt ünvanı daxil edin.")]
    [MaxLength(255)]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Şifrə daxil edilməlidir.")]
    [StrongPassword]
    public string Password { get; set; } = string.Empty;

    [Required(ErrorMessage = "Şifrənin təkrarı daxil edilməlidir.")]
    [Compare(nameof(Password), ErrorMessage = "Şifrələr uyğun gəlmir.")]
    public string ConfirmPassword { get; set; } = string.Empty;

    [MaxLength(150)]
    public string? Position { get; set; }

    [MaxLength(30)]
    public string? PhoneNumber { get; set; }

    [Range(1, int.MaxValue, ErrorMessage = "Struktur bölməsi seçilməlidir.")]
    public int DepartmentId { get; set; }
}

public class LoginRequest
{
    [Required(ErrorMessage = "E-poçt ünvanı daxil edilməlidir.")]
    [EmailAddress(ErrorMessage = "Düzgün e-poçt ünvanı daxil edin.")]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Şifrə daxil edilməlidir.")]
    public string Password { get; set; } = string.Empty;
}

public class AuthResponse
{
    public string AccessToken { get; set; } = string.Empty;
    public string TokenType { get; set; } = "Bearer";
    public DateTime ExpiresAt { get; set; }
    public UserProfileDto User { get; set; } = null!;
}

public class UserProfileDto
{
    public int Id { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? FatherName { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Position { get; set; }
    public string? PhoneNumber { get; set; }
    public string Role { get; set; } = string.Empty;
    public string RoleDisplayName { get; set; } = string.Empty;
    public int DepartmentId { get; set; }
    public string DepartmentCode { get; set; } = string.Empty;
    public string DepartmentName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public IReadOnlyList<string> Permissions { get; set; } = Array.Empty<string>();
}

public class ApiErrorResponse
{
    public int StatusCode { get; set; }
    public string Message { get; set; } = string.Empty;
    public IReadOnlyList<string>? Errors { get; set; }
}

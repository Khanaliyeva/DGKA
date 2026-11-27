using System.ComponentModel.DataAnnotations;

namespace DgkEsd.Api.Validators;

/// <summary>
/// Güclü şifrə siyasəti (Password Policy):
/// - Minimum 8 simvol
/// - Ən azı 1 böyük hərf (A-Z)
/// - Ən azı 1 kiçik hərf (a-z)
/// - Ən azı 1 rəqəm (0-9)
/// - Ən azı 1 xüsusi simvol (!@#$%^&* və s.)
/// </summary>
public static class PasswordPolicyValidator
{
    public const int MinimumLength = 8;

    public static IReadOnlyList<string> Validate(string? password)
    {
        var errors = new List<string>();

        if (string.IsNullOrEmpty(password))
        {
            errors.Add("Şifrə daxil edilməlidir.");
            return errors;
        }

        if (password.Length < MinimumLength)
        {
            errors.Add($"Şifrə ən azı {MinimumLength} simvoldan ibarət olmalıdır.");
        }

        if (!password.Any(char.IsUpper))
        {
            errors.Add("Şifrədə ən azı 1 böyük hərf (A-Z) olmalıdır.");
        }

        if (!password.Any(char.IsLower))
        {
            errors.Add("Şifrədə ən azı 1 kiçik hərf (a-z) olmalıdır.");
        }

        if (!password.Any(char.IsDigit))
        {
            errors.Add("Şifrədə ən azı 1 rəqəm (0-9) olmalıdır.");
        }

        if (!password.Any(c => !char.IsLetterOrDigit(c)))
        {
            errors.Add("Şifrədə ən azı 1 xüsusi simvol (!@#$%^&* və s.) olmalıdır.");
        }

        return errors;
    }

    public static bool IsValid(string? password) => Validate(password).Count == 0;
}

[AttributeUsage(AttributeTargets.Property | AttributeTargets.Field)]
public sealed class StrongPasswordAttribute : ValidationAttribute
{
    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        var password = value as string;
        var errors = PasswordPolicyValidator.Validate(password);

        if (errors.Count == 0)
        {
            return ValidationResult.Success;
        }

        return new ValidationResult(string.Join(" ", errors));
    }
}

using System.Security.Cryptography;
using System.Text;
using DgkEsd.Api.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace DgkEsd.Api.Security;

/// <summary>
/// Xarici sistemlər (ERP, HR, Dövlət portalları) üçün X-API-Key əsaslı doğrulama atributu.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class ApiKeyAuthAttribute : Attribute, IAsyncActionFilter
{
    public const string HeaderName = "X-API-Key";
    public const string SourceItemKey = "IntegrationSource";

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (!context.HttpContext.Request.Headers.TryGetValue(HeaderName, out var extractedKey) ||
            string.IsNullOrWhiteSpace(extractedKey))
        {
            context.Result = new UnauthorizedObjectResult(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status401Unauthorized,
                Message = $"İnteqrasiya açarı ({HeaderName} başlığı) təqdim edilməyib."
            });
            return;
        }

        var configuration = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
        var configuredKeys = configuration.GetSection("Integrations:ApiKeys").Get<Dictionary<string, string>>()
            ?? new Dictionary<string, string>();

        var providedBytes = Encoding.UTF8.GetBytes(extractedKey.ToString().Trim());
        string? matchedSource = null;

        foreach (var kvp in configuredKeys)
        {
            if (string.IsNullOrWhiteSpace(kvp.Value)) continue;
            var expectedBytes = Encoding.UTF8.GetBytes(kvp.Value.Trim());
            if (providedBytes.Length == expectedBytes.Length &&
                CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
            {
                matchedSource = kvp.Key;
                break;
            }
        }

        if (matchedSource is null)
        {
            context.Result = new ObjectResult(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status403Forbidden,
                Message = "Təqdim edilən API açarı etibarsızdır."
            })
            {
                StatusCode = StatusCodes.Status403Forbidden
            };
            return;
        }

        context.HttpContext.Items[SourceItemKey] = matchedSource;
        await next();
    }
}

using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Controllers;

/// <summary>
/// Xarici sistemlər (ERP, HR, Dövlət portalları) üçün API-Key əsaslı inteqrasiya webhook-ları.
/// </summary>
[ApiController]
[Route("api/integrations")]
[AllowAnonymous]
[ApiKeyAuth]
public class IntegrationsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IDocumentService _documentService;
    private readonly INotificationService _notificationService;
    private readonly ILogger<IntegrationsController> _logger;

    public IntegrationsController(
        AppDbContext db,
        IDocumentService documentService,
        INotificationService notificationService,
        ILogger<IntegrationsController> logger)
    {
        _db = db;
        _documentService = documentService;
        _notificationService = notificationService;
        _logger = logger;
    }

    /// <summary>
    /// Xarici sistem açarının yoxlanılması və əlaqə testi.
    /// </summary>
    [HttpGet("status")]
    public IActionResult Status()
    {
        var source = HttpContext.Items[ApiKeyAuthAttribute.SourceItemKey]?.ToString() ?? "UNKNOWN";
        return Ok(new
        {
            status = "Connected",
            sourceSystem = source,
            serverTimeUtc = DateTime.UtcNow
        });
    }

    /// <summary>
    /// Xarici sistemlərdən (ERP, HR, Dövlət portalları) daxil olan sənədi avtomatik ESD reyestrinə qəbul edir.
    /// </summary>
    [HttpPost("external-documents")]
    [ProducesResponseType(typeof(ExternalDocumentIngestResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> IngestExternalDocument(
        [FromBody] ExternalDocumentIngestRequest request,
        CancellationToken cancellationToken)
    {
        var sourceSystem = HttpContext.Items[ApiKeyAuthAttribute.SourceItemKey]?.ToString() ?? "EXTERNAL";

        // Resolve Kargüzar department & system/karguzar user for registration
        var karguzarDept = await _db.Departments
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.Code == "DGK-KG" && d.IsActive, cancellationToken)
            ?? await _db.Departments.AsNoTracking().FirstOrDefaultAsync(d => d.IsActive, cancellationToken);

        var targetDept = !string.IsNullOrWhiteSpace(request.TargetDepartmentCode)
            ? await _db.Departments.AsNoTracking()
                .FirstOrDefaultAsync(d => d.Code == request.TargetDepartmentCode.Trim().ToUpper() && d.IsActive, cancellationToken)
            : null;
        targetDept ??= karguzarDept;

        if (karguzarDept is null || targetDept is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new ApiErrorResponse
            {
                StatusCode = 500,
                Message = "Aktiv DGK struktur bölməsi tapılmadı."
            });
        }

        var systemActor = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u => u.IsActive && u.Role.Name == "Kargüzar", cancellationToken)
            ?? await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.IsActive, cancellationToken);

        if (systemActor is null)
        {
            return StatusCode(StatusCodes.Status500InternalServerError, new ApiErrorResponse
            {
                StatusCode = 500,
                Message = "Qeydiyyat üçün aktiv istifadəçi tapılmadı."
            });
        }

        var docType = DocumentConstants.DocumentTypes.Contains(request.DocumentType?.Trim())
            ? request.DocumentType!.Trim()
            : "Məktub";

        var priority = DocumentConstants.Priorities.Contains(request.Priority?.Trim())
            ? request.Priority!.Trim()
            : "Adi";

        var createRequest = new CreateDocumentRequest
        {
            Title = request.Title.Trim(),
            Description = $"Xarici inteqrasiya: {sourceSystem} | İstinad №: {request.ExternalReferenceNumber.Trim()}",
            Content = request.Content.Trim(),
            DocumentType = docType,
            Direction = "Daxil olan",
            Category = string.IsNullOrWhiteSpace(request.Category) ? $"İnteqrasiya ({sourceSystem})" : request.Category.Trim(),
            NomenclatureCode = string.IsNullOrWhiteSpace(request.NomenclatureCode) ? "07-08" : request.NomenclatureCode.Trim(),
            Status = "İcrada",
            Priority = priority,
            RegistrationDate = request.ExternalDate ?? DateTime.UtcNow,
            SenderDepartmentId = karguzarDept.Id,
            ReceiverDepartmentId = targetDept.Id,
            ExternalSender = $"{request.ExternalSender.Trim()} [{sourceSystem} • {request.ExternalReferenceNumber.Trim()}]",
            AssignedToUserId = systemActor.Id
        };

        var result = await _documentService.CreateAsync(
            createRequest,
            systemActor.Id,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        if (!result.IsSuccess || result.Data is null)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Xarici sənəd qəbul edilə bilmədi."
            });
        }

        // Write dedicated ExternalIngested audit log
        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = result.Data.Id,
            UserId = systemActor.Id,
            Action = DocumentConstants.AuditActions.ExternalIngested,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.ExternalIngested),
            VersionNumber = 1,
            NewStatus = result.Data.Status,
            Details = $"Xarici sistem ({sourceSystem}) tərəfindən göndərildi. Xarici istinad №: {request.ExternalReferenceNumber}.",
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            CreatedAt = DateTime.UtcNow
        });
        await _db.SaveChangesAsync(cancellationToken);

        await _notificationService.NotifyUserAsync(
            userId: systemActor.Id,
            title: $"Xarici sistemdən yeni sənəd ({sourceSystem})",
            message: $"{result.Data.RegistrationNumber}: \"{result.Data.Title}\" avtomatik qeydiyyata alındı.",
            type: "Document",
            documentId: result.Data.Id,
            actionUrl: $"/documents/{result.Data.Id}",
            cancellationToken: cancellationToken);

        _logger.LogInformation(
            "External document ingested from {Source}: {RegNumber} (Ref: {ExternalRef})",
            sourceSystem,
            result.Data.RegistrationNumber,
            request.ExternalReferenceNumber);

        return StatusCode(StatusCodes.Status201Created, new ExternalDocumentIngestResponse
        {
            DocumentId = result.Data.Id,
            RegistrationNumber = result.Data.RegistrationNumber,
            BarcodeValue = result.Data.BarcodeValue,
            QrCodeValue = result.Data.QrCodeValue,
            SourceSystem = sourceSystem,
            ReceivedAt = DateTime.UtcNow
        });
    }
}

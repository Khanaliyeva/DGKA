using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DocumentsController : ControllerBase
{
    private readonly IDocumentService _documentService;
    private readonly IPdfExportService _pdfExportService;

    public DocumentsController(IDocumentService documentService, IPdfExportService pdfExportService)
    {
        _documentService = documentService;
        _pdfExportService = pdfExportService;
    }

    /// <summary>
    /// Sənəd növləri, istiqamətlər, statuslar, nomenklatura kodları, bölmələr və istifadəçilər.
    /// </summary>
    [HttpGet("metadata")]
    [ProducesResponseType(typeof(DocumentMetadataDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DocumentMetadataDto>> GetMetadata(CancellationToken cancellationToken)
    {
        var metadata = await _documentService.GetMetadataAsync(cancellationToken);
        return Ok(metadata);
    }

    /// <summary>
    /// Sənədlərin axtarışı və çoxparametrli filtrlənməsi.
    /// </summary>
    [HttpGet]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(PagedResultDto<DocumentListItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResultDto<DocumentListItemDto>>> GetAll(
        [FromQuery] DocumentFilterQuery filter,
        CancellationToken cancellationToken)
    {
        var result = await _documentService.GetPagedAsync(filter, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Sənədin tam məlumatlarını, QR/barkod dəyərini, versiyalarını və audit jurnalını qaytarır (baxış auditə yazılır).
    /// </summary>
    [HttpGet("{id:int}")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(DocumentDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(
        int id,
        [FromQuery] bool recordView = true,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _documentService.GetByIdAsync(id, userId, GetClientIp(), recordView, cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Yeni sənəd yaradır, avtomatik DGK-YYYY-NNNNN nömrəsi, QR/barkod, v1 versiya və audit qeydi generasiya edir.
    /// </summary>
    [HttpPost]
    [Authorize(Policy = Permissions.Create)]
    [ProducesResponseType(typeof(DocumentDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create(
        [FromBody] CreateDocumentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _documentService.CreateAsync(request, userId, GetClientIp(), cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Mövcud sənədi redaktə edir, yeni versiya yaradır və audit jurnalına qeyd yazır.
    /// </summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = Permissions.Edit)]
    [ProducesResponseType(typeof(DocumentDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(
        int id,
        [FromBody] UpdateDocumentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _documentService.UpdateAsync(id, request, userId, GetClientIp(), cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Sənədin statusunu dəyişir, yeni versiya yaradır və StatusChanged audit qeydi yazır.
    /// </summary>
    [HttpPatch("{id:int}/status")]
    [Authorize(Policy = Permissions.Edit)]
    [ProducesResponseType(typeof(DocumentDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStatus(
        int id,
        [FromBody] UpdateDocumentStatusRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _documentService.UpdateStatusAsync(id, request, userId, GetClientIp(), cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Sənədi silir (yalnız Delete icazəsi olan istifadəçilər).
    /// </summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = Permissions.Delete)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _documentService.DeleteAsync(id, userId, cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Sənədin məlumatlarını, başlığını, rəsmi məzmununu və əlavə fayllarını ardıcıl birləşdirən PDF qaytarır.
    /// Həm autentifikasiya olunmuş istifadəçilər (JWT), həm də QR kodun imzalı HMAC tokeni (?token=...) ilə əlçatandır.
    /// </summary>
    [HttpGet("{id:int}/qr-pdf")]
    [AllowAnonymous]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    [Produces("application/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetQrPdf(
        int id,
        [FromQuery] string? token = null,
        [FromQuery] bool download = false,
        CancellationToken cancellationToken = default)
    {
        int auditUserId;
        bool openedViaQr;

        if (!string.IsNullOrWhiteSpace(token))
        {
            var tokenValidation = _pdfExportService.ValidateQrToken(token, id);
            if (!tokenValidation.IsValid)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status403Forbidden,
                    Message = tokenValidation.ErrorMessage ?? "QR doğrulama tokeni etibarsızdır."
                });
            }

            auditUserId = TryGetCurrentUserId(out var authedId) ? authedId : tokenValidation.IssuedByUserId;
            openedViaQr = true;
        }
        else if (User.Identity?.IsAuthenticated == true && TryGetCurrentUserId(out var currentUserId))
        {
            var hasReadPermission =
                User.IsInRole("Admin") ||
                User.Claims.Any(c =>
                    string.Equals(c.Type, "permission", StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(c.Value, Permissions.Read, StringComparison.OrdinalIgnoreCase));

            if (!hasReadPermission)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new ApiErrorResponse
                {
                    StatusCode = StatusCodes.Status403Forbidden,
                    Message = "Bu sənədin PDF çıxarışına baxmaq üçün icazəniz yoxdur."
                });
            }

            auditUserId = currentUserId;
            openedViaQr = false;
        }
        else
        {
            return Unauthorized(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status401Unauthorized,
                Message = "PDF sənədinə baxmaq üçün sistemə daxil olun və ya etibarlı QR doğrulama linkindən istifadə edin."
            });
        }

        var result = await _pdfExportService.GenerateDocumentPdfAsync(
            id,
            auditUserId,
            openedViaQr,
            download,
            GetClientIp(),
            cancellationToken);

        if (!result.IsSuccess || result.Data is null)
        {
            return ToActionResult(result);
        }

        var dispositionType = download ? "attachment" : "inline";
        Response.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0";
        Response.Headers["Pragma"] = "no-cache";
        Response.Headers["Expires"] = "0";
        Response.Headers["Vary"] = "Authorization";
        Response.Headers["Content-Disposition"] = $"{dispositionType}; filename=\"{result.Data.FileName}\"";
        return File(result.Data.PdfBytes, "application/pdf");
    }

    /// <summary>
    /// Sənədin bütün versiya tarixçəsi.
    /// </summary>
    [HttpGet("{id:int}/versions")]
    [ProducesResponseType(typeof(IReadOnlyList<DocumentVersionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetVersions(int id, CancellationToken cancellationToken)
    {
        var result = await _documentService.GetVersionsAsync(id, cancellationToken);
        return ToActionResult(result);
    }

    /// <summary>
    /// Sənəd üzrə bütün audit qeydləri.
    /// </summary>
    [HttpGet("{id:int}/audit-logs")]
    [ProducesResponseType(typeof(IReadOnlyList<AuditLogDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAuditLogs(int id, CancellationToken cancellationToken)
    {
        var result = await _documentService.GetDocumentAuditLogsAsync(id, cancellationToken);
        return ToActionResult(result);
    }

    private bool TryGetCurrentUserId(out int userId)
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return int.TryParse(claim, out userId);
    }

    private string? GetClientIp() => HttpContext.Connection.RemoteIpAddress?.ToString();

    private IActionResult ToActionResult<T>(ServiceResult<T> result)
    {
        if (!result.IsSuccess)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Əməliyyat zamanı xəta baş verdi.",
                Errors = result.Errors
            });
        }

        return StatusCode(result.StatusCode, result.Data);
    }
}

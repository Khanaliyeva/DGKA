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

    public DocumentsController(IDocumentService documentService)
    {
        _documentService = documentService;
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
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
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

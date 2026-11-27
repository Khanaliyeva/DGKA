using DgkEsd.Api.DTOs;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/audit-logs")]
[Authorize]
public class AuditLogsController : ControllerBase
{
    private readonly IDocumentService _documentService;

    public AuditLogsController(IDocumentService documentService)
    {
        _documentService = documentService;
    }

    /// <summary>
    /// Sistem üzrə ümumi sənəd audit jurnalı (filtrlənə bilən və səhifələnmiş).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResultDto<AuditLogDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResultDto<AuditLogDto>>> GetAll(
        [FromQuery] int? documentId,
        [FromQuery] int? userId,
        [FromQuery] string? action,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var result = await _documentService.GetAuditLogsAsync(
            documentId,
            userId,
            action,
            search,
            page,
            pageSize,
            cancellationToken);

        return Ok(result);
    }
}

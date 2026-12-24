using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/documents/{documentId:int}/attachments")]
[Authorize]
public class AttachmentsController : ControllerBase
{
    private readonly IAttachmentService _attachmentService;

    public AttachmentsController(IAttachmentService attachmentService)
    {
        _attachmentService = attachmentService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<DocumentAttachmentDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(int documentId, CancellationToken cancellationToken)
    {
        var result = await _attachmentService.GetByDocumentAsync(documentId, cancellationToken);
        return ToActionResult(result);
    }

    [HttpPost]
    [Authorize(Policy = Permissions.Create)]
    [RequestSizeLimit(30_000_000)]
    [ProducesResponseType(typeof(DocumentAttachmentDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Upload(
        int documentId,
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _attachmentService.UploadAsync(
            documentId,
            file,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    [HttpGet("{attachmentId:int}/download")]
    public async Task<IActionResult> Download(
        int documentId,
        int attachmentId,
        [FromQuery] bool inline = false,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var isAdmin = User.IsInRole("Admin");
        var result = await _attachmentService.GetForDownloadAsync(documentId, attachmentId, userId, isAdmin, inline, cancellationToken);
        if (!result.IsSuccess || result.Data is null)
        {
            return StatusCode(result.StatusCode, new ApiErrorResponse
            {
                StatusCode = result.StatusCode,
                Message = result.ErrorMessage ?? "Fayl tapılmadı."
            });
        }

        if (inline)
        {
            Response.Headers.ContentDisposition = $"inline; filename=\"{Uri.EscapeDataString(result.Data.OriginalFileName)}\"";
            return PhysicalFile(result.Data.PhysicalPath, result.Data.ContentType);
        }

        return PhysicalFile(result.Data.PhysicalPath, result.Data.ContentType, result.Data.OriginalFileName);
    }

    [HttpDelete("{attachmentId:int}")]
    [Authorize(Policy = Permissions.Delete)]
    public async Task<IActionResult> Delete(
        int documentId,
        int attachmentId,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _attachmentService.DeleteAsync(
            documentId,
            attachmentId,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    private bool TryGetCurrentUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out userId);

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

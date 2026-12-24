using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Authorize]
public class WorkflowController : ControllerBase
{
    private readonly IWorkflowService _workflowService;

    public WorkflowController(IWorkflowService workflowService)
    {
        _workflowService = workflowService;
    }

    /// <summary>
    /// Hazırda cari istifadəçinin (və ya Admin üçün bütün aktiv) razılıq/rəy/imza növbəsində olan sənədlər.
    /// </summary>
    [HttpGet("api/workflow/my-pending")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(IReadOnlyList<PendingApprovalItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PendingApprovalItemDto>>> GetMyPending(
        [FromQuery] bool allActive = false,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        var allowAll = allActive && string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);

        var items = await _workflowService.GetPendingApprovalsAsync(userId, allowAll, cancellationToken);
        return Ok(items);
    }

    [HttpGet("api/documents/{documentId:int}/workflow")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSteps(int documentId, CancellationToken cancellationToken)
    {
        var result = await _workflowService.GetStepsAsync(documentId, cancellationToken);
        return ToActionResult(result);
    }

    [HttpPost("api/documents/{documentId:int}/workflow")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> SetupWorkflow(
        int documentId,
        [FromBody] SetupWorkflowRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _workflowService.SetupWorkflowAsync(
            documentId,
            request,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    /// <summary>
    /// Cari növbədə olan istifadəçinin Razılıq / Rəy / Elektron İmza və ya Geri qaytarma qərarı.
    /// Növbə və səlahiyyət yoxlaması WorkflowService daxilində icra olunur.
    /// </summary>
    [HttpPost("api/documents/{documentId:int}/workflow/steps/{stepId:int}/decision")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> DecideStep(
        int documentId,
        int stepId,
        [FromBody] ApprovalDecisionRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

        var result = await _workflowService.DecideStepAsync(
            documentId,
            stepId,
            request,
            userId,
            role,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    /// <summary>
    /// Cari mərhələdəki istifadəçi, təyin edilmiş icraçı və ya müəllif tərəfindən sənədi başqa əməkdaşa yönləndirir.
    /// </summary>
    [HttpPost("api/documents/{documentId:int}/workflow/forward")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> ForwardDocument(
        int documentId,
        [FromBody] ForwardDocumentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _workflowService.ForwardDocumentAsync(
            documentId,
            request,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    /// <summary>
    /// Cari mərhələdəki istifadəçi, təyin edilmiş icraçı və ya müəllif tərəfindən marşruta yeni mərhələ/iştirakçı əlavə edir.
    /// </summary>
    [HttpPost("api/documents/{documentId:int}/workflow/steps")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> AddWorkflowStep(
        int documentId,
        [FromBody] AddWorkflowStepRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _workflowService.AddWorkflowStepAsync(
            documentId,
            request,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    /// <summary>
    /// Hələ tamamlanmamış marşrut mərhələsinin adını, əməliyyat növünü və məsul əməkdaşını redaktə edir.
    /// </summary>
    [HttpPut("api/documents/{documentId:int}/workflow/steps/{stepId:int}")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateWorkflowStep(
        int documentId,
        int stepId,
        [FromBody] UpdateWorkflowStepRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _workflowService.UpdateWorkflowStepAsync(
            documentId,
            stepId,
            request,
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

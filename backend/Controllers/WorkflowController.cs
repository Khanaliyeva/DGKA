using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/documents/{documentId:int}/workflow")]
[Authorize]
public class WorkflowController : ControllerBase
{
    private readonly IWorkflowService _workflowService;

    public WorkflowController(IWorkflowService workflowService)
    {
        _workflowService = workflowService;
    }

    [HttpGet]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSteps(int documentId, CancellationToken cancellationToken)
    {
        var result = await _workflowService.GetStepsAsync(documentId, cancellationToken);
        return ToActionResult(result);
    }

    [HttpPost]
    [Authorize(Policy = Permissions.Edit)]
    [ProducesResponseType(typeof(IReadOnlyList<ApprovalStepDto>), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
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

    [HttpPost("steps/{stepId:int}/decision")]
    [Authorize(Policy = Permissions.Approve)]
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

    private bool TryGetCurrentUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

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

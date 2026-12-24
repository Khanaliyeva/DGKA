using System.Security.Claims;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Authorize]
public class TasksController : ControllerBase
{
    private readonly ITaskService _taskService;

    public TasksController(ITaskService taskService)
    {
        _taskService = taskService;
    }

    [HttpGet("api/tasks")]
    [ProducesResponseType(typeof(TaskListResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TaskListResponseDto>> GetAll(
        [FromQuery] bool mineOnly = false,
        [FromQuery] int? documentId = null,
        [FromQuery] string? status = null,
        [FromQuery] string? priority = null,
        [FromQuery] bool overdueOnly = false,
        [FromQuery] bool dueSoonOnly = false,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.GetTasksAsync(
            userId,
            mineOnly,
            documentId,
            status,
            priority,
            overdueOnly,
            dueSoonOnly,
            search,
            cancellationToken);

        return Ok(result);
    }

    [HttpGet("api/documents/{documentId:int}/tasks")]
    [ProducesResponseType(typeof(TaskListResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TaskListResponseDto>> GetByDocument(
        int documentId,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.GetTasksAsync(
            userId,
            mineOnly: false,
            documentId: documentId,
            cancellationToken: cancellationToken);

        return Ok(result);
    }

    [HttpPost("api/documents/{documentId:int}/tasks")]
    [Authorize(Policy = Permissions.Approve)]
    [ProducesResponseType(typeof(DocumentTaskDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ApiErrorResponse), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateForDocument(
        int documentId,
        [FromBody] CreateTaskRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var result = await _taskService.CreateTaskAsync(
            documentId,
            request,
            userId,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    [HttpPost("api/tasks/{taskId:int}/accept")]
    [ProducesResponseType(typeof(DocumentTaskDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Accept(int taskId, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        var result = await _taskService.AcceptTaskAsync(
            taskId,
            userId,
            role,
            HttpContext.Connection.RemoteIpAddress?.ToString(),
            cancellationToken);

        return ToActionResult(result);
    }

    [HttpPatch("api/tasks/{taskId:int}/progress")]
    [ProducesResponseType(typeof(DocumentTaskDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateProgress(
        int taskId,
        [FromBody] UpdateTaskProgressRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var role = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        var result = await _taskService.UpdateProgressAsync(
            taskId,
            request,
            userId,
            role,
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

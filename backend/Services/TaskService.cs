using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public interface ITaskService
{
    Task<TaskListResponseDto> GetTasksAsync(
        int currentUserId,
        bool mineOnly = false,
        int? documentId = null,
        string? status = null,
        string? priority = null,
        bool overdueOnly = false,
        bool dueSoonOnly = false,
        string? search = null,
        CancellationToken cancellationToken = default);

    Task<ServiceResult<DocumentTaskDto>> CreateTaskAsync(
        int documentId,
        CreateTaskRequest request,
        int assignedByUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<ServiceResult<DocumentTaskDto>> AcceptTaskAsync(
        int taskId,
        int currentUserId,
        string currentUserRole,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<ServiceResult<DocumentTaskDto>> UpdateProgressAsync(
        int taskId,
        UpdateTaskProgressRequest request,
        int currentUserId,
        string currentUserRole,
        string? ipAddress,
        CancellationToken cancellationToken = default);
}

public class TaskService : ITaskService
{
    private readonly AppDbContext _db;
    private readonly INotificationService _notificationService;

    public TaskService(AppDbContext db, INotificationService notificationService)
    {
        _db = db;
        _notificationService = notificationService;
    }

    public async Task<TaskListResponseDto> GetTasksAsync(
        int currentUserId,
        bool mineOnly = false,
        int? documentId = null,
        string? status = null,
        string? priority = null,
        bool overdueOnly = false,
        bool dueSoonOnly = false,
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var query = _db.DocumentTasks
            .AsNoTracking()
            .Include(t => t.Document)
            .Include(t => t.AssignedToUser).ThenInclude(u => u.Department)
            .Include(t => t.AssignedByUser)
            .AsQueryable();

        if (mineOnly)
        {
            query = query.Where(t => t.AssignedToUserId == currentUserId);
        }

        if (documentId.HasValue)
        {
            query = query.Where(t => t.DocumentId == documentId.Value);
        }

        var allBaseTasks = await query
            .OrderBy(t => t.Status == "Tamamlandı")
            .ThenBy(t => t.DueDate)
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        var mappedAll = allBaseTasks.Select(t => MapToDto(t, now)).ToList();

        var filtered = mappedAll.AsEnumerable();

        if (!string.IsNullOrWhiteSpace(status))
        {
            var st = status.Trim();
            filtered = filtered.Where(t => t.Status == st);
        }

        if (!string.IsNullOrWhiteSpace(priority))
        {
            var pr = priority.Trim();
            filtered = filtered.Where(t => t.Priority == pr);
        }

        if (overdueOnly)
        {
            filtered = filtered.Where(t => t.IsOverdue);
        }

        if (dueSoonOnly)
        {
            filtered = filtered.Where(t => t.IsDueSoon);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            filtered = filtered.Where(t =>
                t.ResolutionText.ToLowerInvariant().Contains(term) ||
                t.DocumentRegistrationNumber.ToLowerInvariant().Contains(term) ||
                t.DocumentTitle.ToLowerInvariant().Contains(term) ||
                t.AssignedToUserName.ToLowerInvariant().Contains(term));
        }

        var items = filtered.ToList();

        return new TaskListResponseDto
        {
            Items = items,
            TotalCount = mappedAll.Count,
            OverdueCount = mappedAll.Count(t => t.IsOverdue),
            DueSoonCount = mappedAll.Count(t => t.IsDueSoon),
            InProgressCount = mappedAll.Count(t => t.Status is "Yeni" or "Qəbul edilib" or "İcradadır"),
            CompletedCount = mappedAll.Count(t => t.Status == "Tamamlandı")
        };
    }

    public async Task<ServiceResult<DocumentTaskDto>> CreateTaskAsync(
        int documentId,
        CreateTaskRequest request,
        int assignedByUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);
        if (document is null)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var assignee = await _db.Users
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == request.AssignedToUserId && u.IsActive, cancellationToken);

        if (assignee is null)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Məsul icraçı tapılmadı.");
        }

        var priority = DocumentConstants.TaskPriorities.Contains(request.Priority?.Trim())
            ? request.Priority!.Trim()
            : "Adi";

        var now = DateTime.UtcNow;
        var dueDateUtc = request.DueDate.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(request.DueDate, DateTimeKind.Utc)
            : request.DueDate.ToUniversalTime();

        var task = new DocumentTask
        {
            DocumentId = document.Id,
            ResolutionText = request.ResolutionText.Trim(),
            AssignedToUserId = assignee.Id,
            AssignedByUserId = assignedByUserId,
            Priority = priority,
            Status = "Yeni",
            ProgressPercent = 0,
            DueDate = dueDateUtc,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.DocumentTasks.Add(task);

        // Move document into İcrada if it's currently draft or approved
        if (document.Status is "Qaralama" or "Təsdiqlənmiş")
        {
            document.Status = "İcrada";
        }
        document.AssignedToUserId = assignee.Id;
        document.DueDate = dueDateUtc;
        document.UpdatedAt = now;

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = assignedByUserId,
            Action = DocumentConstants.AuditActions.TaskAssigned,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.TaskAssigned),
            VersionNumber = document.CurrentVersion,
            NewStatus = document.Status,
            Details = $"Dərkənar təyin edildi → {assignee.FullName} (Son tarix: {dueDateUtc:yyyy-MM-dd}, Prioritet: {priority}).",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        await _notificationService.NotifyUserAsync(
            userId: assignee.Id,
            title: $"Yeni tapşırıq / Dərkənar: {document.RegistrationNumber}",
            message: $"Sizə '{priority}' prioritetli tapşırıq təyin edildi (son tarix {dueDateUtc:dd.MM.yyyy}): {task.ResolutionText}",
            type: "Task",
            documentId: document.Id,
            taskId: task.Id,
            actionUrl: $"/documents/{document.Id}",
            cancellationToken: cancellationToken);

        var createdDto = await LoadTaskDtoAsync(task.Id, cancellationToken);
        return new ServiceResult<DocumentTaskDto>(true, StatusCodes.Status201Created, createdDto);
    }

    public async Task<ServiceResult<DocumentTaskDto>> AcceptTaskAsync(
        int taskId,
        int currentUserId,
        string currentUserRole,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var task = await _db.DocumentTasks
            .Include(t => t.Document)
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);

        if (task is null)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Tapşırıq tapılmadı.");
        }

        var isAuthorized = task.AssignedToUserId == currentUserId ||
                           string.Equals(currentUserRole, "Admin", StringComparison.OrdinalIgnoreCase);

        if (!isAuthorized)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status403Forbidden, ErrorMessage: "Bu tapşırığı yalnız təyin edilmiş icraçı qəbul edə bilər.");
        }

        if (task.Status == "Tamamlandı")
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Tapşırıq artıq tamamlanıb.");
        }

        var now = DateTime.UtcNow;
        task.Status = "Qəbul edilib";
        task.AcceptedAt ??= now;
        task.UpdatedAt = now;

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = task.DocumentId,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.TaskAccepted,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.TaskAccepted),
            VersionNumber = task.Document.CurrentVersion,
            Details = $"Tapşırıq #{task.Id} icraçı tərəfindən qəbul edildi.",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        if (task.AssignedByUserId != currentUserId)
        {
            await _notificationService.NotifyUserAsync(
                userId: task.AssignedByUserId,
                title: $"Tapşırıq qəbul edildi: {task.Document.RegistrationNumber}",
                message: $"Təyin etdiyiniz tapşırıq icraçı tərəfindən qəbul edildi.",
                type: "Task",
                documentId: task.DocumentId,
                taskId: task.Id,
                actionUrl: $"/documents/{task.DocumentId}",
                sendExternal: false,
                cancellationToken: cancellationToken);
        }

        var dto = await LoadTaskDtoAsync(task.Id, cancellationToken);
        return new ServiceResult<DocumentTaskDto>(true, StatusCodes.Status200OK, dto);
    }

    public async Task<ServiceResult<DocumentTaskDto>> UpdateProgressAsync(
        int taskId,
        UpdateTaskProgressRequest request,
        int currentUserId,
        string currentUserRole,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var task = await _db.DocumentTasks
            .Include(t => t.Document)
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);

        if (task is null)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Tapşırıq tapılmadı.");
        }

        var isAuthorized = task.AssignedToUserId == currentUserId ||
                           string.Equals(currentUserRole, "Admin", StringComparison.OrdinalIgnoreCase);

        if (!isAuthorized)
        {
            return new ServiceResult<DocumentTaskDto>(false, StatusCodes.Status403Forbidden, ErrorMessage: "Yalnız təyin edilmiş icraçı bu tapşırığın icra gedişatını yeniləyə bilər.");
        }

        var now = DateTime.UtcNow;
        var isCompleting = request.MarkCompleted || request.ProgressPercent >= 100;

        task.ProgressPercent = isCompleting ? 100 : Math.Clamp(request.ProgressPercent, 0, 100);
        if (request.ExecutionReport is not null)
        {
            task.ExecutionReport = string.IsNullOrWhiteSpace(request.ExecutionReport) ? null : request.ExecutionReport.Trim();
        }
        task.AcceptedAt ??= now;
        task.Status = isCompleting ? "Tamamlandı" : (task.ProgressPercent > 0 ? "İcradadır" : "Qəbul edilib");
        if (isCompleting)
        {
            task.CompletedAt = now;
        }
        task.UpdatedAt = now;

        var action = isCompleting
            ? DocumentConstants.AuditActions.TaskCompleted
            : DocumentConstants.AuditActions.TaskUpdated;

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = task.DocumentId,
            UserId = currentUserId,
            Action = action,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(action),
            VersionNumber = task.Document.CurrentVersion,
            Details = isCompleting
                ? $"Tapşırıq #{task.Id} tamamlandı (100%). Hesabat: {task.ExecutionReport ?? "Qeyd yoxdur"}"
                : $"Tapşırıq #{task.Id} icra faizi {task.ProgressPercent}% olaraq yeniləndi.",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        if (isCompleting && task.AssignedByUserId != currentUserId)
        {
            await _notificationService.NotifyUserAsync(
                userId: task.AssignedByUserId,
                title: $"Tapşırıq tamamlandı: {task.Document.RegistrationNumber}",
                message: $"\"{task.Document.Title}\" üzrə təyin etdiyiniz tapşırıq 100% icra olundu.",
                type: "Task",
                documentId: task.DocumentId,
                taskId: task.Id,
                actionUrl: $"/documents/{task.DocumentId}",
                cancellationToken: cancellationToken);
        }

        var dto = await LoadTaskDtoAsync(task.Id, cancellationToken);
        return new ServiceResult<DocumentTaskDto>(true, StatusCodes.Status200OK, dto);
    }

    private async Task<DocumentTaskDto> LoadTaskDtoAsync(int taskId, CancellationToken cancellationToken)
    {
        var task = await _db.DocumentTasks
            .AsNoTracking()
            .Include(t => t.Document)
            .Include(t => t.AssignedToUser).ThenInclude(u => u.Department)
            .Include(t => t.AssignedByUser)
            .FirstAsync(t => t.Id == taskId, cancellationToken);

        return MapToDto(task, DateTime.UtcNow);
    }

    private static DocumentTaskDto MapToDto(DocumentTask t, DateTime nowUtc)
    {
        var isCompleted = t.Status == "Tamamlandı";
        var isOverdue = !isCompleted && t.DueDate < nowUtc;
        var isDueSoon = !isCompleted && !isOverdue && t.DueDate <= nowUtc.AddDays(2);
        var daysRemaining = (int)Math.Ceiling((t.DueDate - nowUtc).TotalDays);

        return new DocumentTaskDto
        {
            Id = t.Id,
            DocumentId = t.DocumentId,
            DocumentRegistrationNumber = t.Document.RegistrationNumber,
            DocumentTitle = t.Document.Title,
            ResolutionText = t.ResolutionText,
            AssignedToUserId = t.AssignedToUserId,
            AssignedToUserName = t.AssignedToUser.FullName,
            AssignedToDepartmentCode = t.AssignedToUser.Department.Code,
            AssignedByUserId = t.AssignedByUserId,
            AssignedByUserName = t.AssignedByUser.FullName,
            Priority = t.Priority,
            Status = t.Status,
            ProgressPercent = t.ProgressPercent,
            ExecutionReport = t.ExecutionReport,
            DueDate = t.DueDate,
            AcceptedAt = t.AcceptedAt,
            CompletedAt = t.CompletedAt,
            CreatedAt = t.CreatedAt,
            UpdatedAt = t.UpdatedAt,
            IsOverdue = isOverdue,
            IsDueSoon = isDueSoon,
            DaysRemaining = daysRemaining
        };
    }
}

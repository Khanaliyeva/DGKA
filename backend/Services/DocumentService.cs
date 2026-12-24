using System.Security.Cryptography;
using System.Text;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public class DocumentService : IDocumentService
{
    private readonly AppDbContext _db;
    private readonly INotificationService _notificationService;
    private readonly IWorkflowService _workflowService;
    private readonly IPdfExportService _pdfExportService;
    private readonly ILogger<DocumentService> _logger;

    public DocumentService(
        AppDbContext db,
        INotificationService notificationService,
        IWorkflowService workflowService,
        IPdfExportService pdfExportService,
        ILogger<DocumentService> logger)
    {
        _db = db;
        _notificationService = notificationService;
        _workflowService = workflowService;
        _pdfExportService = pdfExportService;
        _logger = logger;
    }

    public async Task<DocumentMetadataDto> GetMetadataAsync(CancellationToken cancellationToken = default)
    {
        var departments = await _db.Departments
            .AsNoTracking()
            .Where(d => d.IsActive)
            .OrderBy(d => d.Id)
            .Select(d => new DepartmentDto
            {
                Id = d.Id,
                Code = d.Code,
                Name = d.Name,
                Description = d.Description,
                UserCount = d.Users.Count
            })
            .ToListAsync(cancellationToken);

        var users = await _db.Users
            .AsNoTracking()
            .Where(u => u.IsActive)
            .Include(u => u.Role)
            .Include(u => u.Department)
            .OrderBy(u => u.FirstName)
            .ThenBy(u => u.LastName)
            .Select(u => new UserOptionDto
            {
                Id = u.Id,
                FullName = string.IsNullOrWhiteSpace(u.FatherName)
                    ? $"{u.FirstName} {u.LastName}"
                    : $"{u.FirstName} {u.LastName} {u.FatherName}",
                Email = u.Email,
                Role = u.Role.Name,
                DepartmentCode = u.Department.Code
            })
            .ToListAsync(cancellationToken);

        return new DocumentMetadataDto
        {
            DocumentTypes = DocumentConstants.DocumentTypes,
            Directions = DocumentConstants.Directions,
            Statuses = DocumentConstants.Statuses,
            Priorities = DocumentConstants.Priorities,
            DispatchActionTypes = DocumentConstants.DispatchActionTypes,
            NomenclatureCodes = DocumentConstants.NomenclatureCatalog
                .Select(n => new NomenclatureOptionDto { Code = n.Code, Name = n.Name })
                .ToList(),
            Departments = departments,
            Users = users
        };
    }

    public async Task<PagedResultDto<DocumentListItemDto>> GetPagedAsync(
        DocumentFilterQuery filter,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 100);

        var query = _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .Include(d => d.CreatedByUser)
            .Include(d => d.AssignedToUser)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(filter.RegistrationNumber))
        {
            var reg = filter.RegistrationNumber.Trim().ToLower();
            query = query.Where(d => d.RegistrationNumber.ToLower().Contains(reg));
        }

        if (filter.DateFrom.HasValue)
        {
            var fromDate = filter.DateFrom.Value.Date;
            query = query.Where(d => d.RegistrationDate >= fromDate);
        }

        if (filter.DateTo.HasValue)
        {
            var toDateExclusive = filter.DateTo.Value.Date.AddDays(1);
            query = query.Where(d => d.RegistrationDate < toDateExclusive);
        }

        if (!string.IsNullOrWhiteSpace(filter.DocumentType))
        {
            var docType = filter.DocumentType.Trim();
            query = query.Where(d => d.DocumentType == docType);
        }

        if (!string.IsNullOrWhiteSpace(filter.Direction))
        {
            var dir = filter.Direction.Trim();
            query = query.Where(d => d.Direction == dir);
        }

        if (!string.IsNullOrWhiteSpace(filter.Status))
        {
            var status = filter.Status.Trim();
            query = query.Where(d => d.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(filter.Priority))
        {
            var priority = filter.Priority.Trim();
            query = query.Where(d => d.Priority == priority);
        }

        if (filter.AuthorId.HasValue && filter.AuthorId.Value > 0)
        {
            query = query.Where(d => d.CreatedByUserId == filter.AuthorId.Value);
        }

        if (!string.IsNullOrWhiteSpace(filter.AuthorSearch))
        {
            var authorTerm = filter.AuthorSearch.Trim().ToLower();
            query = query.Where(d =>
                d.CreatedByUser.FirstName.ToLower().Contains(authorTerm) ||
                d.CreatedByUser.LastName.ToLower().Contains(authorTerm) ||
                (d.CreatedByUser.FatherName != null && d.CreatedByUser.FatherName.ToLower().Contains(authorTerm)) ||
                d.CreatedByUser.Email.ToLower().Contains(authorTerm));
        }

        if (!string.IsNullOrWhiteSpace(filter.Category))
        {
            var cat = filter.Category.Trim().ToLower();
            query = query.Where(d => d.Category != null && d.Category.ToLower().Contains(cat));
        }

        if (!string.IsNullOrWhiteSpace(filter.NomenclatureCode))
        {
            var nom = filter.NomenclatureCode.Trim().ToLower();
            query = query.Where(d => d.NomenclatureCode != null && d.NomenclatureCode.ToLower().Contains(nom));
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var keyword = filter.Search.Trim().ToLower();
            query = query.Where(d =>
                d.RegistrationNumber.ToLower().Contains(keyword) ||
                d.Title.ToLower().Contains(keyword) ||
                d.Content.ToLower().Contains(keyword) ||
                (d.Description != null && d.Description.ToLower().Contains(keyword)) ||
                (d.Category != null && d.Category.ToLower().Contains(keyword)) ||
                (d.NomenclatureCode != null && d.NomenclatureCode.ToLower().Contains(keyword)) ||
                (d.ExternalSender != null && d.ExternalSender.ToLower().Contains(keyword)) ||
                (d.ExternalReceiver != null && d.ExternalReceiver.ToLower().Contains(keyword)) ||
                (d.CustomReceiverDepartment != null && d.CustomReceiverDepartment.ToLower().Contains(keyword)));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var entities = await query
            .OrderByDescending(d => d.RegistrationDate)
            .ThenByDescending(d => d.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResultDto<DocumentListItemDto>
        {
            Items = entities.Select(MapToListItem).ToList(),
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    public async Task<ServiceResult<DocumentDetailDto>> GetByIdAsync(
        int id,
        int currentUserId,
        string? ipAddress,
        bool recordView = true,
        CancellationToken cancellationToken = default)
    {
        var exists = await _db.Documents
            .AsNoTracking()
            .Where(d => d.Id == id)
            .Select(d => new { d.Id, d.CurrentVersion, d.Status, d.RegistrationNumber })
            .FirstOrDefaultAsync(cancellationToken);

        if (exists is null)
        {
            return new ServiceResult<DocumentDetailDto>(
                IsSuccess: false,
                StatusCode: StatusCodes.Status404NotFound,
                ErrorMessage: "Sənəd tapılmadı."
            );
        }

        if (recordView)
        {
            _db.AuditLogs.Add(new AuditLog
            {
                DocumentId = exists.Id,
                UserId = currentUserId,
                Action = DocumentConstants.AuditActions.Viewed,
                ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.Viewed),
                VersionNumber = exists.CurrentVersion,
                NewStatus = exists.Status,
                Details = $"Sənədə baxıldı ({exists.RegistrationNumber}, v{exists.CurrentVersion}).",
                IpAddress = ipAddress,
                CreatedAt = DateTime.UtcNow
            });

            await _db.SaveChangesAsync(cancellationToken);
        }

        var detail = await LoadDocumentDetailAsync(id, currentUserId, cancellationToken);
        return new ServiceResult<DocumentDetailDto>(true, StatusCodes.Status200OK, detail);
    }

    public async Task<ServiceResult<DocumentDetailDto>> CreateAsync(
        CreateDocumentRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var trimmedDirection = request.Direction.Trim();
        var isIncoming = string.Equals(trimmedDirection, "Daxil olan", StringComparison.OrdinalIgnoreCase);
        var isOutgoing = string.Equals(trimmedDirection, "Çıxan", StringComparison.OrdinalIgnoreCase);

        var (effectiveReceiverDeptId, normalizedCustomReceiver, receiverError) = await ResolveReceiverDepartmentAsync(
            trimmedDirection,
            request.ReceiverDepartmentId,
            request.CustomReceiverDepartment,
            request.SenderDepartmentId,
            cancellationToken);

        if (receiverError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: receiverError);
        }

        var (normalizedDispatchAction, dispatchError) = ValidateAndNormalizeDispatchActionType(request.DispatchActionType);
        if (dispatchError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: dispatchError);
        }

        var effectiveSenderDeptId = isIncoming && request.SenderDepartmentId <= 0
            ? effectiveReceiverDeptId
            : request.SenderDepartmentId;

        var validationError = await ValidateCatalogAndRelationsAsync(
            request.DocumentType,
            trimmedDirection,
            request.Status,
            request.Priority,
            effectiveSenderDeptId,
            effectiveReceiverDeptId,
            request.AssignedToUserId,
            request.ExternalSender,
            request.ExternalReceiver,
            cancellationToken);

        if (validationError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: validationError);
        }

        var (combinedSteps, combineError) = BuildCombinedWorkflowSteps(
            request.InitialWorkflowSteps,
            request.AssignedToUserId,
            request.AssignedActionType);

        if (combineError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: combineError);
        }

        var regDate = request.RegistrationDate?.ToUniversalTime() ?? DateTime.UtcNow;
        var now = DateTime.UtcNow;

        for (var attempt = 0; attempt < 3; attempt++)
        {
            var (regNumber, barcodeValue) = await GenerateRegistrationIdentifiersAsync(regDate.Year, cancellationToken);
            var qrCodeValue = BuildQrCodePayload(regNumber, regDate, request.DocumentType, trimmedDirection, request.Status, 1);

            var document = new Document
            {
                RegistrationNumber = regNumber,
                RegistrationDate = regDate,
                Title = request.Title.Trim(),
                Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                Content = request.Content.Trim(),
                DocumentType = request.DocumentType.Trim(),
                Direction = trimmedDirection,
                Category = string.IsNullOrWhiteSpace(request.Category) ? null : request.Category.Trim(),
                NomenclatureCode = string.IsNullOrWhiteSpace(request.NomenclatureCode) ? null : request.NomenclatureCode.Trim(),
                Status = string.IsNullOrWhiteSpace(request.Status) ? "Qaralama" : request.Status.Trim(),
                Priority = string.IsNullOrWhiteSpace(request.Priority) ? "Adi" : request.Priority.Trim(),
                SenderDepartmentId = effectiveSenderDeptId,
                ReceiverDepartmentId = effectiveReceiverDeptId,
                CustomReceiverDepartment = isOutgoing ? normalizedCustomReceiver : null,
                DispatchActionType = normalizedDispatchAction,
                ExternalSender = string.IsNullOrWhiteSpace(request.ExternalSender) ? null : request.ExternalSender.Trim(),
                ExternalReceiver = string.IsNullOrWhiteSpace(request.ExternalReceiver) ? null : request.ExternalReceiver.Trim(),
                BarcodeValue = barcodeValue,
                QrCodeValue = qrCodeValue,
                CurrentVersion = 1,
                CreatedByUserId = currentUserId,
                AssignedToUserId = request.AssignedToUserId,
                DueDate = request.DueDate?.ToUniversalTime(),
                SecurityRestricted = request.SecurityRestricted || string.Equals(request.Priority, "Məxfi", StringComparison.OrdinalIgnoreCase),
                CreatedAt = now,
                UpdatedAt = now
            };

            document.Versions.Add(new DocumentVersion
            {
                VersionNumber = 1,
                Title = document.Title,
                Content = document.Content,
                DocumentType = document.DocumentType,
                Direction = document.Direction,
                Category = document.Category,
                NomenclatureCode = document.NomenclatureCode,
                Status = document.Status,
                Priority = document.Priority,
                ChangeNote = "İlkin sənəd qeydiyyatı",
                CreatedByUserId = currentUserId,
                CreatedAt = now
            });

            document.AuditLogs.Add(new AuditLog
            {
                UserId = currentUserId,
                Action = DocumentConstants.AuditActions.Created,
                ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.Created),
                VersionNumber = 1,
                NewStatus = document.Status,
                Details = $"Yeni sənəd yaradıldı və qeydiyyata alındı: {document.RegistrationNumber} ({document.DocumentType} / {document.Direction}).",
                IpAddress = ipAddress,
                CreatedAt = now
            });

            _db.Documents.Add(document);

            try
            {
                await _db.SaveChangesAsync(cancellationToken);

                if (combinedSteps.Count > 0)
                {
                    var wfResult = await _workflowService.SetupWorkflowAsync(
                        document.Id,
                        new SetupWorkflowRequest
                        {
                            ExecutionMode = string.IsNullOrWhiteSpace(request.WorkflowExecutionMode)
                                ? "Sequential"
                                : request.WorkflowExecutionMode.Trim(),
                            Steps = combinedSteps
                        },
                        currentUserId,
                        ipAddress,
                        cancellationToken);

                    if (!wfResult.IsSuccess)
                    {
                        return new ServiceResult<DocumentDetailDto>(false, wfResult.StatusCode, ErrorMessage: wfResult.ErrorMessage);
                    }
                }

                var detail = await LoadDocumentDetailAsync(document.Id, currentUserId, cancellationToken);
                return new ServiceResult<DocumentDetailDto>(true, StatusCodes.Status201Created, detail);
            }
            catch (DbUpdateException ex) when (attempt < 2)
            {
                _logger.LogWarning(ex, "Registration number collision on attempt {Attempt}, retrying...", attempt + 1);
                _db.Entry(document).State = EntityState.Detached;
                foreach (var v in document.Versions) _db.Entry(v).State = EntityState.Detached;
                foreach (var a in document.AuditLogs) _db.Entry(a).State = EntityState.Detached;
            }
        }

        return new ServiceResult<DocumentDetailDto>(
            IsSuccess: false,
            StatusCode: StatusCodes.Status409Conflict,
            ErrorMessage: "Unikal qeydiyyat nömrəsi generasiyası zamanı konflikt baş verdi. Zəhmət olmasa yenidən cəhd edin."
        );
    }

    public async Task<ServiceResult<DocumentDetailDto>> UpdateAsync(
        int id,
        UpdateDocumentRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (document is null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        if (document.CreatedByUserId != currentUserId)
        {
            return new ServiceResult<DocumentDetailDto>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Yalnız sənədi yaradan müəllif onu redaktə edə bilər.");
        }

        var trimmedDirection = request.Direction.Trim();
        var isIncoming = string.Equals(trimmedDirection, "Daxil olan", StringComparison.OrdinalIgnoreCase);
        var isOutgoing = string.Equals(trimmedDirection, "Çıxan", StringComparison.OrdinalIgnoreCase);

        var (effectiveReceiverDeptId, normalizedCustomReceiver, receiverError) = await ResolveReceiverDepartmentAsync(
            trimmedDirection,
            request.ReceiverDepartmentId,
            request.CustomReceiverDepartment,
            request.SenderDepartmentId > 0 ? request.SenderDepartmentId : document.SenderDepartmentId,
            cancellationToken);

        if (receiverError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: receiverError);
        }

        var (normalizedDispatchAction, dispatchError) = ValidateAndNormalizeDispatchActionType(request.DispatchActionType);
        if (dispatchError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: dispatchError);
        }

        var effectiveSenderDeptId = isIncoming && request.SenderDepartmentId <= 0
            ? effectiveReceiverDeptId
            : request.SenderDepartmentId;

        var validationError = await ValidateCatalogAndRelationsAsync(
            request.DocumentType,
            trimmedDirection,
            request.Status,
            request.Priority,
            effectiveSenderDeptId,
            effectiveReceiverDeptId,
            request.AssignedToUserId,
            request.ExternalSender,
            request.ExternalReceiver,
            cancellationToken);

        if (validationError is not null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: validationError);
        }

        var previousAssignedUserId = document.AssignedToUserId;
        List<CreateApprovalStepItem>? prebuiltCombinedSteps = null;
        if (request.UpdateWorkflowSteps)
        {
            var (combinedSteps, combineError) = BuildCombinedWorkflowSteps(
                request.WorkflowSteps,
                request.AssignedToUserId,
                request.AssignedActionType);

            if (combineError is not null)
            {
                return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: combineError);
            }

            prebuiltCombinedSteps = combinedSteps;
        }
        else if (request.AssignedToUserId.HasValue &&
                 !string.IsNullOrWhiteSpace(request.AssignedActionType) &&
                 WorkflowService.NormalizeActionType(request.AssignedActionType) != "Razılıq")
        {
            return new ServiceResult<DocumentDetailDto>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yekun məsul şəxs üçün əməliyyat növü mütləq 'Razılıq' olmalıdır.");
        }

        var oldStatus = document.Status;
        var changedFields = new List<string>();

        var newTitle = request.Title.Trim();
        var newContent = request.Content.Trim();
        var newType = request.DocumentType.Trim();
        var newDirection = trimmedDirection;
        var newStatus = request.Status.Trim();
        var newPriority = string.IsNullOrWhiteSpace(request.Priority) ? document.Priority : request.Priority.Trim();
        var newCategory = string.IsNullOrWhiteSpace(request.Category) ? null : request.Category.Trim();
        var newNomenclature = string.IsNullOrWhiteSpace(request.NomenclatureCode) ? null : request.NomenclatureCode.Trim();
        var newCustomReceiver = isOutgoing ? normalizedCustomReceiver : null;

        if (document.Title != newTitle) changedFields.Add("Başlıq");
        if (document.Content != newContent) changedFields.Add("Məzmun");
        if (document.DocumentType != newType) changedFields.Add("Növ");
        if (document.Direction != newDirection) changedFields.Add("İstiqamət");
        if (document.Status != newStatus) changedFields.Add($"Status ({oldStatus} → {newStatus})");
        if (document.Priority != newPriority) changedFields.Add("Vaciblik");
        if (document.Category != newCategory) changedFields.Add("Kateqoriya");
        if (document.NomenclatureCode != newNomenclature) changedFields.Add("Nomenklatura kodu");
        if (document.SenderDepartmentId != effectiveSenderDeptId) changedFields.Add("Göndərən bölmə");
        if (document.ReceiverDepartmentId != effectiveReceiverDeptId || document.CustomReceiverDepartment != newCustomReceiver)
            changedFields.Add("Alan bölmə");
        if (document.DispatchActionType != normalizedDispatchAction) changedFields.Add("Göndəriş əməliyyat növü");

        var now = DateTime.UtcNow;
        var nextVersion = document.CurrentVersion + 1;

        document.Title = newTitle;
        document.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        document.Content = newContent;
        document.DocumentType = newType;
        document.Direction = newDirection;
        document.Category = newCategory;
        document.NomenclatureCode = newNomenclature;
        document.Status = newStatus;
        document.Priority = newPriority;
        document.SenderDepartmentId = effectiveSenderDeptId;
        document.ReceiverDepartmentId = effectiveReceiverDeptId;
        document.CustomReceiverDepartment = newCustomReceiver;
        document.DispatchActionType = normalizedDispatchAction;
        document.ExternalSender = string.IsNullOrWhiteSpace(request.ExternalSender) ? null : request.ExternalSender.Trim();
        document.ExternalReceiver = string.IsNullOrWhiteSpace(request.ExternalReceiver) ? null : request.ExternalReceiver.Trim();
        document.AssignedToUserId = request.AssignedToUserId;
        document.DueDate = request.DueDate?.ToUniversalTime();
        document.SecurityRestricted = request.SecurityRestricted || string.Equals(newPriority, "Məxfi", StringComparison.OrdinalIgnoreCase);
        if (request.RegistrationDate.HasValue)
        {
            document.RegistrationDate = request.RegistrationDate.Value.ToUniversalTime();
        }
        document.CurrentVersion = nextVersion;
        document.QrCodeValue = BuildQrCodePayload(
            document.RegistrationNumber,
            document.RegistrationDate,
            document.DocumentType,
            document.Direction,
            document.Status,
            nextVersion);
        document.UpdatedAt = now;

        var changeSummary = string.IsNullOrWhiteSpace(request.ChangeNote)
            ? (changedFields.Count > 0 ? $"Yenilənən sahələr: {string.Join(", ", changedFields)}" : "Sənəd redaktə edildi")
            : request.ChangeNote.Trim();

        _db.DocumentVersions.Add(new DocumentVersion
        {
            DocumentId = document.Id,
            VersionNumber = nextVersion,
            Title = document.Title,
            Content = document.Content,
            DocumentType = document.DocumentType,
            Direction = document.Direction,
            Category = document.Category,
            NomenclatureCode = document.NomenclatureCode,
            Status = document.Status,
            Priority = document.Priority,
            ChangeNote = changeSummary,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.Updated,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.Updated),
            VersionNumber = nextVersion,
            OldStatus = oldStatus,
            NewStatus = document.Status,
            Details = $"{changeSummary} (v{nextVersion})",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        if (!string.Equals(oldStatus, document.Status, StringComparison.Ordinal))
        {
            _db.AuditLogs.Add(new AuditLog
            {
                DocumentId = document.Id,
                UserId = currentUserId,
                Action = DocumentConstants.AuditActions.StatusChanged,
                ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.StatusChanged),
                VersionNumber = nextVersion,
                OldStatus = oldStatus,
                NewStatus = document.Status,
                Details = $"Status dəyişdirildi: {oldStatus} → {document.Status}.",
                IpAddress = ipAddress,
                CreatedAt = now.AddMilliseconds(10)
            });
        }

        await _db.SaveChangesAsync(cancellationToken);

        // Preserve existing approval/signature steps unless the user explicitly edited the route
        if (request.UpdateWorkflowSteps)
        {
            var combinedSteps = prebuiltCombinedSteps ?? new List<CreateApprovalStepItem>();

            if (combinedSteps.Count > 0)
            {
                var wfUpdateResult = await _workflowService.SetupWorkflowAsync(
                    document.Id,
                    new SetupWorkflowRequest
                    {
                        ExecutionMode = string.IsNullOrWhiteSpace(request.WorkflowExecutionMode)
                            ? "Sequential"
                            : request.WorkflowExecutionMode.Trim(),
                        Steps = combinedSteps
                    },
                    currentUserId,
                    ipAddress,
                    cancellationToken);

                if (!wfUpdateResult.IsSuccess)
                {
                    return new ServiceResult<DocumentDetailDto>(false, wfUpdateResult.StatusCode, ErrorMessage: wfUpdateResult.ErrorMessage);
                }
            }
            else
            {
                var existingSteps = await _db.DocumentApprovalSteps
                    .Where(s => s.DocumentId == document.Id)
                    .ToListAsync(cancellationToken);

                if (existingSteps.Count > 0)
                {
                    _db.DocumentApprovalSteps.RemoveRange(existingSteps);
                    await _db.SaveChangesAsync(cancellationToken);
                }
            }
        }
        else if (document.AssignedToUserId.HasValue)
        {
            var existingOrdered = await _db.DocumentApprovalSteps
                .Where(s => s.DocumentId == document.Id)
                .OrderBy(s => s.StageNumber)
                .ThenBy(s => s.StepOrder)
                .ToListAsync(cancellationToken);

            const string mandatoryFinalAction = "Razılıq";

            if (existingOrdered.Count == 0)
            {
                var wfInitResult = await _workflowService.SetupWorkflowAsync(
                    document.Id,
                    new SetupWorkflowRequest
                    {
                        ExecutionMode = "Sequential",
                        Steps = new List<CreateApprovalStepItem>
                        {
                            new()
                            {
                                StepTitle = "Yekun məsul şəxs",
                                ActionType = mandatoryFinalAction,
                                ApproverUserId = document.AssignedToUserId.Value,
                                StageNumber = 1
                            }
                        }
                    },
                    currentUserId,
                    ipAddress,
                    cancellationToken);

                if (!wfInitResult.IsSuccess)
                {
                    return new ServiceResult<DocumentDetailDto>(false, wfInitResult.StatusCode, ErrorMessage: wfInitResult.ErrorMessage);
                }
            }
            else
            {
                var targetStep =
                    (previousAssignedUserId.HasValue
                        ? existingOrdered.FirstOrDefault(s => s.ApproverUserId == previousAssignedUserId.Value)
                        : null)
                    ?? existingOrdered.FirstOrDefault(s => s.ApproverUserId == document.AssignedToUserId.Value)
                    ?? existingOrdered.FirstOrDefault(s => string.Equals(s.StepTitle, "Yekun məsul şəxs", StringComparison.OrdinalIgnoreCase));

                if (targetStep is not null)
                {
                    var finalChanged = targetStep.ApproverUserId != document.AssignedToUserId.Value ||
                                       !string.Equals(targetStep.ActionType, mandatoryFinalAction, StringComparison.Ordinal);

                    if (finalChanged && !WorkflowService.IsCompletedStepStatus(targetStep.Status) && targetStep.Status != "Ləğv edildi")
                    {
                        if (existingOrdered.Any(s => s.Id != targetStep.Id && s.ApproverUserId == document.AssignedToUserId.Value))
                        {
                            return new ServiceResult<DocumentDetailDto>(
                                false,
                                StatusCodes.Status400BadRequest,
                                ErrorMessage: "Yekun məsul şəxs artıq başqa mərhələdə mövcuddur; təkrar seçilə bilməz.");
                        }

                        var stepEditResult = await _workflowService.UpdateWorkflowStepAsync(
                            document.Id,
                            targetStep.Id,
                            new UpdateWorkflowStepRequest
                            {
                                StepTitle = string.IsNullOrWhiteSpace(targetStep.StepTitle) ? "Yekun məsul şəxs" : targetStep.StepTitle,
                                ActionType = mandatoryFinalAction,
                                ApproverUserId = document.AssignedToUserId.Value
                            },
                            currentUserId,
                            ipAddress,
                            cancellationToken);

                        if (!stepEditResult.IsSuccess)
                        {
                            return new ServiceResult<DocumentDetailDto>(false, stepEditResult.StatusCode, ErrorMessage: stepEditResult.ErrorMessage);
                        }
                    }
                }
            }
        }

        var detail = await LoadDocumentDetailAsync(document.Id, currentUserId, cancellationToken);
        return new ServiceResult<DocumentDetailDto>(true, StatusCodes.Status200OK, detail);
    }

    public async Task<ServiceResult<DocumentDetailDto>> UpdateStatusAsync(
        int id,
        UpdateDocumentStatusRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var newStatus = request.Status.Trim();
        if (!DocumentConstants.Statuses.Contains(newStatus))
        {
            return new ServiceResult<DocumentDetailDto>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: $"Yanlış status dəyəri. İcazə verilən statuslar: {string.Join(", ", DocumentConstants.Statuses)}."
            );
        }

        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (document is null)
        {
            return new ServiceResult<DocumentDetailDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        if (document.CreatedByUserId != currentUserId)
        {
            return new ServiceResult<DocumentDetailDto>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Yalnız sənədi yaradan müəllif statusu birbaşa dəyişdirə bilər.");
        }

        var oldStatus = document.Status;
        if (string.Equals(oldStatus, newStatus, StringComparison.Ordinal))
        {
            var unchanged = await LoadDocumentDetailAsync(document.Id, currentUserId, cancellationToken);
            return new ServiceResult<DocumentDetailDto>(true, StatusCodes.Status200OK, unchanged);
        }

        var now = DateTime.UtcNow;
        var nextVersion = document.CurrentVersion + 1;

        document.Status = newStatus;
        document.CurrentVersion = nextVersion;
        document.QrCodeValue = BuildQrCodePayload(
            document.RegistrationNumber,
            document.RegistrationDate,
            document.DocumentType,
            document.Direction,
            document.Status,
            nextVersion);
        document.UpdatedAt = now;

        var note = string.IsNullOrWhiteSpace(request.ChangeNote)
            ? $"Status dəyişikliyi: {oldStatus} → {newStatus}"
            : request.ChangeNote.Trim();

        _db.DocumentVersions.Add(new DocumentVersion
        {
            DocumentId = document.Id,
            VersionNumber = nextVersion,
            Title = document.Title,
            Content = document.Content,
            DocumentType = document.DocumentType,
            Direction = document.Direction,
            Category = document.Category,
            NomenclatureCode = document.NomenclatureCode,
            Status = document.Status,
            Priority = document.Priority,
            ChangeNote = note,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.StatusChanged,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.StatusChanged),
            VersionNumber = nextVersion,
            OldStatus = oldStatus,
            NewStatus = newStatus,
            Details = note,
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        var detail = await LoadDocumentDetailAsync(document.Id, currentUserId, cancellationToken);
        return new ServiceResult<DocumentDetailDto>(true, StatusCodes.Status200OK, detail);
    }

    public async Task<ServiceResult<bool>> DeleteAsync(
        int id,
        int currentUserId,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (document is null)
        {
            return new ServiceResult<bool>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var relatedNotifications = await _db.Notifications
            .Where(n => n.DocumentId == id)
            .ToListAsync(cancellationToken);
        if (relatedNotifications.Count > 0)
        {
            _db.Notifications.RemoveRange(relatedNotifications);
        }

        _db.Documents.Remove(document);
        await _db.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Document {RegNumber} deleted by user {UserId}.", document.RegistrationNumber, currentUserId);
        return new ServiceResult<bool>(true, StatusCodes.Status200OK, true);
    }

    public async Task<ServiceResult<IReadOnlyList<DocumentVersionDto>>> GetVersionsAsync(
        int documentId,
        CancellationToken cancellationToken = default)
    {
        var exists = await _db.Documents.AnyAsync(d => d.Id == documentId, cancellationToken);
        if (!exists)
        {
            return new ServiceResult<IReadOnlyList<DocumentVersionDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var versions = await _db.DocumentVersions
            .AsNoTracking()
            .Include(v => v.CreatedByUser)
            .Where(v => v.DocumentId == documentId)
            .OrderByDescending(v => v.VersionNumber)
            .ToListAsync(cancellationToken);

        return new ServiceResult<IReadOnlyList<DocumentVersionDto>>(
            true,
            StatusCodes.Status200OK,
            versions.Select(MapToVersionDto).ToList()
        );
    }

    public async Task<ServiceResult<IReadOnlyList<AuditLogDto>>> GetDocumentAuditLogsAsync(
        int documentId,
        CancellationToken cancellationToken = default)
    {
        var exists = await _db.Documents.AnyAsync(d => d.Id == documentId, cancellationToken);
        if (!exists)
        {
            return new ServiceResult<IReadOnlyList<AuditLogDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var logs = await _db.AuditLogs
            .AsNoTracking()
            .Include(a => a.User).ThenInclude(u => u.Role)
            .Include(a => a.Document)
            .Where(a => a.DocumentId == documentId)
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .ToListAsync(cancellationToken);

        return new ServiceResult<IReadOnlyList<AuditLogDto>>(
            true,
            StatusCodes.Status200OK,
            logs.Select(MapToAuditDto).ToList()
        );
    }

    public async Task<PagedResultDto<AuditLogDto>> GetAuditLogsAsync(
        int? documentId,
        int? userId,
        string? action,
        string? search,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.AuditLogs
            .AsNoTracking()
            .Include(a => a.User).ThenInclude(u => u.Role)
            .Include(a => a.Document)
            .AsQueryable();

        if (documentId.HasValue)
        {
            query = query.Where(a => a.DocumentId == documentId.Value);
        }

        if (userId.HasValue)
        {
            query = query.Where(a => a.UserId == userId.Value);
        }

        if (!string.IsNullOrWhiteSpace(action))
        {
            var act = action.Trim();
            query = query.Where(a => a.Action == act);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(a =>
                (a.Details != null && a.Details.ToLower().Contains(term)) ||
                (a.Document != null && (a.Document.RegistrationNumber.ToLower().Contains(term) || a.Document.Title.ToLower().Contains(term))) ||
                a.User.FirstName.ToLower().Contains(term) ||
                a.User.LastName.ToLower().Contains(term) ||
                a.User.Email.ToLower().Contains(term));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResultDto<AuditLogDto>
        {
            Items = items.Select(MapToAuditDto).ToList(),
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    private async Task<string?> ValidateCatalogAndRelationsAsync(
        string documentType,
        string direction,
        string status,
        string priority,
        int senderDepartmentId,
        int receiverDepartmentId,
        int? assignedToUserId,
        string? externalSender,
        string? externalReceiver,
        CancellationToken cancellationToken)
    {
        if (!DocumentConstants.DocumentTypes.Contains(documentType.Trim()))
        {
            return $"Yanlış sənəd növü. İcazə verilən növlər: {string.Join(", ", DocumentConstants.DocumentTypes)}.";
        }

        var trimmedDirection = direction.Trim();
        if (!DocumentConstants.Directions.Contains(trimmedDirection))
        {
            return $"Yanlış istiqamət. İcazə verilən istiqamətlər: {string.Join(", ", DocumentConstants.Directions)}.";
        }

        if (string.Equals(trimmedDirection, "Daxil olan", StringComparison.OrdinalIgnoreCase) &&
            string.IsNullOrWhiteSpace(externalSender))
        {
            return "Daxil olan sənəd üçün 'Xarici göndərən qurum / şəxs' daxil edilməlidir.";
        }

        if (string.Equals(trimmedDirection, "Çıxan", StringComparison.OrdinalIgnoreCase) &&
            string.IsNullOrWhiteSpace(externalReceiver))
        {
            return "Çıxan sənəd üçün 'Xarici alıcı qurum / şəxs' daxil edilməlidir.";
        }

        if (!string.IsNullOrWhiteSpace(status) && !DocumentConstants.Statuses.Contains(status.Trim()))
        {
            return $"Yanlış status. İcazə verilən statuslar: {string.Join(", ", DocumentConstants.Statuses)}.";
        }

        if (!string.IsNullOrWhiteSpace(priority) && !DocumentConstants.Priorities.Contains(priority.Trim()))
        {
            return $"Yanlış vaciblik dərəcəsi. İcazə verilənlər: {string.Join(", ", DocumentConstants.Priorities)}.";
        }

        var deptIds = await _db.Departments
            .Where(d => d.IsActive && (d.Id == senderDepartmentId || d.Id == receiverDepartmentId))
            .Select(d => d.Id)
            .ToListAsync(cancellationToken);

        if (!deptIds.Contains(senderDepartmentId))
        {
            return "Seçilmiş göndərən struktur bölməsi tapılmadı.";
        }

        if (!deptIds.Contains(receiverDepartmentId))
        {
            return "Seçilmiş alan struktur bölməsi tapılmadı.";
        }

        if (assignedToUserId.HasValue)
        {
            var assigneeExists = await _db.Users.AnyAsync(u => u.Id == assignedToUserId.Value && u.IsActive, cancellationToken);
            if (!assigneeExists)
            {
                return "Təyin edilmiş icraçı istifadəçi tapılmadı.";
            }
        }

        return null;
    }

    private async Task<(string RegistrationNumber, string BarcodeValue)> GenerateRegistrationIdentifiersAsync(
        int year,
        CancellationToken cancellationToken)
    {
        var prefix = $"DGK-{year}-";
        var existingNumbers = await _db.Documents
            .AsNoTracking()
            .Where(d => d.RegistrationNumber.StartsWith(prefix))
            .Select(d => d.RegistrationNumber)
            .ToListAsync(cancellationToken);

        var maxSequence = 0;
        foreach (var number in existingNumbers)
        {
            var suffix = number[prefix.Length..];
            if (int.TryParse(suffix, out var parsed) && parsed > maxSequence)
            {
                maxSequence = parsed;
            }
        }

        var nextSequence = maxSequence + 1;
        var regNumber = $"{prefix}{nextSequence:D5}";
        var barcodeValue = $"DGK{year}{nextSequence:D5}";
        return (regNumber, barcodeValue);
    }

    private async Task<(int ReceiverDepartmentId, string? CustomReceiverDepartment, string? ErrorMessage)> ResolveReceiverDepartmentAsync(
        string direction,
        int requestedReceiverDeptId,
        string? customReceiverDepartment,
        int fallbackSenderDeptId,
        CancellationToken cancellationToken)
    {
        var isOutgoing = string.Equals(direction, "Çıxan", StringComparison.OrdinalIgnoreCase);
        var trimmedCustom = string.IsNullOrWhiteSpace(customReceiverDepartment)
            ? null
            : customReceiverDepartment.Trim();

        if (!isOutgoing)
        {
            if (requestedReceiverDeptId <= 0)
            {
                return (0, null, "Alan struktur bölməsi seçilməlidir.");
            }

            return (requestedReceiverDeptId, null, null);
        }

        if (trimmedCustom is null && requestedReceiverDeptId <= 0)
        {
            return (0, null, "Çıxan sənəd üçün 'Alan struktur bölməsi' daxil edilməlidir.");
        }

        if (trimmedCustom is not null)
        {
            var activeDepts = await _db.Departments
                .AsNoTracking()
                .Where(d => d.IsActive)
                .Select(d => new { d.Id, d.Code, d.Name })
                .ToListAsync(cancellationToken);

            var matched = activeDepts.FirstOrDefault(d =>
                string.Equals(d.Code, trimmedCustom, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(d.Name, trimmedCustom, StringComparison.OrdinalIgnoreCase) ||
                string.Equals($"{d.Code} — {d.Name}", trimmedCustom, StringComparison.OrdinalIgnoreCase) ||
                string.Equals($"{d.Code} - {d.Name}", trimmedCustom, StringComparison.OrdinalIgnoreCase));

            if (matched is not null)
            {
                return (matched.Id, trimmedCustom, null);
            }

            var resolvedId = requestedReceiverDeptId > 0 ? requestedReceiverDeptId : fallbackSenderDeptId;
            if (resolvedId <= 0)
            {
                resolvedId = activeDepts.FirstOrDefault()?.Id ?? 0;
            }

            return (resolvedId, trimmedCustom, null);
        }

        return (requestedReceiverDeptId, null, null);
    }

    private static (string? Normalized, string? ErrorMessage) ValidateAndNormalizeDispatchActionType(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return (null, null);
        }

        var trimmed = raw.Trim();
        return trimmed switch
        {
            "Məlumatlandırma" or "Notify" or "Məlumat" => ("Məlumatlandırma", null),
            "Razılıq" or "Approve" => ("Razılıq", null),
            "Rəy" or "Review" => ("Rəy", null),
            _ => (null, $"Yanlış göndəriş əməliyyat növü. İcazə verilən növlər: {string.Join(", ", DocumentConstants.DispatchActionTypes)}.")
        };
    }

    private static (List<CreateApprovalStepItem> Steps, string? ErrorMessage) BuildCombinedWorkflowSteps(
        List<CreateApprovalStepItem>? rawSteps,
        int? finalUserId,
        string? finalActionType)
    {
        var rawList = rawSteps ?? new List<CreateApprovalStepItem>();
        var steps = rawList
            .Select(s => new CreateApprovalStepItem
            {
                StepTitle = s.StepTitle?.Trim() ?? string.Empty,
                ActionType = WorkflowService.NormalizeActionType(s.ActionType),
                ApproverUserId = s.ApproverUserId,
                StageNumber = s.StageNumber
            })
            .ToList();

        if (finalUserId.HasValue)
        {
            const string mandatoryFinalAction = "Razılıq";
            if (!string.IsNullOrWhiteSpace(finalActionType) &&
                WorkflowService.NormalizeActionType(finalActionType) != mandatoryFinalAction)
            {
                return (steps, "Yekun məsul şəxs üçün əməliyyat növü mütləq 'Razılıq' olmalıdır.");
            }

            var matchingIndices = new List<int>();
            for (var i = 0; i < steps.Count; i++)
            {
                if (steps[i].ApproverUserId == finalUserId.Value)
                {
                    matchingIndices.Add(i);
                }
            }

            if (matchingIndices.Count > 1)
            {
                return (steps, "Yekun məsul şəxs marşrutda birdən çox mərhələdə təkrar seçilə bilməz.");
            }

            if (matchingIndices.Count == 1)
            {
                // Yekun məsul şəxs marşrutdakı öz mövqeyini qoruyur (ondan sonra da mərhələ gələ bilər),
                // amma əməliyyat növü mütləq 'Razılıq' olmalıdır.
                var idx = matchingIndices[0];
                if (!string.IsNullOrWhiteSpace(rawList[idx].ActionType) &&
                    WorkflowService.NormalizeActionType(rawList[idx].ActionType) != mandatoryFinalAction)
                {
                    return (steps, "Yekun məsul şəxs mərhələsi üçün əməliyyat növü mütləq 'Razılıq' olmalıdır.");
                }

                steps[idx].ActionType = mandatoryFinalAction;
                if (string.IsNullOrWhiteSpace(steps[idx].StepTitle))
                {
                    steps[idx].StepTitle = "Yekun məsul şəxs";
                }
            }
            else
            {
                steps.Add(new CreateApprovalStepItem
                {
                    StepTitle = "Yekun məsul şəxs",
                    ActionType = mandatoryFinalAction,
                    ApproverUserId = finalUserId.Value,
                    StageNumber = steps.Count + 1
                });
            }
        }

        for (var i = 0; i < steps.Count; i++)
        {
            steps[i].StageNumber = i + 1;
        }

        return (steps, null);
    }

    public static string BuildQrCodePayload(
        string registrationNumber,
        DateTime registrationDate,
        string documentType,
        string direction,
        string status,
        int version)
    {
        var core = $"DGK-ESD|NO:{registrationNumber}|DATE:{registrationDate:yyyy-MM-dd}|TYPE:{documentType}|DIR:{direction}|ST:{status}|VER:{version}";
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(core));
        var checksum = Convert.ToHexString(hashBytes)[..8];
        return $"{core}|CHK:{checksum}";
    }

    private async Task<DocumentDetailDto> LoadDocumentDetailAsync(
        int id,
        int? requestingUserId = null,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .Include(d => d.CreatedByUser).ThenInclude(u => u.Role)
            .Include(d => d.AssignedToUser)
            .Include(d => d.ApprovalSteps)
            .Include(d => d.Versions).ThenInclude(v => v.CreatedByUser)
            .Include(d => d.AuditLogs).ThenInclude(a => a.User).ThenInclude(u => u.Role)
            .FirstAsync(d => d.Id == id, cancellationToken);

        var activeWorkflowStepId = document.ApprovalSteps
            .Where(s => s.Status == "Aktiv")
            .OrderBy(s => s.StageNumber)
            .ThenBy(s => s.StepOrder)
            .Select(s => (int?)s.Id)
            .FirstOrDefault();

        return new DocumentDetailDto
        {
            Id = document.Id,
            RegistrationNumber = document.RegistrationNumber,
            RegistrationDate = document.RegistrationDate,
            Title = document.Title,
            Description = document.Description,
            Content = document.Content,
            DocumentType = document.DocumentType,
            Direction = document.Direction,
            Category = document.Category,
            NomenclatureCode = document.NomenclatureCode,
            Status = document.Status,
            Priority = document.Priority,
            SenderDepartmentId = document.SenderDepartmentId,
            SenderDepartmentCode = document.SenderDepartment.Code,
            SenderDepartmentName = document.SenderDepartment.Name,
            ReceiverDepartmentId = document.ReceiverDepartmentId,
            ReceiverDepartmentCode = document.ReceiverDepartment.Code,
            ReceiverDepartmentName = document.ReceiverDepartment.Name,
            CustomReceiverDepartment = document.CustomReceiverDepartment,
            DispatchActionType = document.DispatchActionType,
            ExternalSender = document.ExternalSender,
            ExternalReceiver = document.ExternalReceiver,
            CreatedByUserId = document.CreatedByUserId,
            CreatedByUserName = document.CreatedByUser.FullName,
            CreatedByUserEmail = document.CreatedByUser.Email,
            CreatedByUserRole = document.CreatedByUser.Role.Name,
            AssignedToUserId = document.AssignedToUserId,
            AssignedToUserName = document.AssignedToUser?.FullName,
            BarcodeValue = document.BarcodeValue,
            QrCodeValue = document.QrCodeValue,
            QrPdfToken = PdfExportService.IsConfidential(document.Priority, document.SecurityRestricted)
                ? null
                : _pdfExportService.GenerateQrToken(
                    document.Id,
                    requestingUserId ?? document.CreatedByUserId,
                    document.CurrentVersion),
            QrPdfBaseUrl = PdfExportService.IsConfidential(document.Priority, document.SecurityRestricted)
                ? null
                : _pdfExportService.ResolvePublicBaseUrl(),
            CurrentVersion = document.CurrentVersion,
            DueDate = document.DueDate,
            CreatedAt = document.CreatedAt,
            UpdatedAt = document.UpdatedAt,
            SecurityRestricted = document.SecurityRestricted,
            IsArchived = document.IsArchived,
            ArchivedAt = document.ArchivedAt,
            ArchiveFolderCode = document.ArchiveFolderCode,
            ArchiveReason = document.ArchiveReason,
            RetentionYears = document.RetentionYears,
            CurrentWorkflowStepId = activeWorkflowStepId,
            WorkflowStepCount = document.ApprovalSteps.Count,
            Versions = document.Versions
                .OrderByDescending(v => v.VersionNumber)
                .Select(MapToVersionDto)
                .ToList(),
            AuditLogs = document.AuditLogs
                .OrderByDescending(a => a.CreatedAt)
                .ThenByDescending(a => a.Id)
                .Select(MapToAuditDto)
                .ToList()
        };
    }

    private static DocumentListItemDto MapToListItem(Document d) => new()
    {
        Id = d.Id,
        RegistrationNumber = d.RegistrationNumber,
        RegistrationDate = d.RegistrationDate,
        Title = d.Title,
        DocumentType = d.DocumentType,
        Direction = d.Direction,
        Category = d.Category,
        NomenclatureCode = d.NomenclatureCode,
        Status = d.Status,
        Priority = d.Priority,
        SenderDepartmentId = d.SenderDepartmentId,
        SenderDepartmentCode = d.SenderDepartment.Code,
        SenderDepartmentName = d.SenderDepartment.Name,
        ReceiverDepartmentId = d.ReceiverDepartmentId,
        ReceiverDepartmentCode = d.ReceiverDepartment.Code,
        ReceiverDepartmentName = d.ReceiverDepartment.Name,
        CustomReceiverDepartment = d.CustomReceiverDepartment,
        DispatchActionType = d.DispatchActionType,
        ExternalSender = d.ExternalSender,
        ExternalReceiver = d.ExternalReceiver,
        CreatedByUserId = d.CreatedByUserId,
        CreatedByUserName = d.CreatedByUser.FullName,
        AssignedToUserId = d.AssignedToUserId,
        AssignedToUserName = d.AssignedToUser?.FullName,
        BarcodeValue = d.BarcodeValue,
        CurrentVersion = d.CurrentVersion,
        DueDate = d.DueDate,
        CreatedAt = d.CreatedAt,
        UpdatedAt = d.UpdatedAt
    };

    private static DocumentVersionDto MapToVersionDto(DocumentVersion v) => new()
    {
        Id = v.Id,
        DocumentId = v.DocumentId,
        VersionNumber = v.VersionNumber,
        Title = v.Title,
        Content = v.Content,
        DocumentType = v.DocumentType,
        Direction = v.Direction,
        Category = v.Category,
        NomenclatureCode = v.NomenclatureCode,
        Status = v.Status,
        Priority = v.Priority,
        ChangeNote = v.ChangeNote,
        CreatedByUserId = v.CreatedByUserId,
        CreatedByUserName = v.CreatedByUser.FullName,
        CreatedAt = v.CreatedAt
    };

    private static AuditLogDto MapToAuditDto(AuditLog a) => new()
    {
        Id = a.Id,
        DocumentId = a.DocumentId,
        DocumentRegistrationNumber = a.Document?.RegistrationNumber,
        DocumentTitle = a.Document?.Title,
        UserId = a.UserId,
        UserFullName = a.User.FullName,
        UserEmail = a.User.Email,
        UserRole = a.User.Role?.Name ?? string.Empty,
        Action = a.Action,
        ActionDisplayName = a.ActionDisplayName,
        VersionNumber = a.VersionNumber,
        OldStatus = a.OldStatus,
        NewStatus = a.NewStatus,
        Details = a.Details,
        IpAddress = a.IpAddress,
        CreatedAt = a.CreatedAt
    };
}

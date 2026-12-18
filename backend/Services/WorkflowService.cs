using System.Security.Cryptography;
using System.Text;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public interface IWorkflowService
{
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> GetStepsAsync(int documentId, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> SetupWorkflowAsync(int documentId, SetupWorkflowRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> DecideStepAsync(int documentId, int stepId, ApprovalDecisionRequest request, int currentUserId, string currentUserRole, string? ipAddress, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<PendingApprovalItemDto>> GetPendingApprovalsAsync(int currentUserId, bool allActive = false, CancellationToken cancellationToken = default);
}

public class WorkflowService : IWorkflowService
{
    private const string FinalApprovedStatus = "Təsdiqləndi / İmzalandı";

    private readonly AppDbContext _db;
    private readonly INotificationService _notificationService;

    public WorkflowService(AppDbContext db, INotificationService notificationService)
    {
        _db = db;
        _notificationService = notificationService;
    }

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> GetStepsAsync(
        int documentId,
        CancellationToken cancellationToken = default)
    {
        var exists = await _db.Documents.AnyAsync(d => d.Id == documentId, cancellationToken);
        if (!exists)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var steps = await LoadStepsAsync(documentId, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status200OK, steps);
    }

    public async Task<IReadOnlyList<PendingApprovalItemDto>> GetPendingApprovalsAsync(
        int currentUserId,
        bool allActive = false,
        CancellationToken cancellationToken = default)
    {
        var query = _db.DocumentApprovalSteps
            .AsNoTracking()
            .Include(s => s.Document).ThenInclude(d => d.CreatedByUser)
            .Include(s => s.ApproverUser)
            .Where(s => s.Status == "Aktiv");

        if (!allActive)
        {
            query = query.Where(s => s.ApproverUserId == currentUserId);
        }

        var activeSteps = await query
            .OrderByDescending(s => s.Document.Priority == "Təcili")
            .ThenBy(s => s.CreatedAt)
            .ToListAsync(cancellationToken);

        if (activeSteps.Count == 0)
        {
            return Array.Empty<PendingApprovalItemDto>();
        }

        var docIds = activeSteps.Select(s => s.DocumentId).Distinct().ToList();
        var stageCounts = await _db.DocumentApprovalSteps
            .AsNoTracking()
            .Where(s => docIds.Contains(s.DocumentId))
            .GroupBy(s => s.DocumentId)
            .Select(g => new { DocumentId = g.Key, TotalStages = g.Select(x => x.StageNumber).Distinct().Count() })
            .ToDictionaryAsync(x => x.DocumentId, x => x.TotalStages, cancellationToken);

        return activeSteps.Select(s => new PendingApprovalItemDto
        {
            StepId = s.Id,
            DocumentId = s.DocumentId,
            DocumentRegistrationNumber = s.Document.RegistrationNumber,
            DocumentTitle = s.Document.Title,
            DocumentType = s.Document.DocumentType,
            DocumentPriority = s.Document.Priority,
            DocumentStatus = s.Document.Status,
            StepOrder = s.StepOrder,
            StageNumber = s.StageNumber,
            TotalStages = stageCounts.TryGetValue(s.DocumentId, out var total) ? total : 1,
            ExecutionMode = s.ExecutionMode,
            StepTitle = s.StepTitle,
            ActionType = s.ActionType,
            ApproverUserId = s.ApproverUserId,
            ApproverFullName = s.ApproverUser.FullName,
            CreatedByUserName = s.Document.CreatedByUser.FullName,
            AssignedAt = s.Document.UpdatedAt
        }).ToList();
    }

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> SetupWorkflowAsync(
        int documentId,
        SetupWorkflowRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents
            .Include(d => d.ApprovalSteps)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        if (document is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        if (request.Steps.Count == 0)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Ən azı 1 razılaşdırma mərhələsi əlavə edilməlidir.");
        }

        var approverIds = request.Steps.Select(s => s.ApproverUserId).Distinct().ToList();
        var validApprovers = await _db.Users
            .Where(u => u.IsActive && approverIds.Contains(u.Id))
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        if (validApprovers.Count != approverIds.Count)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Seçilmiş əməkdaşlardan biri tapılmadı və ya deaktivdir.");
        }

        if (document.ApprovalSteps.Count > 0)
        {
            _db.DocumentApprovalSteps.RemoveRange(document.ApprovalSteps);
        }

        var globalParallel = string.Equals(request.ExecutionMode?.Trim(), "Parallel", StringComparison.OrdinalIgnoreCase);

        // Normalize stage numbers sequentially (1, 2, 3...) while preserving parallel groups
        var rawStages = new List<int>(request.Steps.Count);
        for (var i = 0; i < request.Steps.Count; i++)
        {
            var stage = globalParallel
                ? 1
                : (request.Steps[i].StageNumber.HasValue && request.Steps[i].StageNumber!.Value > 0
                    ? request.Steps[i].StageNumber!.Value
                    : i + 1);
            rawStages.Add(stage);
        }

        var distinctSortedStages = rawStages.Distinct().OrderBy(x => x).ToList();
        var stageMap = distinctSortedStages
            .Select((orig, idx) => new { orig, normalized = idx + 1 })
            .ToDictionary(x => x.orig, x => x.normalized);

        var normalizedStages = rawStages.Select(s => stageMap[s]).ToList();
        var stageMemberCounts = normalizedStages
            .GroupBy(s => s)
            .ToDictionary(g => g.Key, g => g.Count());

        var now = DateTime.UtcNow;
        var newSteps = new List<DocumentApprovalStep>();

        for (var i = 0; i < request.Steps.Count; i++)
        {
            var item = request.Steps[i];
            var stageNum = normalizedStages[i];
            var isParallelStage = stageMemberCounts[stageNum] > 1;
            var actionType = NormalizeActionType(item.ActionType);

            newSteps.Add(new DocumentApprovalStep
            {
                DocumentId = document.Id,
                StepOrder = i + 1,
                StageNumber = stageNum,
                ExecutionMode = isParallelStage ? "Parallel" : "Sequential",
                StepTitle = item.StepTitle.Trim(),
                ActionType = actionType,
                ApproverUserId = item.ApproverUserId,
                Status = stageNum == 1 ? "Aktiv" : "Gözləyir",
                CreatedByUserId = currentUserId,
                CreatedAt = now
            });
        }

        _db.DocumentApprovalSteps.AddRange(newSteps);

        var firstStageSteps = newSteps.Where(s => s.StageNumber == 1).ToList();
        var oldStatus = document.Status;
        document.Status = "Razılaşdırmada";
        document.AssignedToUserId = firstStageSteps[0].ApproverUserId;
        document.CurrentVersion += 1;
        document.UpdatedAt = now;
        document.QrCodeValue = DocumentService.BuildQrCodePayload(
            document.RegistrationNumber,
            document.RegistrationDate,
            document.DocumentType,
            document.Direction,
            document.Status,
            document.CurrentVersion);

        var routeSummary = string.Join(" → ",
            newSteps
                .GroupBy(s => s.StageNumber)
                .OrderBy(g => g.Key)
                .Select(g =>
                {
                    var items = string.Join(" + ", g.Select(s => $"{s.StepTitle} ({s.ActionType})"));
                    return g.Count() > 1
                        ? $"Mərhələ {g.Key} [Paralel]: {items}"
                        : $"Mərhələ {g.Key}: {items}";
                }));

        _db.DocumentVersions.Add(new DocumentVersion
        {
            DocumentId = document.Id,
            VersionNumber = document.CurrentVersion,
            Title = document.Title,
            Content = document.Content,
            DocumentType = document.DocumentType,
            Direction = document.Direction,
            Category = document.Category,
            NomenclatureCode = document.NomenclatureCode,
            Status = document.Status,
            Priority = document.Priority,
            ChangeNote = $"Çoxmərhələli marşrut başladıldı: {routeSummary}",
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.WorkflowCreated,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowCreated),
            VersionNumber = document.CurrentVersion,
            OldStatus = oldStatus,
            NewStatus = document.Status,
            Details = $"Marşrut təyin edildi ({newSteps.Count} iştirakçı): {routeSummary}",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        // Notify ONLY Stage 1 active participant(s) — never notify waiting stages
        foreach (var activeStep in firstStageSteps)
        {
            await _notificationService.NotifyUserAsync(
                userId: activeStep.ApproverUserId,
                title: $"İndi sizin növbənizdir: {document.RegistrationNumber}",
                message: $"\"{document.Title}\" sənədi üzrə Mərhələ {activeStep.StageNumber} — '{activeStep.StepTitle}' ({activeStep.ActionType}) əməliyyatı üçün növbə sizdədir.",
                type: activeStep.ActionType == "İmza" ? "Signature" : "Approval",
                documentId: document.Id,
                actionUrl: $"/documents/{document.Id}",
                cancellationToken: cancellationToken);
        }

        var steps = await LoadStepsAsync(document.Id, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status201Created, steps);
    }

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> DecideStepAsync(
        int documentId,
        int stepId,
        ApprovalDecisionRequest request,
        int currentUserId,
        string currentUserRole,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents
            .Include(d => d.ApprovalSteps)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        if (document is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var step = document.ApprovalSteps.FirstOrDefault(s => s.Id == stepId);
        if (step is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Marşrut mərhələsi tapılmadı.");
        }

        if (step.Status != "Aktiv")
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yalnız hazırda növbədə olan ('Aktiv') mərhələ üzrə qərar verilə bilər.");
        }

        var isAuthorized = step.ApproverUserId == currentUserId ||
                           string.Equals(currentUserRole, "Admin", StringComparison.OrdinalIgnoreCase);

        if (!isAuthorized)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Bu mərhələ üzrə yalnız növbədə olan məsul əməkdaş (və ya Admin) qərar verə bilər.");
        }

        var decision = request.Decision.Trim();
        var isApprove = string.Equals(decision, "Approve", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(decision, "Review", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(decision, "Sign", StringComparison.OrdinalIgnoreCase);
        var isReject = string.Equals(decision, "Reject", StringComparison.OrdinalIgnoreCase);

        if (!isApprove && !isReject)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Qərar 'Approve' və ya 'Reject' olmalıdır.");
        }

        if (isReject && string.IsNullOrWhiteSpace(request.Comment))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Geri qaytarma / imtina zamanı əsaslandırma qeydi mütləq daxil edilməlidir.");
        }

        if (isApprove && step.ActionType == "İmza" && !request.UseDigitalSignature)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "'İmza' mərhələsi üçün Elektron İmza (SİMA / Asan İmza) ilə təsdiq tələb olunur.");
        }

        var now = DateTime.UtcNow;
        var oldDocStatus = document.Status;
        step.Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim();
        step.DecisionAt = now;

        if (isApprove)
        {
            if (request.UseDigitalSignature)
            {
                var provider = DocumentConstants.SignatureProviders.Contains(request.SignatureProvider?.Trim())
                    ? request.SignatureProvider!.Trim()
                    : "SİMA";

                if (string.IsNullOrWhiteSpace(request.VerificationCode) || request.VerificationCode.Trim().Length < 4)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: $"{provider} təsdiq kodu ən azı 4 simvol olmalıdır.");
                }

                var (certSerial, signatureHash) = GenerateMockDigitalSignature(
                    document,
                    step,
                    currentUserId,
                    provider,
                    request.SignerIdentifier,
                    now);

                step.IsDigitallySigned = true;
                step.SignatureProvider = provider;
                step.SignerIdentifier = string.IsNullOrWhiteSpace(request.SignerIdentifier)
                    ? $"USR-{currentUserId}"
                    : request.SignerIdentifier.Trim();
                step.CertificateSerial = certSerial;
                step.SignatureHash = signatureHash;
                step.SignedAt = now;
                step.Status = "İmzalandı";
            }
            else if (step.ActionType == "Rəy")
            {
                step.Status = "Rəy verildi";
            }
            else
            {
                step.Status = "Təsdiqləndi";
            }

            var auditAction = step.IsDigitallySigned
                ? DocumentConstants.AuditActions.WorkflowSigned
                : step.ActionType == "Rəy"
                    ? DocumentConstants.AuditActions.WorkflowReviewed
                    : DocumentConstants.AuditActions.WorkflowApproved;

            var commentSuffix = string.IsNullOrWhiteSpace(step.Comment)
                ? string.Empty
                : $" | Şərh: {step.Comment}";

            var signSuffix = step.IsDigitallySigned
                ? $" | {step.SignatureProvider} Sertifikat: {step.CertificateSerial} | SHA-256: {step.SignatureHash?[..16]}..."
                : string.Empty;

            // Check if other parallel peers in the SAME StageNumber are still active
            var remainingPeersInStage = document.ApprovalSteps
                .Where(s => s.StageNumber == step.StageNumber && s.Id != step.Id && s.Status == "Aktiv")
                .ToList();

            if (remainingPeersInStage.Count > 0)
            {
                document.AssignedToUserId = remainingPeersInStage[0].ApproverUserId;
                document.UpdatedAt = now;

                _db.AuditLogs.Add(new AuditLog
                {
                    DocumentId = document.Id,
                    UserId = currentUserId,
                    Action = auditAction,
                    ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(auditAction),
                    VersionNumber = document.CurrentVersion,
                    OldStatus = oldDocStatus,
                    NewStatus = document.Status,
                    Details = $"Mərhələ {step.StageNumber} ({step.StepTitle} / {step.ActionType}) tamamlandı ({step.Status}){signSuffix}{commentSuffix}. Paralel qrupda daha {remainingPeersInStage.Count} əməkdaşın qərarı gözlənilir.",
                    IpAddress = ipAddress,
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(cancellationToken);
            }
            else
            {
                // Current stage completely finished — find next waiting or returned stage
                var nextStageNumber = document.ApprovalSteps
                    .Where(s => s.StageNumber > step.StageNumber && (s.Status == "Gözləyir" || s.Status == "Geri qaytarıldı"))
                    .OrderBy(s => s.StageNumber)
                    .Select(s => (int?)s.StageNumber)
                    .FirstOrDefault();

                if (nextStageNumber.HasValue)
                {
                    var nextStageSteps = document.ApprovalSteps
                        .Where(s => s.StageNumber == nextStageNumber.Value && (s.Status == "Gözləyir" || s.Status == "Geri qaytarıldı"))
                        .OrderBy(s => s.StepOrder)
                        .ToList();

                    foreach (var nextStep in nextStageSteps)
                    {
                        nextStep.Status = "Aktiv";
                        nextStep.ReturnTarget = null;
                        nextStep.DecisionAt = null;
                    }

                    document.AssignedToUserId = nextStageSteps[0].ApproverUserId;
                    document.UpdatedAt = now;

                    var nextNames = string.Join(", ", nextStageSteps.Select(s => $"{s.StepTitle} ({s.ActionType})"));

                    _db.AuditLogs.Add(new AuditLog
                    {
                        DocumentId = document.Id,
                        UserId = currentUserId,
                        Action = auditAction,
                        ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(auditAction),
                        VersionNumber = document.CurrentVersion,
                        OldStatus = oldDocStatus,
                        NewStatus = document.Status,
                        Details = $"Mərhələ {step.StageNumber} ({step.StepTitle}) — {step.Status}{signSuffix}{commentSuffix}. Növbəti mərhələ aktivləşdirildi: {nextNames}.",
                        IpAddress = ipAddress,
                        CreatedAt = now
                    });

                    await _db.SaveChangesAsync(cancellationToken);

                    foreach (var nextStep in nextStageSteps)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId: nextStep.ApproverUserId,
                            title: $"İndi sizin növbənizdir: {document.RegistrationNumber}",
                            message: $"\"{document.Title}\" sənədi üzrə Mərhələ {nextStep.StageNumber} — '{nextStep.StepTitle}' ({nextStep.ActionType}) üçün növbə sizdədir.",
                            type: nextStep.ActionType == "İmza" ? "Signature" : "Approval",
                            documentId: document.Id,
                            actionUrl: $"/documents/{document.Id}",
                            cancellationToken: cancellationToken);
                    }
                }
                else
                {
                    // ALL stages completed -> Document automatically becomes "Təsdiqləndi / İmzalandı"
                    document.Status = FinalApprovedStatus;
                    document.CurrentVersion += 1;
                    document.UpdatedAt = now;
                    document.QrCodeValue = DocumentService.BuildQrCodePayload(
                        document.RegistrationNumber,
                        document.RegistrationDate,
                        document.DocumentType,
                        document.Direction,
                        document.Status,
                        document.CurrentVersion);

                    _db.DocumentVersions.Add(new DocumentVersion
                    {
                        DocumentId = document.Id,
                        VersionNumber = document.CurrentVersion,
                        Title = document.Title,
                        Content = document.Content,
                        DocumentType = document.DocumentType,
                        Direction = document.Direction,
                        Category = document.Category,
                        NomenclatureCode = document.NomenclatureCode,
                        Status = document.Status,
                        Priority = document.Priority,
                        ChangeNote = $"Bütün razılıq və imza mərhələləri tamamlandı ({step.StepTitle}){signSuffix}",
                        CreatedByUserId = currentUserId,
                        CreatedAt = now
                    });

                    _db.AuditLogs.Add(new AuditLog
                    {
                        DocumentId = document.Id,
                        UserId = currentUserId,
                        Action = auditAction,
                        ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(auditAction),
                        VersionNumber = document.CurrentVersion,
                        OldStatus = oldDocStatus,
                        NewStatus = document.Status,
                        Details = $"Yekun mərhələ ({step.StepTitle}) tamamlandı ({step.Status}){signSuffix}{commentSuffix}. Sənəd '{FinalApprovedStatus}' statusuna keçdi və arxiv/qeydiyyata hazırdır.",
                        IpAddress = ipAddress,
                        CreatedAt = now
                    });

                    await _db.SaveChangesAsync(cancellationToken);

                    if (document.CreatedByUserId != currentUserId)
                    {
                        await _notificationService.NotifyUserAsync(
                            userId: document.CreatedByUserId,
                            title: $"Sənəd təsdiqləndi və imzalandı: {document.RegistrationNumber}",
                            message: $"\"{document.Title}\" sənədi bütün mərhələlərdən uğurla keçdi və '{FinalApprovedStatus}' statusunu aldı.",
                            type: step.IsDigitallySigned ? "Signature" : "Approval",
                            documentId: document.Id,
                            actionUrl: $"/documents/{document.Id}",
                            cancellationToken: cancellationToken);
                    }
                }
            }
        }
        else
        {
            // Reject / Return — either to PreviousStage or to Creator
            var wantsPreviousStage = string.Equals(request.ReturnTarget?.Trim(), "PreviousStage", StringComparison.OrdinalIgnoreCase);
            var previousStageNumber = wantsPreviousStage
                ? document.ApprovalSteps
                    .Where(s => s.StageNumber < step.StageNumber)
                    .OrderByDescending(s => s.StageNumber)
                    .Select(s => (int?)s.StageNumber)
                    .FirstOrDefault()
                : null;

            if (previousStageNumber.HasValue)
            {
                step.Status = "Geri qaytarıldı";
                step.ReturnTarget = "PreviousStage";

                // Pause any parallel peers in the current stage back to waiting
                foreach (var peer in document.ApprovalSteps.Where(s => s.StageNumber == step.StageNumber && s.Id != step.Id && s.Status == "Aktiv"))
                {
                    peer.Status = "Gözləyir";
                }

                // Re-activate previous stage steps so they can revise and re-approve
                var prevSteps = document.ApprovalSteps
                    .Where(s => s.StageNumber == previousStageNumber.Value)
                    .OrderBy(s => s.StepOrder)
                    .ToList();

                foreach (var prev in prevSteps)
                {
                    prev.Status = "Aktiv";
                    prev.DecisionAt = null;
                    prev.IsDigitallySigned = false;
                    prev.SignatureProvider = null;
                    prev.SignerIdentifier = null;
                    prev.CertificateSerial = null;
                    prev.SignatureHash = null;
                    prev.SignedAt = null;
                }

                // Reset current step to Gözləyir? No, keep Geri qaytarıldı visible until previous stage re-approves,
                // wait: when previous stage approves again, nextStageNumber looks for "Gözləyir" OR "Geri qaytarıldı"!
                // Let's handle that cleanly: keep step.Status = "Geri qaytarıldı" on the rejected step and allow re-activation!
                // Actually, let's check nextStageNumber query above: let's include "Geri qaytarıldı" in re-activatable statuses!
                document.Status = "Razılaşdırmada";
                document.AssignedToUserId = prevSteps[0].ApproverUserId;
                document.CurrentVersion += 1;
                document.UpdatedAt = now;
                document.QrCodeValue = DocumentService.BuildQrCodePayload(
                    document.RegistrationNumber,
                    document.RegistrationDate,
                    document.DocumentType,
                    document.Direction,
                    document.Status,
                    document.CurrentVersion);

                _db.DocumentVersions.Add(new DocumentVersion
                {
                    DocumentId = document.Id,
                    VersionNumber = document.CurrentVersion,
                    Title = document.Title,
                    Content = document.Content,
                    DocumentType = document.DocumentType,
                    Direction = document.Direction,
                    Category = document.Category,
                    NomenclatureCode = document.NomenclatureCode,
                    Status = document.Status,
                    Priority = document.Priority,
                    ChangeNote = $"Mərhələ {step.StageNumber} ({step.StepTitle}) sənədi Mərhələ {previousStageNumber.Value}-ə geri qaytardı: {step.Comment}",
                    CreatedByUserId = currentUserId,
                    CreatedAt = now
                });

                _db.AuditLogs.Add(new AuditLog
                {
                    DocumentId = document.Id,
                    UserId = currentUserId,
                    Action = DocumentConstants.AuditActions.WorkflowReturned,
                    ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowReturned),
                    VersionNumber = document.CurrentVersion,
                    OldStatus = oldDocStatus,
                    NewStatus = document.Status,
                    Details = $"Mərhələ {step.StageNumber} ({step.StepTitle}) sənədi əvvəlki mərhələyə (Mərhələ {previousStageNumber.Value}) geri qaytardı. Səbəb: {step.Comment}",
                    IpAddress = ipAddress,
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(cancellationToken);

                foreach (var prev in prevSteps)
                {
                    await _notificationService.NotifyUserAsync(
                        userId: prev.ApproverUserId,
                        title: $"Sənəd əvvəlki mərhələyə geri qaytarıldı: {document.RegistrationNumber}",
                        message: $"\"{document.Title}\" sənədi '{step.StepTitle}' tərəfindən yenidən baxılması üçün sizə geri qaytarıldı. Səbəb: {step.Comment}",
                        type: "Approval",
                        documentId: document.Id,
                        actionUrl: $"/documents/{document.Id}",
                        cancellationToken: cancellationToken);
                }
            }
            else
            {
                // Return to Creator -> Document returns to Qaralama
                step.Status = "Geri qaytarıldı";
                step.ReturnTarget = "Creator";

                foreach (var other in document.ApprovalSteps.Where(s =>
                    s.Id != step.Id && (s.Status == "Gözləyir" || s.Status == "Aktiv")))
                {
                    other.Status = "Ləğv edildi";
                }

                document.Status = "Qaralama";
                document.AssignedToUserId = document.CreatedByUserId;
                document.CurrentVersion += 1;
                document.UpdatedAt = now;
                document.QrCodeValue = DocumentService.BuildQrCodePayload(
                    document.RegistrationNumber,
                    document.RegistrationDate,
                    document.DocumentType,
                    document.Direction,
                    document.Status,
                    document.CurrentVersion);

                _db.DocumentVersions.Add(new DocumentVersion
                {
                    DocumentId = document.Id,
                    VersionNumber = document.CurrentVersion,
                    Title = document.Title,
                    Content = document.Content,
                    DocumentType = document.DocumentType,
                    Direction = document.Direction,
                    Category = document.Category,
                    NomenclatureCode = document.NomenclatureCode,
                    Status = document.Status,
                    Priority = document.Priority,
                    ChangeNote = $"Mərhələ {step.StageNumber} ({step.StepTitle}) sənədi yaradana geri qaytardı: {step.Comment}",
                    CreatedByUserId = currentUserId,
                    CreatedAt = now
                });

                _db.AuditLogs.Add(new AuditLog
                {
                    DocumentId = document.Id,
                    UserId = currentUserId,
                    Action = DocumentConstants.AuditActions.WorkflowRejected,
                    ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowRejected),
                    VersionNumber = document.CurrentVersion,
                    OldStatus = oldDocStatus,
                    NewStatus = document.Status,
                    Details = $"Mərhələ {step.StageNumber} ({step.StepTitle}) sənədi yaradana geri qaytardı. Səbəb: {step.Comment}",
                    IpAddress = ipAddress,
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(cancellationToken);

                if (document.CreatedByUserId != currentUserId)
                {
                    await _notificationService.NotifyUserAsync(
                        userId: document.CreatedByUserId,
                        title: $"Sənəd geri qaytarıldı: {document.RegistrationNumber}",
                        message: $"\"{document.Title}\" sənədi '{step.StepTitle}' mərhələsində geri qaytarıldı. Səbəb: {step.Comment}",
                        type: "Approval",
                        documentId: document.Id,
                        actionUrl: $"/documents/{document.Id}",
                        cancellationToken: cancellationToken);
                }
            }
        }

        var updatedSteps = await LoadStepsAsync(document.Id, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status200OK, updatedSteps);
    }

    public static (string CertificateSerial, string SignatureHash) GenerateMockDigitalSignature(
        Document document,
        DocumentApprovalStep step,
        int signerUserId,
        string provider,
        string? signerIdentifier,
        DateTime signedAtUtc)
    {
        var contentHashBytes = SHA256.HashData(Encoding.UTF8.GetBytes($"{document.Title}|{document.Content}"));
        var contentHashHex = Convert.ToHexString(contentHashBytes);

        var payload = $"{document.Id}|{document.RegistrationNumber}|v{document.CurrentVersion}|STAGE:{step.StageNumber}|STEP:{step.StepOrder}|USER:{signerUserId}|PROV:{provider}|ID:{signerIdentifier}|TIME:{signedAtUtc:O}|CONTENT:{contentHashHex}";
        var sigHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(payload))).ToLowerInvariant();

        var providerCode = provider == "Asan İmza" ? "ASAN" : "SIMA";
        var certSerial = $"AZ-DGK-{providerCode}-{signedAtUtc:yyyy}-{sigHash[..8].ToUpperInvariant()}";

        return (certSerial, sigHash);
    }

    private static string NormalizeActionType(string? raw)
    {
        var value = raw?.Trim() ?? string.Empty;
        return value switch
        {
            "Razılıq" or "Approve" => "Razılıq",
            "Rəy" or "Rəy/Məlumat" or "Review" => "Rəy",
            "İmza" or "Sign" => "İmza",
            "Viza" or "Razılaşdırma" or "Təsdiq" => value,
            _ => "Razılıq"
        };
    }

    private async Task<IReadOnlyList<ApprovalStepDto>> LoadStepsAsync(int documentId, CancellationToken cancellationToken)
    {
        var steps = await _db.DocumentApprovalSteps
            .AsNoTracking()
            .Include(s => s.ApproverUser).ThenInclude(u => u.Role)
            .Include(s => s.ApproverUser).ThenInclude(u => u.Department)
            .Where(s => s.DocumentId == documentId)
            .OrderBy(s => s.StageNumber)
            .ThenBy(s => s.StepOrder)
            .ToListAsync(cancellationToken);

        return steps.Select(s => new ApprovalStepDto
        {
            Id = s.Id,
            DocumentId = s.DocumentId,
            StepOrder = s.StepOrder,
            StageNumber = s.StageNumber,
            ExecutionMode = s.ExecutionMode,
            StepTitle = s.StepTitle,
            ActionType = s.ActionType,
            ApproverUserId = s.ApproverUserId,
            ApproverFullName = s.ApproverUser.FullName,
            ApproverEmail = s.ApproverUser.Email,
            ApproverRole = s.ApproverUser.Role.Name,
            ApproverDepartmentCode = s.ApproverUser.Department.Code,
            Status = s.Status,
            Comment = s.Comment,
            ReturnTarget = s.ReturnTarget,
            DecisionAt = s.DecisionAt,
            IsDigitallySigned = s.IsDigitallySigned,
            SignatureProvider = s.SignatureProvider,
            SignerIdentifier = s.SignerIdentifier,
            CertificateSerial = s.CertificateSerial,
            SignatureHash = s.SignatureHash,
            SignedAt = s.SignedAt,
            CreatedAt = s.CreatedAt
        }).ToList();
    }
}

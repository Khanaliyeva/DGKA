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
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> ForwardDocumentAsync(int documentId, ForwardDocumentRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> AddWorkflowStepAsync(int documentId, AddWorkflowStepRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> UpdateWorkflowStepAsync(int documentId, int stepId, UpdateWorkflowStepRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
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

        if (document.CreatedByUserId != currentUserId)
        {
            if (document.ApprovalSteps.Count > 0)
            {
                return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                    false,
                    StatusCodes.Status403Forbidden,
                    ErrorMessage: "Mövcud marşrutu tam yenidən qurmaq yalnız sənədin müəllifinə icazə verilir. Yeni mərhələ əlavə etmək üçün 'Marşruta mərhələ əlavə et' funksiyasından istifadə edin.");
            }

            if (document.AssignedToUserId != currentUserId)
            {
                return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                    false,
                    StatusCodes.Status403Forbidden,
                    ErrorMessage: "Bu sənəd üzrə marşrut başlatmaq üçün müəllif və ya ilkin məsul icraçı olmalısınız.");
            }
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

        if (document.AssignedToUserId.HasValue)
        {
            foreach (var item in request.Steps)
            {
                if (item.ApproverUserId == document.AssignedToUserId.Value &&
                    !string.IsNullOrWhiteSpace(item.ActionType) &&
                    NormalizeActionType(item.ActionType) != "Razılıq")
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "Yekun məsul şəxs mərhələsi üçün əməliyyat növü mütləq 'Razılıq' olmalıdır.");
                }
            }
        }

        if (document.ApprovalSteps.Count > 0)
        {
            _db.DocumentApprovalSteps.RemoveRange(document.ApprovalSteps);
        }

        for (var i = 0; i < request.Steps.Count; i++)
        {
            var item = request.Steps[i];
            var stageNum = normalizedStages[i];
            var isParallelStage = stageMemberCounts[stageNum] > 1;
            var actionType = document.AssignedToUserId.HasValue && item.ApproverUserId == document.AssignedToUserId.Value
                ? "Razılıq"
                : NormalizeActionType(item.ActionType);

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
        var maxStageNumber = newSteps.Max(s => s.StageNumber);
        var finalStageSteps = newSteps.Where(s => s.StageNumber == maxStageNumber).ToList();
        var oldStatus = document.Status;
        document.Status = "Razılaşdırmada";
        // Yekun məsul şəxs artıq təyin edilibsə və marşrutda varsa qorunur; əks halda son mərhələnin iştirakçısı götürülür
        if (!document.AssignedToUserId.HasValue ||
            !newSteps.Any(s => s.ApproverUserId == document.AssignedToUserId.Value))
        {
            document.AssignedToUserId = finalStageSteps[^1].ApproverUserId;
        }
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

        // Marşrut aktivləşəndə bildiriş 1-ci aktiv mərhələyə göndərilir
        // (ara mərhələ varsa ona, yoxdursa birbaşa Yekun məsul şəxsə).
        // Növbəti mərhələlər öz növbəsi çatanda (DecideStepAsync) bildiriş alacaq.
        foreach (var activeStep in firstStageSteps)
        {
            var isAssignedTurn = document.AssignedToUserId.HasValue &&
                                 activeStep.ApproverUserId == document.AssignedToUserId.Value;
            await _notificationService.NotifyUserAsync(
                userId: activeStep.ApproverUserId,
                title: isAssignedTurn
                    ? $"Yekun məsul şəxs növbəsi sizdədir: {document.RegistrationNumber}"
                    : $"İndi sizin növbənizdir: {document.RegistrationNumber}",
                message: $"\"{document.Title}\" sənədi üzrə Mərhələ {activeStep.StageNumber} — '{activeStep.StepTitle}' ({activeStep.ActionType}) əməliyyatı üçün növbə sizdədir.",
                type: activeStep.ActionType == "İmza"
                    ? "Signature"
                    : activeStep.ActionType == "Məlumatlandırma"
                        ? "Document"
                        : "Approval",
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

        if (step.ApproverUserId != currentUserId)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Bu mərhələ üzrə yalnız həmin mərhələyə təyin olunmuş məsul əməkdaş qərar verə bilər.");
        }

        var decision = request.Decision?.Trim() ?? string.Empty;
        var isApproveDecision = string.Equals(decision, "Approve", StringComparison.OrdinalIgnoreCase);
        var isReviewDecision = string.Equals(decision, "Review", StringComparison.OrdinalIgnoreCase);
        var isSignDecision = string.Equals(decision, "Sign", StringComparison.OrdinalIgnoreCase);
        var isNotifyDecision = string.Equals(decision, "Notify", StringComparison.OrdinalIgnoreCase) ||
                               string.Equals(decision, "Acknowledge", StringComparison.OrdinalIgnoreCase);
        var isReject = string.Equals(decision, "Reject", StringComparison.OrdinalIgnoreCase);

        if (!isApproveDecision && !isReviewDecision && !isSignDecision && !isNotifyDecision && !isReject)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yanlış qərar növü. İcazə verilən dəyərlər: Approve, Review, Sign, Notify, Reject.");
        }

        var normalizedAction = NormalizeActionType(step.ActionType);

        if (normalizedAction == "Məlumatlandırma")
        {
            if (isReject)
            {
                return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                    false,
                    StatusCodes.Status400BadRequest,
                    ErrorMessage: "'Məlumatlandırma' mərhələsində rədd etmə və ya geri qaytarma əməliyyatı mümkün deyil.");
            }

            if (request.UseDigitalSignature)
            {
                return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                    false,
                    StatusCodes.Status400BadRequest,
                    ErrorMessage: "'Məlumatlandırma' mərhələsində elektron imza tələb olunmur və tətbiq edilə bilməz.");
            }

            if (!isNotifyDecision)
            {
                return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                    false,
                    StatusCodes.Status400BadRequest,
                    ErrorMessage: "'Məlumatlandırma' mərhələsi üçün yalnız 'Məlumatı qəbul etdim' (Notify) əməliyyatı icazəlidir.");
            }
        }
        else if (normalizedAction == "İmza")
        {
            if (!isReject)
            {
                if (!isSignDecision || !request.UseDigitalSignature)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "'İmza' mərhələsi üçün yalnız Elektron İmza (SİMA / Asan İmza) ilə imzalama (Sign) və ya geri qaytarma (Reject) icazəlidir.");
                }

                if (string.IsNullOrWhiteSpace(request.SignerIdentifier) || request.SignerIdentifier.Trim().Length < 4)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "Elektron imza üçün FİN kod / Mobil ID ən azı 4 simvol olmalıdır.");
                }
            }
        }
        else if (normalizedAction == "Rəy")
        {
            if (!isReject)
            {
                if (request.UseDigitalSignature)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "'Rəy' mərhələsində elektron imza tətbiq edilmir; yalnız 'Rəyi təsdiqlə' (Review) və ya 'Geri qaytar' (Reject) icazəlidir.");
                }

                if (!isReviewDecision)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "'Rəy' mərhələsi üçün yalnız 'Rəyi təsdiqlə' (Review) və ya 'Geri qaytar' (Reject) əməliyyatı icazəlidir.");
                }
            }
        }
        else
        {
            // Razılıq (Approve) və legacy Viza/Razılaşdırma/Təsdiq — Elektron İmza MƏCBURİDİR
            if (!isReject)
            {
                if (!isApproveDecision && !isSignDecision)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "'Razılıq' mərhələsi üçün yalnız Elektron İmza ilə 'Razılıq ver' (Approve) və ya 'Rədd et / Geri qaytar' (Reject) əməliyyatı icazəlidir.");
                }

                if (!request.UseDigitalSignature)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "'Razılıq' mərhələsini təsdiqləmək üçün Elektron İmza (SİMA / Asan İmza) mütləq tələb olunur.");
                }

                if (string.IsNullOrWhiteSpace(request.SignerIdentifier) || request.SignerIdentifier.Trim().Length < 4)
                {
                    return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                        false,
                        StatusCodes.Status400BadRequest,
                        ErrorMessage: "Elektron imza üçün FİN kod / Mobil ID ən azı 4 simvol olmalıdır.");
                }
            }
        }

        if (normalizedAction != "Məlumatlandırma" && string.IsNullOrWhiteSpace(request.Comment))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: isReject
                    ? "Geri qaytarma / imtina zamanı əsaslandırma qeydi mütləq daxil edilməlidir."
                    : "Təsdiq, rəy və ya imza əməliyyatı üçün rəy mətni mütləq daxil edilməlidir.");
        }

        var isPositiveCompletion = !isReject;
        var now = DateTime.UtcNow;
        var oldDocStatus = document.Status;
        step.Comment = string.IsNullOrWhiteSpace(request.Comment)
            ? (normalizedAction == "Məlumatlandırma" ? "Tanış oldum / Məlumatı qəbul etdim" : null)
            : request.Comment.Trim();
        step.DecisionAt = now;

        if (isPositiveCompletion)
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
                step.Status = normalizedAction == "İmza" ? "İmzalandı" : "Təsdiqləndi";
            }
            else if (normalizedAction == "Məlumatlandırma")
            {
                step.Status = "Tanış olundu";
            }
            else if (normalizedAction == "Rəy")
            {
                step.Status = "Rəy verildi";
            }
            else
            {
                step.Status = "Təsdiqləndi";
            }

            var auditAction = normalizedAction == "İmza"
                ? DocumentConstants.AuditActions.WorkflowSigned
                : normalizedAction == "Məlumatlandırma"
                    ? DocumentConstants.AuditActions.WorkflowNotified
                    : normalizedAction == "Rəy"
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

                    document.CurrentVersion += 1;
                    document.UpdatedAt = now;
                    document.QrCodeValue = DocumentService.BuildQrCodePayload(
                        document.RegistrationNumber,
                        document.RegistrationDate,
                        document.DocumentType,
                        document.Direction,
                        document.Status,
                        document.CurrentVersion);

                    var nextNames = string.Join(", ", nextStageSteps.Select(s => $"{s.StepTitle} ({s.ActionType})"));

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
                        ChangeNote = $"Mərhələ {step.StageNumber} ({step.StepTitle}) — {step.Status}{signSuffix}. Növbəti: {nextNames}",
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
                        Details = $"Mərhələ {step.StageNumber} ({step.StepTitle}) — {step.Status}{signSuffix}{commentSuffix}. Növbəti mərhələ aktivləşdirildi: {nextNames}.",
                        IpAddress = ipAddress,
                        CreatedAt = now
                    });

                    await _db.SaveChangesAsync(cancellationToken);

                    var notifiedNextIds = new HashSet<int>();
                    foreach (var nextStep in nextStageSteps)
                    {
                        notifiedNextIds.Add(nextStep.ApproverUserId);
                        var isAssignedPersonTurn = document.AssignedToUserId.HasValue &&
                                                   nextStep.ApproverUserId == document.AssignedToUserId.Value;
                        await _notificationService.NotifyUserAsync(
                            userId: nextStep.ApproverUserId,
                            title: isAssignedPersonTurn
                                ? $"Yekun məsul şəxs növbəsi sizdədir: {document.RegistrationNumber}"
                                : $"İndi sizin növbənizdir: {document.RegistrationNumber}",
                            message: isAssignedPersonTurn
                                ? $"\"{document.Title}\" sənədi üzrə yekun məsul şəxs mərhələsi ('{nextStep.StepTitle}' — {nextStep.ActionType}) üçün növbə sizdədir."
                                : $"\"{document.Title}\" sənədi üzrə Mərhələ {nextStep.StageNumber} — '{nextStep.StepTitle}' ({nextStep.ActionType}) üçün növbə sizdədir.",
                            type: nextStep.ActionType == "İmza"
                                ? "Signature"
                                : nextStep.ActionType == "Məlumatlandırma"
                                    ? "Document"
                                    : "Approval",
                            documentId: document.Id,
                            actionUrl: $"/documents/{document.Id}",
                            cancellationToken: cancellationToken);
                    }

                    if (document.CreatedByUserId != currentUserId && !notifiedNextIds.Contains(document.CreatedByUserId))
                    {
                        await _notificationService.NotifyUserAsync(
                            userId: document.CreatedByUserId,
                            title: $"Marşrut mərhələsi tamamlandı: {document.RegistrationNumber}",
                            message: $"\"{document.Title}\" sənədində Mərhələ {step.StageNumber} ('{step.StepTitle}') tamamlandı ({step.Status}) və növbəti mərhələyə ({nextNames}) ötürüldü.",
                            type: step.IsDigitallySigned ? "Signature" : "Approval",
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

                var notifiedPrevIds = new HashSet<int>();
                foreach (var prev in prevSteps)
                {
                    notifiedPrevIds.Add(prev.ApproverUserId);
                    await _notificationService.NotifyUserAsync(
                        userId: prev.ApproverUserId,
                        title: $"Sənəd əvvəlki mərhələyə geri qaytarıldı: {document.RegistrationNumber}",
                        message: $"\"{document.Title}\" sənədi '{step.StepTitle}' tərəfindən yenidən baxılması üçün sizə geri qaytarıldı. Səbəb: {step.Comment}",
                        type: "Approval",
                        documentId: document.Id,
                        actionUrl: $"/documents/{document.Id}",
                        cancellationToken: cancellationToken);
                }

                if (document.CreatedByUserId != currentUserId && !notifiedPrevIds.Contains(document.CreatedByUserId))
                {
                    await _notificationService.NotifyUserAsync(
                        userId: document.CreatedByUserId,
                        title: $"Sənəd əvvəlki mərhələyə geri qaytarıldı: {document.RegistrationNumber}",
                        message: $"\"{document.Title}\" sənədi Mərhələ {step.StageNumber} ('{step.StepTitle}') tərəfindən Mərhələ {previousStageNumber.Value}-ə geri qaytarıldı. Səbəb: {step.Comment}",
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

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> ForwardDocumentAsync(
        int documentId,
        ForwardDocumentRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Note))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yönləndirmə qeydi / səbəbi mütləq daxil edilməlidir.");
        }

        if (request.TargetUserId == currentUserId)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Sənədi özünüzə yönləndirə bilməzsiniz. Başqa əməkdaş seçin.");
        }

        var document = await _db.Documents
            .Include(d => d.ApprovalSteps)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        if (document is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var myActiveStep = document.ApprovalSteps
            .Where(s => s.Status == "Aktiv" && s.ApproverUserId == currentUserId)
            .OrderBy(s => s.StageNumber)
            .ThenBy(s => s.StepOrder)
            .FirstOrDefault();

        var canForward = myActiveStep is not null ||
                         document.AssignedToUserId == currentUserId ||
                         document.CreatedByUserId == currentUserId;

        if (!canForward)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Sənədi yalnız cari mərhələdəki məsul şəxs, təyin edilmiş icraçı və ya sənədin müəllifi yönləndirə bilər.");
        }

        var targetUser = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == request.TargetUserId && u.IsActive, cancellationToken);

        if (targetUser is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Seçilmiş hədəf əməkdaş tapılmadı və ya deaktivdir.");
        }

        var actor = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken);
        var actorName = actor?.FullName ?? $"İstifadəçi #{currentUserId}";

        var now = DateTime.UtcNow;
        var note = request.Note.Trim();
        var oldStatus = document.Status;
        string details;

        if (myActiveStep is not null)
        {
            myActiveStep.ApproverUserId = targetUser.Id;
            myActiveStep.Comment = $"Yönləndirildi ({actorName} → {targetUser.FullName}): {note}";
            if (document.AssignedToUserId == currentUserId)
            {
                document.AssignedToUserId = targetUser.Id;
            }
            details = $"Mərhələ {myActiveStep.StageNumber} ('{myActiveStep.StepTitle}' / {myActiveStep.ActionType}) {actorName} tərəfindən {targetUser.FullName} ({targetUser.Role.Name} / {targetUser.Department.Code}) əməkdaşına yönləndirildi. Qeyd: {note}";
        }
        else
        {
            document.AssignedToUserId = targetUser.Id;
            details = $"Sənəd üzrə məsul icraçı {actorName} tərəfindən {targetUser.FullName} ({targetUser.Role.Name} / {targetUser.Department.Code}) əməkdaşına yönləndirildi. Qeyd: {note}";
        }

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
            ChangeNote = details,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.WorkflowForwarded,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowForwarded),
            VersionNumber = document.CurrentVersion,
            OldStatus = oldStatus,
            NewStatus = document.Status,
            Details = details,
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        await _notificationService.NotifyUserAsync(
            userId: targetUser.Id,
            title: $"Sənəd sizə yönləndirildi: {document.RegistrationNumber}",
            message: $"\"{document.Title}\" sənədi {actorName} tərəfindən sizə yönləndirildi. Qeyd: {note}",
            type: myActiveStep?.ActionType == "İmza" ? "Signature" : "Approval",
            documentId: document.Id,
            actionUrl: $"/documents/{document.Id}",
            cancellationToken: cancellationToken);

        if (document.CreatedByUserId != currentUserId && document.CreatedByUserId != targetUser.Id)
        {
            await _notificationService.NotifyUserAsync(
                userId: document.CreatedByUserId,
                title: $"Sənəd başqa əməkdaşa yönləndirildi: {document.RegistrationNumber}",
                message: $"\"{document.Title}\" sənədi {actorName} tərəfindən {targetUser.FullName} əməkdaşına yönləndirildi.",
                type: "Document",
                documentId: document.Id,
                actionUrl: $"/documents/{document.Id}",
                cancellationToken: cancellationToken);
        }

        var steps = await LoadStepsAsync(document.Id, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status200OK, steps);
    }

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> AddWorkflowStepAsync(
        int documentId,
        AddWorkflowStepRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.StepTitle))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Mərhələ adı daxil edilməlidir.");
        }

        var document = await _db.Documents
            .Include(d => d.ApprovalSteps)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        if (document is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var hasActiveStep = document.ApprovalSteps.Any(s => s.Status == "Aktiv" && s.ApproverUserId == currentUserId);
        var canAddStep = hasActiveStep ||
                         document.AssignedToUserId == currentUserId ||
                         document.CreatedByUserId == currentUserId;

        if (!canAddStep)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Marşruta yeni mərhələ əlavə etmək üçün sənədin müəllifi, cari mərhələ iştirakçısı və ya təyin edilmiş icraçı olmalısınız.");
        }

        var targetUser = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == request.ApproverUserId && u.IsActive, cancellationToken);

        if (targetUser is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Seçilmiş əməkdaş tapılmadı və ya deaktivdir.");
        }

        var actor = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken);
        var actorName = actor?.FullName ?? $"İstifadəçi #{currentUserId}";

        var now = DateTime.UtcNow;
        var oldStatus = document.Status;
        var actionType = NormalizeActionType(request.ActionType);
        var stepTitle = request.StepTitle.Trim();
        var noteSuffix = string.IsNullOrWhiteSpace(request.Note) ? string.Empty : $" | Qeyd: {request.Note.Trim()}";

        var existingOrdered = document.ApprovalSteps
            .OrderBy(s => s.StageNumber)
            .ThenBy(s => s.StepOrder)
            .ToList();

        var requestedPosition = string.IsNullOrWhiteSpace(request.Position)
            ? "End"
            : request.Position.Trim();

        if (existingOrdered.Count > 0 &&
            document.AssignedToUserId.HasValue &&
            request.ApproverUserId == document.AssignedToUserId.Value &&
            existingOrdered.Any(s => s.ApproverUserId == document.AssignedToUserId.Value))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yekun məsul şəxs artıq marşrutda mövcuddur; təkrar əlavə edilə bilməz.");
        }

        int newStageNumber;
        int newStepOrder;
        string newStepStatus;

        if (existingOrdered.Count == 0)
        {
            newStageNumber = 1;
            newStepOrder = 1;
            newStepStatus = "Aktiv";
            document.Status = "Razılaşdırmada";
            document.AssignedToUserId ??= targetUser.Id;
        }
        else
        {
            var activeSteps = existingOrdered.Where(s => s.Status == "Aktiv").ToList();
            var anyActive = activeSteps.Count > 0;
            var maxStage = existingOrdered.Max(s => s.StageNumber);
            var anchorStage = document.AssignedToUserId.HasValue
                ? existingOrdered
                    .Where(s => s.ApproverUserId == document.AssignedToUserId.Value)
                    .Select(s => (int?)s.StageNumber)
                    .FirstOrDefault() ?? maxStage
                : maxStage;
            var anchorStageSteps = existingOrdered.Where(s => s.StageNumber == anchorStage).ToList();
            var anchorStageCompleted = anchorStageSteps.All(s => IsCompletedStepStatus(s.Status));
            var anchorStageIsActive = anchorStageSteps.Any(s => s.Status == "Aktiv");

            if (string.Equals(requestedPosition, "End", StringComparison.OrdinalIgnoreCase) || anchorStageCompleted)
            {
                newStageNumber = maxStage + 1;
                newStepOrder = existingOrdered.Max(s => s.StepOrder) + 1;
                newStepStatus = anyActive ? "Gözləyir" : "Aktiv";
                document.AssignedToUserId ??= targetUser.Id;
                if (!anyActive)
                {
                    document.Status = "Razılaşdırmada";
                }
            }
            else if (string.Equals(requestedPosition, "AfterActive", StringComparison.OrdinalIgnoreCase) && anyActive)
            {
                var maxActiveStage = activeSteps.Max(s => s.StageNumber);
                var insertAfterIndex = existingOrdered.FindLastIndex(s => s.StageNumber <= maxActiveStage);
                newStageNumber = maxActiveStage + 1;
                newStepOrder = insertAfterIndex + 2;
                newStepStatus = "Gözləyir";

                var toShift = existingOrdered.Skip(insertAfterIndex + 1).ToList();
                if (toShift.Count > 0)
                {
                    foreach (var s in toShift)
                    {
                        s.StepOrder += 1000;
                    }
                    await _db.SaveChangesAsync(cancellationToken);

                    foreach (var s in toShift)
                    {
                        s.StageNumber += 1;
                        s.StepOrder = s.StepOrder - 1000 + 1;
                    }
                }
            }
            else
            {
                // Yekun məsul şəxsdən əvvələ əlavə edilir
                var firstAnchorIndex = existingOrdered.FindIndex(s => s.StageNumber == anchorStage);
                newStageNumber = anchorStage;
                newStepOrder = firstAnchorIndex + 1;

                if (anchorStageIsActive)
                {
                    newStepStatus = "Aktiv";
                    foreach (var fs in anchorStageSteps)
                    {
                        if (fs.Status == "Aktiv")
                        {
                            fs.Status = "Gözləyir";
                        }
                    }
                }
                else
                {
                    newStepStatus = anyActive ? "Gözləyir" : "Aktiv";
                    if (!anyActive)
                    {
                        document.Status = "Razılaşdırmada";
                    }
                }

                var toShift = existingOrdered.Skip(firstAnchorIndex).ToList();
                if (toShift.Count > 0)
                {
                    foreach (var s in toShift)
                    {
                        s.StepOrder += 1000;
                    }
                    await _db.SaveChangesAsync(cancellationToken);

                    foreach (var s in toShift)
                    {
                        s.StageNumber += 1;
                        s.StepOrder = s.StepOrder - 1000 + 1;
                    }
                }
            }
        }

        var addedStep = new DocumentApprovalStep
        {
            DocumentId = document.Id,
            StepOrder = newStepOrder,
            StageNumber = newStageNumber,
            ExecutionMode = "Sequential",
            StepTitle = stepTitle,
            ActionType = actionType,
            ApproverUserId = targetUser.Id,
            Status = newStepStatus,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        };

        _db.DocumentApprovalSteps.Add(addedStep);

        document.CurrentVersion += 1;
        document.UpdatedAt = now;
        document.QrCodeValue = DocumentService.BuildQrCodePayload(
            document.RegistrationNumber,
            document.RegistrationDate,
            document.DocumentType,
            document.Direction,
            document.Status,
            document.CurrentVersion);

        var details = $"Marşruta yeni mərhələ əlavə edildi (Mərhələ {newStageNumber}: '{stepTitle}' — {actionType} → {targetUser.FullName} [{targetUser.Role.Name} / {targetUser.Department.Code}], əlavə edən: {actorName}){noteSuffix}";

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
            ChangeNote = details,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.WorkflowStepAdded,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowStepAdded),
            VersionNumber = document.CurrentVersion,
            OldStatus = oldStatus,
            NewStatus = document.Status,
            Details = details,
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        await _notificationService.NotifyUserAsync(
            userId: targetUser.Id,
            title: newStepStatus == "Aktiv"
                ? $"İndi sizin növbənizdir: {document.RegistrationNumber}"
                : $"Marşruta yeni mərhələ kimi əlavə edildiniz: {document.RegistrationNumber}",
            message: newStepStatus == "Aktiv"
                ? $"\"{document.Title}\" sənədi üzrə Mərhələ {newStageNumber} — '{stepTitle}' ({actionType}) üçün növbə sizdədir."
                : $"\"{document.Title}\" sənədinin marşrutuna {actorName} tərəfindən Mərhələ {newStageNumber} ('{stepTitle}' — {actionType}) kimi əlavə edildiniz. Növbəniz çatdıqda bildiriş alacaqsınız.",
            type: actionType == "İmza" ? "Signature" : "Approval",
            documentId: document.Id,
            actionUrl: $"/documents/{document.Id}",
            cancellationToken: cancellationToken);

        if (document.CreatedByUserId != currentUserId && document.CreatedByUserId != targetUser.Id)
        {
            await _notificationService.NotifyUserAsync(
                userId: document.CreatedByUserId,
                title: $"Marşruta yeni mərhələ əlavə edildi: {document.RegistrationNumber}",
                message: $"\"{document.Title}\" sənədinin marşrutuna {actorName} tərəfindən Mərhələ {newStageNumber} ('{stepTitle}' → {targetUser.FullName}) əlavə edildi.",
                type: "Approval",
                documentId: document.Id,
                actionUrl: $"/documents/{document.Id}",
                cancellationToken: cancellationToken);
        }

        var steps = await LoadStepsAsync(document.Id, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status201Created, steps);
    }

    public async Task<ServiceResult<IReadOnlyList<ApprovalStepDto>>> UpdateWorkflowStepAsync(
        int documentId,
        int stepId,
        UpdateWorkflowStepRequest request,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.StepTitle))
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Mərhələ adı daxil edilməlidir.");
        }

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

        if (IsCompletedStepStatus(step.Status) || step.Status == "Ləğv edildi")
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Artıq tamamlanmış və ya ləğv edilmiş mərhələ redaktə edilə bilməz.");
        }

        var isAuthorized = document.CreatedByUserId == currentUserId ||
                           document.AssignedToUserId == currentUserId ||
                           (step.Status == "Aktiv" && step.ApproverUserId == currentUserId);

        if (!isAuthorized)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Bu mərhələni redaktə etmək üçün sənədin müəllifi və ya səlahiyyətli icraçı olmalısınız.");
        }

        var targetUser = await _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.Department)
            .FirstOrDefaultAsync(u => u.Id == request.ApproverUserId && u.IsActive, cancellationToken);

        if (targetUser is null)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Seçilmiş əməkdaş tapılmadı və ya deaktivdir.");
        }

        var actor = await _db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken);
        var actorName = actor?.FullName ?? $"İstifadəçi #{currentUserId}";

        var oldTitle = step.StepTitle;
        var oldActionType = step.ActionType;
        var oldApproverId = step.ApproverUserId;

        var newTitle = request.StepTitle.Trim();
        var newActionType = NormalizeActionType(request.ActionType);
        var isAssignedStep = document.AssignedToUserId.HasValue &&
                             (oldApproverId == document.AssignedToUserId.Value ||
                              targetUser.Id == document.AssignedToUserId.Value);

        if (isAssignedStep && newActionType != "Razılıq")
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yekun məsul şəxs mərhələsi üçün əməliyyat növü mütləq 'Razılıq' olmalıdır.");
        }

        var now = DateTime.UtcNow;

        step.StepTitle = newTitle;
        step.ActionType = newActionType;
        step.ApproverUserId = targetUser.Id;

        if (document.AssignedToUserId == oldApproverId)
        {
            document.AssignedToUserId = targetUser.Id;
        }

        document.CurrentVersion += 1;
        document.UpdatedAt = now;
        document.QrCodeValue = DocumentService.BuildQrCodePayload(
            document.RegistrationNumber,
            document.RegistrationDate,
            document.DocumentType,
            document.Direction,
            document.Status,
            document.CurrentVersion);

        var details = $"Mərhələ {step.StageNumber} redaktə edildi ({actorName}): '{oldTitle}' ({oldActionType}) → '{newTitle}' ({newActionType}) | Məsul əməkdaş: {targetUser.FullName} ({targetUser.Role.Name} / {targetUser.Department.Code}).";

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
            ChangeNote = details,
            CreatedByUserId = currentUserId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.WorkflowStepUpdated,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.WorkflowStepUpdated),
            VersionNumber = document.CurrentVersion,
            OldStatus = document.Status,
            NewStatus = document.Status,
            Details = details,
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        if (targetUser.Id != oldApproverId || newActionType != oldActionType)
        {
            await _notificationService.NotifyUserAsync(
                userId: targetUser.Id,
                title: step.Status == "Aktiv"
                    ? $"İndi sizin növbənizdir: {document.RegistrationNumber}"
                    : $"Marşrut mərhələsi yeniləndi: {document.RegistrationNumber}",
                message: step.Status == "Aktiv"
                    ? $"\"{document.Title}\" sənədi üzrə Mərhələ {step.StageNumber} ('{newTitle}' — {newActionType}) üzrə növbə sizdədir."
                    : $"\"{document.Title}\" sənədinin marşrutunda Mərhələ {step.StageNumber} ('{newTitle}' — {newActionType}) sizin adınıza yeniləndi.",
                type: newActionType == "İmza" ? "Signature" : newActionType == "Məlumatlandırma" ? "Document" : "Approval",
                documentId: document.Id,
                actionUrl: $"/documents/{document.Id}",
                cancellationToken: cancellationToken);
        }

        if (document.CreatedByUserId != currentUserId && document.CreatedByUserId != targetUser.Id)
        {
            await _notificationService.NotifyUserAsync(
                userId: document.CreatedByUserId,
                title: $"Marşrut mərhələsi redaktə edildi: {document.RegistrationNumber}",
                message: $"\"{document.Title}\" sənədində Mərhələ {step.StageNumber} {actorName} tərəfindən yeniləndi: '{newTitle}' ({newActionType}) → {targetUser.FullName}.",
                type: "Approval",
                documentId: document.Id,
                actionUrl: $"/documents/{document.Id}",
                cancellationToken: cancellationToken);
        }

        var steps = await LoadStepsAsync(document.Id, cancellationToken);
        return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(true, StatusCodes.Status200OK, steps);
    }

    public static bool IsCompletedStepStatus(string? status) =>
        status is "Təsdiqləndi" or "İmzalandı" or "Rəy verildi" or "Tanış olundu";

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

    public static string NormalizeActionType(string? raw)
    {
        var value = raw?.Trim() ?? string.Empty;
        return value switch
        {
            "Razılıq" or "Approve" => "Razılıq",
            "Rəy" or "Rəy/Məlumat" or "Review" => "Rəy",
            "İmza" or "Sign" => "İmza",
            "Məlumatlandırma" or "Notify" or "Acknowledge" or "Məlumat" => "Məlumatlandırma",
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

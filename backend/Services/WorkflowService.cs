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
}

public class WorkflowService : IWorkflowService
{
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
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Ən azı 1 razılaşdırma addımı daxil edilməlidir.");
        }

        var approverIds = request.Steps.Select(s => s.ApproverUserId).Distinct().ToList();
        var validApprovers = await _db.Users
            .Where(u => u.IsActive && approverIds.Contains(u.Id))
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        if (validApprovers.Count != approverIds.Count)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Seçilmiş təsdiq edən əməkdaşlardan biri tapılmadı və ya deaktivdir.");
        }

        // Remove previous route steps before replacing with new route
        if (document.ApprovalSteps.Count > 0)
        {
            _db.DocumentApprovalSteps.RemoveRange(document.ApprovalSteps);
        }

        var now = DateTime.UtcNow;
        var newSteps = new List<DocumentApprovalStep>();

        for (var i = 0; i < request.Steps.Count; i++)
        {
            var item = request.Steps[i];
            var actionType = DocumentConstants.ApprovalActionTypes.Contains(item.ActionType.Trim())
                ? item.ActionType.Trim()
                : "Viza";

            newSteps.Add(new DocumentApprovalStep
            {
                DocumentId = document.Id,
                StepOrder = i + 1,
                StepTitle = item.StepTitle.Trim(),
                ActionType = actionType,
                ApproverUserId = item.ApproverUserId,
                Status = i == 0 ? "Aktiv" : "Gözləyir",
                CreatedByUserId = currentUserId,
                CreatedAt = now
            });
        }

        _db.DocumentApprovalSteps.AddRange(newSteps);

        var oldStatus = document.Status;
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

        var routeSummary = string.Join(" → ", newSteps.Select(s => $"{s.StepOrder}. {s.StepTitle} ({s.ActionType})"));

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
            ChangeNote = $"Razılaşdırma marşrutu başladıldı: {routeSummary}",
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
            Details = $"Ardıcıl marşrut təyin edildi: {routeSummary}",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        // Notify Step 1 approver
        var firstStep = newSteps[0];
        await _notificationService.NotifyUserAsync(
            userId: firstStep.ApproverUserId,
            title: $"Təsdiq sırası: {document.RegistrationNumber}",
            message: $"\"{document.Title}\" sənədi üzrə '{firstStep.StepTitle}' ({firstStep.ActionType}) mərhələsində təsdiqiniz gözlənilir.",
            type: "Approval",
            documentId: document.Id,
            actionUrl: $"/documents/{document.Id}",
            cancellationToken: cancellationToken);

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
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Marşrut addımı tapılmadı.");
        }

        if (step.Status != "Aktiv")
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yalnız 'Aktiv' statusunda olan mərhələ üzrə qərar verilə bilər.");
        }

        var isAuthorized = step.ApproverUserId == currentUserId ||
                           string.Equals(currentUserRole, "Admin", StringComparison.OrdinalIgnoreCase);

        if (!isAuthorized)
        {
            return new ServiceResult<IReadOnlyList<ApprovalStepDto>>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Bu mərhələ üzrə yalnız təyin edilmiş səlahiyyətli əməkdaş (və ya Admin) qərar verə bilər.");
        }

        var decision = request.Decision.Trim();
        var isApprove = string.Equals(decision, "Approve", StringComparison.OrdinalIgnoreCase);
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
                ErrorMessage: "İmtina zamanı əsaslandırma qeydi mütləq daxil edilməlidir.");
        }

        var now = DateTime.UtcNow;
        var oldDocStatus = document.Status;
        step.Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim();
        step.DecisionAt = now;

        if (isApprove)
        {
            step.Status = "Təsdiqləndi";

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
            }

            var nextStep = document.ApprovalSteps
                .OrderBy(s => s.StepOrder)
                .FirstOrDefault(s => s.StepOrder > step.StepOrder && s.Status == "Gözləyir");

            var auditAction = step.IsDigitallySigned
                ? DocumentConstants.AuditActions.WorkflowSigned
                : DocumentConstants.AuditActions.WorkflowApproved;

            var signSuffix = step.IsDigitallySigned
                ? $" | {step.SignatureProvider} Sertifikat: {step.CertificateSerial} | SHA-256: {step.SignatureHash?[..16]}..."
                : string.Empty;

            if (nextStep is not null)
            {
                nextStep.Status = "Aktiv";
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
                    Details = $"Addım {step.StepOrder} ({step.StepTitle}) təsdiqləndi{signSuffix}. Növbəti mərhələ: {nextStep.StepTitle}.",
                    IpAddress = ipAddress,
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(cancellationToken);

                await _notificationService.NotifyUserAsync(
                    userId: nextStep.ApproverUserId,
                    title: $"Təsdiq sırası: {document.RegistrationNumber}",
                    message: $"\"{document.Title}\" sənədi üzrə '{nextStep.StepTitle}' ({nextStep.ActionType}) addımında təsdiqiniz gözlənilir.",
                    type: step.IsDigitallySigned ? "Signature" : "Approval",
                    documentId: document.Id,
                    actionUrl: $"/documents/{document.Id}",
                    cancellationToken: cancellationToken);
            }
            else
            {
                // Final step approved -> Document becomes Təsdiqlənmiş
                document.Status = "Təsdiqlənmiş";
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
                    ChangeNote = $"Bütün marşrut mərhələləri tamamlandı ({step.StepTitle}){signSuffix}",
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
                    Details = $"Yekun addım ({step.StepTitle}) təsdiqləndi{signSuffix}. Sənəd 'Təsdiqlənmiş' statusuna keçdi.",
                    IpAddress = ipAddress,
                    CreatedAt = now
                });

                await _db.SaveChangesAsync(cancellationToken);

                if (document.CreatedByUserId != currentUserId)
                {
                    await _notificationService.NotifyUserAsync(
                        userId: document.CreatedByUserId,
                        title: $"Sənəd təsdiqləndi: {document.RegistrationNumber}",
                        message: $"\"{document.Title}\" sənədi bütün mərhələlərdən uğurla keçərək təsdiqləndi.",
                        type: step.IsDigitallySigned ? "Signature" : "Approval",
                        documentId: document.Id,
                        actionUrl: $"/documents/{document.Id}",
                        cancellationToken: cancellationToken);
                }
            }
        }
        else
        {
            // Rejected
            step.Status = "İmtina edildi";
            foreach (var pending in document.ApprovalSteps.Where(s => s.StepOrder > step.StepOrder && s.Status == "Gözləyir"))
            {
                pending.Status = "Ləğv edildi";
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
                ChangeNote = $"Marşrut imtina edildi ({step.StepTitle}): {step.Comment}",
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
                Details = $"Addım {step.StepOrder} ({step.StepTitle}) imtina edildi. Səbəb: {step.Comment}",
                IpAddress = ipAddress,
                CreatedAt = now
            });

            await _db.SaveChangesAsync(cancellationToken);

            if (document.CreatedByUserId != currentUserId)
            {
                await _notificationService.NotifyUserAsync(
                    userId: document.CreatedByUserId,
                    title: $"Sənəddən imtina edildi: {document.RegistrationNumber}",
                    message: $"\"{document.Title}\" sənədi '{step.StepTitle}' mərhələsində imtina edildi. Əsaslandırma: {step.Comment}",
                    type: "Approval",
                    documentId: document.Id,
                    actionUrl: $"/documents/{document.Id}",
                    cancellationToken: cancellationToken);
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

        var payload = $"{document.Id}|{document.RegistrationNumber}|v{document.CurrentVersion}|STEP:{step.StepOrder}|USER:{signerUserId}|PROV:{provider}|ID:{signerIdentifier}|TIME:{signedAtUtc:O}|CONTENT:{contentHashHex}";
        var sigHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(payload))).ToLowerInvariant();

        var providerCode = provider == "Asan İmza" ? "ASAN" : "SIMA";
        var certSerial = $"AZ-DGK-{providerCode}-{signedAtUtc:yyyy}-{sigHash[..8].ToUpperInvariant()}";

        return (certSerial, sigHash);
    }

    private async Task<IReadOnlyList<ApprovalStepDto>> LoadStepsAsync(int documentId, CancellationToken cancellationToken)
    {
        var steps = await _db.DocumentApprovalSteps
            .AsNoTracking()
            .Include(s => s.ApproverUser).ThenInclude(u => u.Role)
            .Include(s => s.ApproverUser).ThenInclude(u => u.Department)
            .Where(s => s.DocumentId == documentId)
            .OrderBy(s => s.StepOrder)
            .ToListAsync(cancellationToken);

        return steps.Select(s => new ApprovalStepDto
        {
            Id = s.Id,
            DocumentId = s.DocumentId,
            StepOrder = s.StepOrder,
            StepTitle = s.StepTitle,
            ActionType = s.ActionType,
            ApproverUserId = s.ApproverUserId,
            ApproverFullName = s.ApproverUser.FullName,
            ApproverEmail = s.ApproverUser.Email,
            ApproverRole = s.ApproverUser.Role.Name,
            ApproverDepartmentCode = s.ApproverUser.Department.Code,
            Status = s.Status,
            Comment = s.Comment,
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

using System.Globalization;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using DgkEsd.Api.Data;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;
using PdfSharpCore.Pdf;
using PdfSharpCore.Pdf.IO;
using QuestPDF.Drawing;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using EsdDocument = DgkEsd.Api.Models.Document;
using QuestDocument = QuestPDF.Fluent.Document;

namespace DgkEsd.Api.Services;

public sealed record QrTokenValidationResult(
    bool IsValid,
    int DocumentId,
    int IssuedByUserId,
    int DocumentVersion,
    string? ErrorMessage = null
);

public sealed record PdfExportResult(
    byte[] PdfBytes,
    string FileName,
    int MergedPdfAttachmentCount,
    int EmbeddedImageAttachmentCount,
    int ListedOtherAttachmentCount
);

public interface IPdfExportService
{
    string? ResolvePublicBaseUrl();
    string GenerateQrToken(int documentId, int issuedByUserId, int documentVersion);
    QrTokenValidationResult ValidateQrToken(string? token, int expectedDocumentId);
    Task<ServiceResult<PdfExportResult>> GenerateDocumentPdfAsync(
        int documentId,
        int auditUserId,
        bool openedViaQr,
        bool isDownload,
        string? ipAddress,
        CancellationToken cancellationToken = default);
}

public class PdfExportService : IPdfExportService
{
    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".png", ".jpg", ".jpeg", ".webp"
    };

    private static readonly CultureInfo AzCulture = CultureInfo.InvariantCulture;
    private static readonly object FontInitLock = new();
    private static bool _fontsInitialized;

    private readonly AppDbContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly IConfiguration _configuration;
    private readonly ILogger<PdfExportService> _logger;

    public PdfExportService(
        AppDbContext db,
        IWebHostEnvironment env,
        IConfiguration configuration,
        ILogger<PdfExportService> logger)
    {
        _db = db;
        _env = env;
        _configuration = configuration;
        _logger = logger;
    }

    public static bool IsConfidential(string? priority, bool securityRestricted) =>
        securityRestricted ||
        string.Equals(priority?.Trim(), "Məxfi", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(priority?.Trim(), "Maxfi", StringComparison.OrdinalIgnoreCase);

    public string? ResolvePublicBaseUrl()
    {
        var configured = _configuration["QrPdf:PublicBaseUrl"]?.Trim();
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return configured.TrimEnd('/');
        }

        var lanIp = TryDetectLanIpv4Address();
        if (string.IsNullOrWhiteSpace(lanIp))
        {
            return null;
        }

        var port = _configuration.GetValue("QrPdf:Port", 5000);
        if (port <= 0 || port > 65535) port = 5000;
        return $"http://{lanIp}:{port}";
    }

    public string GenerateQrToken(int documentId, int issuedByUserId, int documentVersion)
    {
        var lifetimeDays = _configuration.GetValue("QrPdf:TokenLifetimeDays", 30);
        if (lifetimeDays < 1) lifetimeDays = 30;

        var expiresUnix = DateTimeOffset.UtcNow.AddDays(lifetimeDays).ToUnixTimeSeconds();
        var payload = $"{documentId}:{issuedByUserId}:{documentVersion}:{expiresUnix}";
        var payloadBytes = Encoding.UTF8.GetBytes(payload);
        var signatureBytes = ComputeHmac(payloadBytes);

        return $"{Base64UrlEncode(payloadBytes)}.{Base64UrlEncode(signatureBytes)}";
    }

    public QrTokenValidationResult ValidateQrToken(string? token, int expectedDocumentId)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return new QrTokenValidationResult(false, 0, 0, 0, "QR doğrulama tokeni daxil edilməyib.");
        }

        var parts = token.Trim().Split('.');
        if (parts.Length != 2)
        {
            return new QrTokenValidationResult(false, 0, 0, 0, "QR doğrulama tokeninin formatı yanlışdır.");
        }

        byte[] payloadBytes;
        byte[] providedSigBytes;
        try
        {
            payloadBytes = Base64UrlDecode(parts[0]);
            providedSigBytes = Base64UrlDecode(parts[1]);
        }
        catch
        {
            return new QrTokenValidationResult(false, 0, 0, 0, "QR doğrulama tokeni oxuna bilmədi.");
        }

        var expectedSigBytes = ComputeHmac(payloadBytes);
        if (providedSigBytes.Length != expectedSigBytes.Length ||
            !CryptographicOperations.FixedTimeEquals(providedSigBytes, expectedSigBytes))
        {
            return new QrTokenValidationResult(false, 0, 0, 0, "QR doğrulama imzası etibarsızdır.");
        }

        var payloadText = Encoding.UTF8.GetString(payloadBytes);
        var fields = payloadText.Split(':');
        if (fields.Length != 4 ||
            !int.TryParse(fields[0], out var docId) ||
            !int.TryParse(fields[1], out var issuedByUserId) ||
            !int.TryParse(fields[2], out var version) ||
            !long.TryParse(fields[3], out var expiresUnix))
        {
            return new QrTokenValidationResult(false, 0, 0, 0, "QR token məlumatları natamamdır.");
        }

        if (docId != expectedDocumentId)
        {
            return new QrTokenValidationResult(false, docId, issuedByUserId, version, "QR tokeni bu sənəd üçün etibarlı deyil.");
        }

        if (DateTimeOffset.UtcNow.ToUnixTimeSeconds() > expiresUnix)
        {
            return new QrTokenValidationResult(false, docId, issuedByUserId, version, "QR doğrulama tokeninin etibarlılıq müddəti bitib.");
        }

        return new QrTokenValidationResult(true, docId, issuedByUserId, version);
    }

    public async Task<ServiceResult<PdfExportResult>> GenerateDocumentPdfAsync(
        int documentId,
        int auditUserId,
        bool openedViaQr,
        bool isDownload,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var auditUserActive = await _db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == auditUserId && u.IsActive, cancellationToken);

        if (!auditUserActive)
        {
            return new ServiceResult<PdfExportResult>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Bu sənədin PDF çıxarışı üçün istifadəçi səlahiyyəti etibarlı deyil.");
        }

        var document = await _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .Include(d => d.CreatedByUser).ThenInclude(u => u.Role)
            .Include(d => d.AssignedToUser!).ThenInclude(u => u.Role)
            .FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

        if (document is null)
        {
            return new ServiceResult<PdfExportResult>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        if (IsConfidential(document.Priority, document.SecurityRestricted))
        {
            return new ServiceResult<PdfExportResult>(
                false,
                StatusCodes.Status403Forbidden,
                ErrorMessage: "Məxfi sənədlər üçün QR kod və PDF çıxarışı təhlükəsizlik siyasətinə əsasən qadağandır.");
        }

        // Load workflow steps and attachments via dedicated, strictly filtered queries for this documentId only
        var orderedSteps = await _db.DocumentApprovalSteps
            .AsNoTracking()
            .Include(s => s.ApproverUser).ThenInclude(u => u.Role)
            .Include(s => s.ApproverUser).ThenInclude(u => u.Department)
            .Where(s => s.DocumentId == documentId)
            .OrderBy(s => s.StageNumber)
            .ThenBy(s => s.StepOrder)
            .ToListAsync(cancellationToken);

        var orderedAttachments = await _db.DocumentAttachments
            .AsNoTracking()
            .Include(a => a.UploadedByUser)
            .Where(a => a.DocumentId == documentId)
            .OrderBy(a => a.UploadedAt)
            .ThenBy(a => a.Id)
            .ToListAsync(cancellationToken);

        var uploadRoot = _configuration["FileStorage:UploadRoot"] ?? "uploads";
        var expectedDocFolder = Path.GetFullPath(
            Path.Combine(_env.ContentRootPath, uploadRoot, "documents", documentId.ToString()));
        var expectedDocFolderPrefix = expectedDocFolder.EndsWith(Path.DirectorySeparatorChar)
            ? expectedDocFolder
            : expectedDocFolder + Path.DirectorySeparatorChar;

        var pdfAttachments = new List<(DocumentAttachment Meta, string PhysicalPath)>();
        var imageAttachments = new List<(DocumentAttachment Meta, byte[] Bytes)>();
        var attachmentStatusMap = new Dictionary<int, string>();

        foreach (var att in orderedAttachments)
        {
            if (att.DocumentId != documentId)
            {
                continue;
            }

            var physicalPath = Path.GetFullPath(ResolveAttachmentPath(att.RelativePath));
            var isWithinDocFolder = physicalPath.StartsWith(expectedDocFolderPrefix, StringComparison.OrdinalIgnoreCase);
            var exists = isWithinDocFolder && File.Exists(physicalPath);
            var ext = att.FileExtension ?? Path.GetExtension(att.OriginalFileName);

            if (!exists)
            {
                attachmentStatusMap[att.Id] = "Fayl diskdə tapılmadı (yalnız qeyd)";
                continue;
            }

            if (string.Equals(ext, ".pdf", StringComparison.OrdinalIgnoreCase))
            {
                pdfAttachments.Add((att, physicalPath));
                attachmentStatusMap[att.Id] = "PDF səhifələri ardıcıl birləşdirilib";
            }
            else if (ImageExtensions.Contains(ext))
            {
                try
                {
                    var imgBytes = await File.ReadAllBytesAsync(physicalPath, cancellationToken);
                    imageAttachments.Add((att, imgBytes));
                    attachmentStatusMap[att.Id] = "Şəkil ayrıca səhifə kimi əlavə edilib";
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Could not read image attachment {AttachmentId} for PDF export", att.Id);
                    attachmentStatusMap[att.Id] = "Şəkil oxuna bilmədi (siyahıda qeyd edilib)";
                }
            }
            else
            {
                attachmentStatusMap[att.Id] = "Fayl reyestr siyahısında qeyd edilib";
            }
        }

        var generatedAt = DateTime.UtcNow;
        EnsureFontsRegistered();
        var basePdfBytes = BuildBaseDocumentPdf(
            document,
            orderedSteps,
            orderedAttachments,
            imageAttachments,
            attachmentStatusMap,
            generatedAt);

        var (finalPdfBytes, mergedPdfCount) = MergePdfAttachments(basePdfBytes, pdfAttachments);
        var otherCount = orderedAttachments.Count - mergedPdfCount - imageAttachments.Count;
        if (otherCount < 0) otherCount = 0;

        // Write audit log for PDF export / QR scan
        var auditAction = openedViaQr
            ? DocumentConstants.AuditActions.QrPdfOpened
            : DocumentConstants.AuditActions.PdfExported;

        var modeLabel = openedViaQr
            ? "QR kod skanı (imzalı token)"
            : isDownload
                ? "PDF yükləmə"
                : "PDF önizləmə";

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = auditUserId,
            Action = auditAction,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(auditAction),
            VersionNumber = document.CurrentVersion,
            OldStatus = document.Status,
            NewStatus = document.Status,
            Details = $"{modeLabel} — {document.RegistrationNumber} (v{document.CurrentVersion}). Əlavələr: {mergedPdfCount} PDF birləşdirildi, {imageAttachments.Count} şəkil səhifəsi, {otherCount} digər fayl qeyd edildi.",
            IpAddress = ipAddress,
            CreatedAt = generatedAt
        });

        await _db.SaveChangesAsync(cancellationToken);

        var safeReg = SanitizeFileName(document.RegistrationNumber);
        var fileName = $"{safeReg}_v{document.CurrentVersion}.pdf";

        return new ServiceResult<PdfExportResult>(
            true,
            StatusCodes.Status200OK,
            new PdfExportResult(
                finalPdfBytes,
                fileName,
                mergedPdfCount,
                imageAttachments.Count,
                otherCount));
    }

    private byte[] BuildBaseDocumentPdf(
        EsdDocument doc,
        List<DocumentApprovalStep> steps,
        List<DocumentAttachment> allAttachments,
        List<(DocumentAttachment Meta, byte[] Bytes)> imageAttachments,
        Dictionary<int, string> attachmentStatusMap,
        DateTime generatedAtUtc)
    {
        var navyColor = "#0B1F3A";
        var goldColor = "#C8A24A";
        var slateText = "#334155";
        var mutedText = "#64748B";
        var borderColor = "#CBD5E1";
        var lightBg = "#F8FAFC";

        var questDoc = QuestDocument.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(36);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontFamily("Lato").FontSize(10).FontColor("#0F172A"));

                // Page Header
                page.Header().Column(col =>
                {
                    col.Item().Background(navyColor).PaddingVertical(10).PaddingHorizontal(14).Row(row =>
                    {
                        row.RelativeItem().Column(left =>
                        {
                            left.Item().Text("AZƏRBAYCAN RESPUBLİKASI DÖVLƏT GÖMRÜK KOMİTƏSİ")
                                .FontSize(9.5f).Bold().FontColor(goldColor);
                            left.Item().PaddingTop(2).Text("ELEKTRON SƏNƏD DÖVRİYYƏSİ (ESD) • RƏSMİ SƏNƏD ÇIXARIŞI")
                                .FontSize(8.5f).FontColor(Colors.White);
                        });

                        row.ConstantItem(130).AlignRight().AlignMiddle().Column(right =>
                        {
                            right.Item().AlignRight().Text(doc.RegistrationNumber)
                                .FontSize(10.5f).Bold().FontColor(Colors.White);
                            right.Item().AlignRight().Text($"Versiya: v{doc.CurrentVersion}")
                                .FontSize(8.5f).FontColor(goldColor);
                        });
                    });

                    col.Item().Height(2).Background(goldColor);
                    col.Item().PaddingBottom(8);
                });

                // Main Content Flow: (a) Metadata + Workflow/Signatures -> (b) Title -> (c) Content -> (d) Attachments
                page.Content().Column(col =>
                {
                    col.Spacing(10);

                    // ==================== (a) SƏNƏD KARTI MƏLUMATLARI ====================
                    col.Item().Text("1. SƏNƏD KARTI MƏLUMATLARI")
                        .FontSize(10).Bold().FontColor(navyColor);

                    col.Item().Border(1).BorderColor(borderColor).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.ConstantColumn(125);
                            cols.RelativeColumn();
                            cols.ConstantColumn(115);
                            cols.RelativeColumn();
                        });

                        void AddMetaRow(string k1, string v1, string k2, string v2)
                        {
                            table.Cell().Background(lightBg).BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                .Padding(6).Text(k1).FontSize(8.5f).Bold().FontColor(slateText);
                            table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                .Padding(6).Text(v1).FontSize(8.5f);
                            table.Cell().Background(lightBg).BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                .Padding(6).Text(k2).FontSize(8.5f).Bold().FontColor(slateText);
                            table.Cell().BorderBottom(0.5f).BorderColor(borderColor)
                                .Padding(6).Text(v2).FontSize(8.5f);
                        }

                        var senderText = string.Equals(doc.Direction, "Daxil olan", StringComparison.OrdinalIgnoreCase) &&
                                         !string.IsNullOrWhiteSpace(doc.ExternalSender)
                            ? $"{doc.ExternalSender} (Xarici mənbə)"
                            : string.IsNullOrWhiteSpace(doc.ExternalSender)
                                ? $"{doc.SenderDepartment.Code} — {doc.SenderDepartment.Name}"
                                : $"{doc.SenderDepartment.Code} — {doc.SenderDepartment.Name} (Xarici: {doc.ExternalSender})";

                        var baseReceiverLabel = !string.IsNullOrWhiteSpace(doc.CustomReceiverDepartment)
                            ? doc.CustomReceiverDepartment
                            : $"{doc.ReceiverDepartment.Code} — {doc.ReceiverDepartment.Name}";

                        var receiverText = string.IsNullOrWhiteSpace(doc.ExternalReceiver)
                            ? baseReceiverLabel
                            : $"{baseReceiverLabel} (Xarici: {doc.ExternalReceiver})";

                        var nomenclatureText = string.IsNullOrWhiteSpace(doc.NomenclatureCode)
                            ? (doc.Category ?? "—")
                            : string.IsNullOrWhiteSpace(doc.Category)
                                ? doc.NomenclatureCode
                                : $"{doc.NomenclatureCode} — {doc.Category}";

                        var finalAssigneeText = doc.AssignedToUser is null
                            ? "Təyin edilməyib"
                            : $"{doc.AssignedToUser.FullName} ({doc.AssignedToUser.Role?.Name ?? "Əməkdaş"})";

                        AddMetaRow(
                            "Qeydiyyat nömrəsi", doc.RegistrationNumber,
                            "Qeydiyyat tarixi", FormatDate(doc.RegistrationDate));
                        AddMetaRow(
                            "Sənəd növü", doc.DocumentType,
                            "İstiqamət", string.IsNullOrWhiteSpace(doc.DispatchActionType)
                                ? doc.Direction
                                : $"{doc.Direction} ({doc.DispatchActionType})");
                        AddMetaRow(
                            "Cari status", doc.Status,
                            "Vaciblik dərəcəsi", doc.Priority);
                        AddMetaRow(
                            "Cari versiya", $"v{doc.CurrentVersion}",
                            "Son icra tarixi", doc.DueDate.HasValue ? FormatDate(doc.DueDate.Value) : "Müəyyən edilməyib");
                        AddMetaRow(
                            "Göndərən", senderText,
                            "Alan", receiverText);
                        AddMetaRow(
                            "Sənədi yaradan", $"{doc.CreatedByUser.FullName} ({doc.CreatedByUser.Role.Name})",
                            "Yekun məsul şəxs", finalAssigneeText);
                        AddMetaRow(
                            "Nomenklatura / Kat.", nomenclatureText,
                            "Barkod / Yenilənmə", $"{doc.BarcodeValue} • {FormatDateTime(doc.UpdatedAt)}");
                    });

                    if (doc.IsArchived || doc.Status == "Arxiv")
                    {
                        col.Item().Background("#EEF2FF").Border(1).BorderColor("#C7D2FE").Padding(8).Column(arx =>
                        {
                            arx.Item().Text("Elektron Arxiv Qeydi").FontSize(9).Bold().FontColor("#312E81");
                            arx.Item().Text(
                                $"Qovluq: {doc.ArchiveFolderCode ?? doc.NomenclatureCode ?? "ARX-00"} | Saxlanma müddəti: {doc.RetentionYears ?? 5} il | Arxiv tarixi: {(doc.ArchivedAt.HasValue ? FormatDate(doc.ArchivedAt.Value) : "—")} | Səbəb: {doc.ArchiveReason ?? "—"}")
                                .FontSize(8.5f).FontColor("#3730A3");
                        });
                    }

                    // ==================== MARŞRUT VƏ ELEKTRON İMZA XÜLASƏSİ ====================
                    col.Item().PaddingTop(2).Text("2. MARŞRUT VƏ ELEKTRON İMZA XÜLASƏSİ")
                        .FontSize(10).Bold().FontColor(navyColor);

                    if (steps.Count == 0)
                    {
                        col.Item().Background(lightBg).Border(0.5f).BorderColor(borderColor).Padding(8)
                            .Text("Bu sənəd üzrə çoxmərhələli razılıq/imza marşrutu təyin edilməyib.")
                            .FontSize(8.5f).FontColor(mutedText);
                    }
                    else
                    {
                        var maxStage = steps.Max(s => s.StageNumber);
                        col.Item().Border(1).BorderColor(borderColor).Table(table =>
                        {
                            table.ColumnsDefinition(cols =>
                            {
                                cols.ConstantColumn(28);
                                cols.RelativeColumn(1.4f);
                                cols.RelativeColumn(1.6f);
                                cols.ConstantColumn(75);
                                cols.ConstantColumn(75);
                                cols.RelativeColumn(1.7f);
                            });

                            table.Header(header =>
                            {
                                static void AddHeaderCell(TableCellDescriptor h, string title, string bg)
                                {
                                    h.Cell().Background(bg).Padding(5)
                                        .Text(title).FontSize(8).Bold().FontColor(Colors.White);
                                }

                                AddHeaderCell(header, "№", navyColor);
                                AddHeaderCell(header, "Mərhələ", navyColor);
                                AddHeaderCell(header, "Məsul əməkdaş", navyColor);
                                AddHeaderCell(header, "Əməliyyat", navyColor);
                                AddHeaderCell(header, "Status", navyColor);
                                AddHeaderCell(header, "Tarix / Rəy / İmza", navyColor);
                            });

                            foreach (var step in steps)
                            {
                                var isFinal = doc.AssignedToUserId.HasValue &&
                                              step.ApproverUserId == doc.AssignedToUserId.Value;

                                var stageLabel = isFinal
                                    ? $"{step.StepTitle} [Yekun məsul şəxs]"
                                    : step.StepTitle;

                                var noteParts = new List<string>();
                                if (step.DecisionAt.HasValue)
                                {
                                    noteParts.Add(FormatDateTime(step.DecisionAt.Value));
                                }
                                if (!string.IsNullOrWhiteSpace(step.Comment))
                                {
                                    noteParts.Add($"Rəy: {step.Comment}");
                                }
                                if (step.IsDigitallySigned)
                                {
                                    var shortHash = !string.IsNullOrEmpty(step.SignatureHash) && step.SignatureHash.Length > 16
                                        ? step.SignatureHash[..16] + "..."
                                        : step.SignatureHash ?? "";
                                    noteParts.Add($"İmza: {step.SignatureProvider} ({step.CertificateSerial}) SHA-256: {shortHash}");
                                }

                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).AlignCenter().Text(step.StageNumber.ToString(AzCulture)).FontSize(8).Bold();
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(stageLabel).FontSize(8);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text($"{step.ApproverUser.FullName}\n{step.ApproverUser.Role.Name} ({step.ApproverUser.Department.Code})").FontSize(7.5f);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(step.ActionType).FontSize(8);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(step.Status).FontSize(8).Bold();
                                table.Cell().BorderBottom(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(noteParts.Count > 0 ? string.Join("\n", noteParts) : "—").FontSize(7.5f).FontColor(slateText);
                            }
                        });
                    }

                    // ==================== (b) SƏNƏDİN BAŞLIĞI ====================
                    col.Item().PaddingTop(4).Text("3. SƏNƏDİN BAŞLIĞI")
                        .FontSize(10).Bold().FontColor(navyColor);

                    col.Item().Background(lightBg).Border(1).BorderColor(borderColor).Padding(10).Column(titleBox =>
                    {
                        titleBox.Item().Text(doc.Title).FontSize(12.5f).Bold().FontColor(navyColor);
                        if (!string.IsNullOrWhiteSpace(doc.Description))
                        {
                            titleBox.Item().PaddingTop(4).Text($"Qısa xülasə: {doc.Description}")
                                .FontSize(9).Italic().FontColor(slateText);
                        }
                    });

                    // ==================== (c) SƏNƏDİN RƏSMİ MƏZMUNU ====================
                    col.Item().PaddingTop(4).Text("4. SƏNƏDİN RƏSMİ MƏZMUNU")
                        .FontSize(10).Bold().FontColor(navyColor);

                    col.Item().Border(1).BorderColor(borderColor).Padding(12)
                        .Text(doc.Content)
                        .FontSize(10)
                        .LineHeight(1.45f)
                        .FontColor("#0F172A");

                    // ==================== (d) ƏLAVƏ SƏNƏDLƏR ====================
                    col.Item().PaddingTop(4).Text($"5. ƏLAVƏ SƏNƏDLƏR ({allAttachments.Count})")
                        .FontSize(10).Bold().FontColor(navyColor);

                    if (allAttachments.Count == 0)
                    {
                        col.Item().Background(lightBg).Border(0.5f).BorderColor(borderColor).Padding(8)
                            .Text("Bu sənədə əlavə edilmiş fayl yoxdur.")
                            .FontSize(8.5f).FontColor(mutedText);
                    }
                    else
                    {
                        col.Item().Border(1).BorderColor(borderColor).Table(table =>
                        {
                            table.ColumnsDefinition(cols =>
                            {
                                cols.ConstantColumn(24);
                                cols.RelativeColumn(2.1f);
                                cols.ConstantColumn(55);
                                cols.ConstantColumn(60);
                                cols.RelativeColumn(1.5f);
                                cols.RelativeColumn(1.5f);
                            });

                            table.Header(h =>
                            {
                                h.Cell().Background(navyColor).Padding(5).Text("№").FontSize(8).Bold().FontColor(Colors.White);
                                h.Cell().Background(navyColor).Padding(5).Text("Fayl adı").FontSize(8).Bold().FontColor(Colors.White);
                                h.Cell().Background(navyColor).Padding(5).Text("Format").FontSize(8).Bold().FontColor(Colors.White);
                                h.Cell().Background(navyColor).Padding(5).Text("Ölçü").FontSize(8).Bold().FontColor(Colors.White);
                                h.Cell().Background(navyColor).Padding(5).Text("SHA-256 Hash").FontSize(8).Bold().FontColor(Colors.White);
                                h.Cell().Background(navyColor).Padding(5).Text("PDF çıxarışında statusu").FontSize(8).Bold().FontColor(Colors.White);
                            });

                            for (var i = 0; i < allAttachments.Count; i++)
                            {
                                var att = allAttachments[i];
                                var shortHash = !string.IsNullOrEmpty(att.Sha256Hash) && att.Sha256Hash.Length > 20
                                    ? att.Sha256Hash[..20] + "..."
                                    : att.Sha256Hash ?? "—";
                                var statusNote = attachmentStatusMap.TryGetValue(att.Id, out var note)
                                    ? note
                                    : "Qeyd edilib";

                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).AlignCenter().Text((i + 1).ToString(AzCulture)).FontSize(8);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text($"{att.OriginalFileName}\nYükləyən: {att.UploadedByUser.FullName} ({FormatDateTime(att.UploadedAt)})").FontSize(7.5f);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text((att.FileExtension ?? "").TrimStart('.').ToUpperInvariant()).FontSize(8).Bold();
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(FormatFileSize(att.FileSizeBytes)).FontSize(8);
                                table.Cell().BorderBottom(0.5f).BorderRight(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(shortHash).FontSize(7).FontColor(slateText);
                                table.Cell().BorderBottom(0.5f).BorderColor(borderColor)
                                    .Padding(5).Text(statusNote).FontSize(7.5f).FontColor(navyColor);
                            }
                        });
                    }

                    // Verification block
                    col.Item().PaddingTop(6).Background(lightBg).Border(0.5f).BorderColor(borderColor).Padding(7)
                        .Text($"Elektron doğrulama kodu: {doc.QrCodeValue}")
                        .FontSize(7.5f).FontColor(mutedText);

                    // ==================== EMBEDDED IMAGE ATTACHMENTS (1 PAGE EACH) ====================
                    for (var i = 0; i < imageAttachments.Count; i++)
                    {
                        var (meta, imgBytes) = imageAttachments[i];
                        col.Item().PageBreak();
                        col.Item().Background(lightBg).Border(1).BorderColor(borderColor).Padding(8).Column(cap =>
                        {
                            cap.Item().Text($"ƏLAVƏ ŞƏKİL #{i + 1}: {meta.OriginalFileName}")
                                .FontSize(10).Bold().FontColor(navyColor);
                            cap.Item().Text($"Ölçü: {FormatFileSize(meta.FileSizeBytes)} • Yükləyən: {meta.UploadedByUser.FullName} • Tarix: {FormatDateTime(meta.UploadedAt)} • SHA-256: {meta.Sha256Hash}")
                                .FontSize(7.5f).FontColor(mutedText);
                        });

                        col.Item().PaddingTop(8).AlignCenter().MaxHeight(620).Element(imgSlot =>
                        {
                            try
                            {
                                imgSlot.Image(imgBytes).FitArea();
                            }
                            catch (Exception ex)
                            {
                                _logger.LogWarning(ex, "Could not render image attachment {AttachmentId} in QuestPDF", meta.Id);
                                imgSlot.Border(1).BorderColor("#FECDD3").Background("#FFF1F2").Padding(12)
                                    .Text($"Şəkil faylı ({meta.OriginalFileName}) PDF səhifəsində göstərilə bilmədi.")
                                    .FontSize(9).FontColor("#BE123C");
                            }
                        });
                    }
                });

                // Footer
                page.Footer().PaddingTop(6).BorderTop(0.5f).BorderColor(borderColor).PaddingTop(4).Row(row =>
                {
                    row.RelativeItem().Text(
                        $"DGK ESD • {doc.RegistrationNumber} • v{doc.CurrentVersion} • Çıxarış tarixi: {FormatDateTime(generatedAtUtc)} UTC")
                        .FontSize(7.5f).FontColor(mutedText);
                    row.ConstantItem(80).AlignRight().Text(text =>
                    {
                        text.Span("Səhifə ").FontSize(7.5f).FontColor(mutedText);
                        text.CurrentPageNumber().FontSize(7.5f).Bold().FontColor(navyColor);
                        text.Span(" / ").FontSize(7.5f).FontColor(mutedText);
                        text.TotalPages().FontSize(7.5f).Bold().FontColor(navyColor);
                    });
                });
            });
        });

        return questDoc.GeneratePdf();
    }

    private (byte[] Bytes, int MergedCount) MergePdfAttachments(
        byte[] basePdfBytes,
        List<(DocumentAttachment Meta, string PhysicalPath)> pdfAttachments)
    {
        if (pdfAttachments.Count == 0)
        {
            return (basePdfBytes, 0);
        }

        try
        {
            using var outputDoc = new PdfDocument();
            using (var baseStream = new MemoryStream(basePdfBytes))
            using (var basePdf = PdfReader.Open(baseStream, PdfDocumentOpenMode.Import))
            {
                for (var i = 0; i < basePdf.PageCount; i++)
                {
                    outputDoc.AddPage(basePdf.Pages[i]);
                }
            }

            var mergedCount = 0;
            foreach (var (meta, physicalPath) in pdfAttachments)
            {
                try
                {
                    using var fileStream = File.OpenRead(physicalPath);
                    using var attachedPdf = PdfReader.Open(fileStream, PdfDocumentOpenMode.Import);
                    for (var i = 0; i < attachedPdf.PageCount; i++)
                    {
                        outputDoc.AddPage(attachedPdf.Pages[i]);
                    }
                    mergedCount++;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Could not merge PDF attachment {AttachmentId} ({FileName})", meta.Id, meta.OriginalFileName);
                }
            }

            if (mergedCount == 0)
            {
                return (basePdfBytes, 0);
            }

            using var resultStream = new MemoryStream();
            outputDoc.Save(resultStream, false);
            return (resultStream.ToArray(), mergedCount);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "PDF merge failed; returning base document PDF without merged attachments.");
            return (basePdfBytes, 0);
        }
    }

    private string ResolveAttachmentPath(string relativePath)
    {
        var normalized = (relativePath ?? string.Empty).Replace('/', Path.DirectorySeparatorChar);
        return Path.Combine(_env.ContentRootPath, normalized);
    }

    private byte[] ComputeHmac(byte[] data)
    {
        var secret = _configuration["QrPdf:SigningKey"]
            ?? _configuration["Jwt:Key"]
            ?? "DGK-ESD-QR-PDF-FALLBACK-KEY-2026";
        var keyBytes = SHA256.HashData(Encoding.UTF8.GetBytes($"{secret}|DGK-QR-PDF-V1"));
        using var hmac = new HMACSHA256(keyBytes);
        return hmac.ComputeHash(data);
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        var mod = padded.Length % 4;
        if (mod > 0)
        {
            padded = padded.PadRight(padded.Length + (4 - mod), '=');
        }
        return Convert.FromBase64String(padded);
    }

    private static string FormatDate(DateTime dt) => dt.ToString("dd.MM.yyyy", AzCulture);

    private static string FormatDateTime(DateTime dt) => dt.ToString("dd.MM.yyyy HH:mm", AzCulture);

    private static string FormatFileSize(long bytes)
    {
        if (bytes < 1024) return $"{bytes} B";
        if (bytes < 1024 * 1024) return $"{bytes / 1024.0:F1} KB";
        return $"{bytes / (1024.0 * 1024.0):F2} MB";
    }

    private static string? TryDetectLanIpv4Address()
    {
        try
        {
            var candidates = new List<(int Score, string Ip)>();
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up ||
                    ni.NetworkInterfaceType == NetworkInterfaceType.Loopback ||
                    ni.NetworkInterfaceType == NetworkInterfaceType.Tunnel)
                {
                    continue;
                }

                var desc = $"{ni.Name} {ni.Description}";
                var isVirtual =
                    desc.Contains("Virtual", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("VMware", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("Hyper-V", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("vEthernet", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("Docker", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("WSL", StringComparison.OrdinalIgnoreCase) ||
                    desc.Contains("Loopback", StringComparison.OrdinalIgnoreCase);

                var ipProps = ni.GetIPProperties();
                var hasGateway = ipProps.GatewayAddresses.Any(g =>
                    g.Address.AddressFamily == AddressFamily.InterNetwork &&
                    !IPAddress.IsLoopback(g.Address) &&
                    !g.Address.Equals(IPAddress.Any));

                foreach (var ua in ipProps.UnicastAddresses)
                {
                    if (ua.Address.AddressFamily != AddressFamily.InterNetwork || IPAddress.IsLoopback(ua.Address))
                    {
                        continue;
                    }

                    var bytes = ua.Address.GetAddressBytes();
                    // Skip APIPA 169.254.x.x
                    if (bytes[0] == 169 && bytes[1] == 254)
                    {
                        continue;
                    }

                    var isPrivate =
                        bytes[0] == 10 ||
                        (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31) ||
                        (bytes[0] == 192 && bytes[1] == 168);

                    var score = 0;
                    if (!isVirtual) score += 100;
                    if (hasGateway) score += 50;
                    if (isPrivate) score += 20;
                    if (ni.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ||
                        ni.NetworkInterfaceType == NetworkInterfaceType.Ethernet)
                    {
                        score += 10;
                    }

                    candidates.Add((score, ua.Address.ToString()));
                }
            }

            return candidates
                .OrderByDescending(c => c.Score)
                .Select(c => c.Ip)
                .FirstOrDefault();
        }
        catch
        {
            return null;
        }
    }

    private static void EnsureFontsRegistered()
    {
        if (_fontsInitialized) return;

        lock (FontInitLock)
        {
            if (_fontsInitialized) return;

            var fontGroups = new (string FamilyName, string[] Paths)[]
            {
                ("Segoe UI", new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "segoeui.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "segoeuib.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "segoeuii.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "segoeuiz.ttf")
                }),
                ("Arial", new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "arial.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "arialbd.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "ariali.ttf"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Fonts), "arialbi.ttf")
                }),
                ("DejaVu Sans", new[]
                {
                    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"
                })
            };

            foreach (var (_, paths) in fontGroups)
            {
                var registeredAny = false;
                foreach (var path in paths)
                {
                    if (string.IsNullOrWhiteSpace(path) || !File.Exists(path)) continue;
                    try
                    {
                        using var fs = File.OpenRead(path);
                        FontManager.RegisterFontFromStream(fs);
                        registeredAny = true;
                    }
                    catch
                    {
                        // Ignore unreadable system font files
                    }
                }

                if (registeredAny)
                {
                    break;
                }
            }

            _fontsInitialized = true;
        }
    }

    private static string SanitizeFileName(string raw)
    {
        var sb = new StringBuilder(raw.Length);
        foreach (var ch in raw)
        {
            sb.Append(char.IsLetterOrDigit(ch) || ch == '-' || ch == '_' ? ch : '_');
        }
        return sb.Length > 0 ? sb.ToString() : "DGK_Sened";
    }
}

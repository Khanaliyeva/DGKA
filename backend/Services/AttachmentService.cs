using System.Security.Cryptography;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public sealed record AttachmentDownloadResult(
    string PhysicalPath,
    string OriginalFileName,
    string ContentType
);

public interface IAttachmentService
{
    Task<ServiceResult<IReadOnlyList<DocumentAttachmentDto>>> GetByDocumentAsync(int documentId, CancellationToken cancellationToken = default);
    Task<ServiceResult<DocumentAttachmentDto>> UploadAsync(int documentId, IFormFile file, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<AttachmentDownloadResult>> GetForDownloadAsync(int documentId, int attachmentId, int currentUserId, bool isAdmin, bool inline, CancellationToken cancellationToken = default);
    Task<ServiceResult<bool>> DeleteAsync(int documentId, int attachmentId, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
}

public class AttachmentService : IAttachmentService
{
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".png", ".jpg", ".jpeg", ".webp"
    };

    private readonly AppDbContext _db;
    private readonly IWebHostEnvironment _env;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AttachmentService> _logger;

    public AttachmentService(
        AppDbContext db,
        IWebHostEnvironment env,
        IConfiguration configuration,
        ILogger<AttachmentService> logger)
    {
        _db = db;
        _env = env;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task<ServiceResult<IReadOnlyList<DocumentAttachmentDto>>> GetByDocumentAsync(
        int documentId,
        CancellationToken cancellationToken = default)
    {
        var exists = await _db.Documents.AnyAsync(d => d.Id == documentId, cancellationToken);
        if (!exists)
        {
            return new ServiceResult<IReadOnlyList<DocumentAttachmentDto>>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        var items = await _db.DocumentAttachments
            .AsNoTracking()
            .Include(a => a.UploadedByUser)
            .Where(a => a.DocumentId == documentId)
            .OrderByDescending(a => a.UploadedAt)
            .ToListAsync(cancellationToken);

        return new ServiceResult<IReadOnlyList<DocumentAttachmentDto>>(
            true,
            StatusCodes.Status200OK,
            items.Select(MapToDto).ToList());
    }

    public async Task<ServiceResult<DocumentAttachmentDto>> UploadAsync(
        int documentId,
        IFormFile file,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);
        if (document is null)
        {
            return new ServiceResult<DocumentAttachmentDto>(false, StatusCodes.Status404NotFound, ErrorMessage: "Sənəd tapılmadı.");
        }

        if (file is null || file.Length == 0)
        {
            return new ServiceResult<DocumentAttachmentDto>(false, StatusCodes.Status400BadRequest, ErrorMessage: "Yükləmək üçün boş olmayan fayl seçilməlidir.");
        }

        var maxSizeMb = _configuration.GetValue("FileStorage:MaxFileSizeMb", 25);
        var maxBytes = maxSizeMb * 1024L * 1024L;
        if (file.Length > maxBytes)
        {
            return new ServiceResult<DocumentAttachmentDto>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: $"Fayl ölçüsü maksimum {maxSizeMb} MB ola bilər.");
        }

        var originalName = Path.GetFileName(file.FileName);
        var extension = Path.GetExtension(originalName);
        if (string.IsNullOrWhiteSpace(extension) || !AllowedExtensions.Contains(extension))
        {
            return new ServiceResult<DocumentAttachmentDto>(
                false,
                StatusCodes.Status400BadRequest,
                ErrorMessage: "Yalnız PDF, DOC, DOCX, XLS, XLSX və şəkil (PNG, JPG, WEBP) fayllarına icazə verilir.");
        }

        var uploadRoot = _configuration["FileStorage:UploadRoot"] ?? "uploads";
        var docFolderRelative = Path.Combine(uploadRoot, "documents", documentId.ToString());
        var docFolderPhysical = Path.Combine(_env.ContentRootPath, docFolderRelative);
        Directory.CreateDirectory(docFolderPhysical);

        var storedFileName = $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}";
        var physicalPath = Path.Combine(docFolderPhysical, storedFileName);
        var relativePath = Path.Combine(docFolderRelative, storedFileName).Replace('\\', '/');

        string sha256Hex;
        await using (var targetStream = new FileStream(physicalPath, FileMode.Create, FileAccess.Write, FileShare.None))
        await using (var sourceStream = file.OpenReadStream())
        {
            using var sha256 = SHA256.Create();
            var buffer = new byte[81920];
            int bytesRead;
            while ((bytesRead = await sourceStream.ReadAsync(buffer, cancellationToken)) > 0)
            {
                await targetStream.WriteAsync(buffer.AsMemory(0, bytesRead), cancellationToken);
                sha256.TransformBlock(buffer, 0, bytesRead, null, 0);
            }
            sha256.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
            sha256Hex = Convert.ToHexString(sha256.Hash ?? Array.Empty<byte>()).ToLowerInvariant();
        }

        var now = DateTime.UtcNow;
        var attachment = new DocumentAttachment
        {
            DocumentId = document.Id,
            OriginalFileName = originalName,
            StoredFileName = storedFileName,
            RelativePath = relativePath,
            ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            FileExtension = extension.ToLowerInvariant(),
            FileSizeBytes = file.Length,
            Sha256Hash = sha256Hex,
            UploadedByUserId = currentUserId,
            UploadedAt = now
        };

        _db.DocumentAttachments.Add(attachment);

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.AttachmentUploaded,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.AttachmentUploaded),
            VersionNumber = document.CurrentVersion,
            Details = $"Fayl əlavə edildi: {originalName} ({file.Length / 1024.0:F1} KB).",
            IpAddress = ipAddress,
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);

        var loaded = await _db.DocumentAttachments
            .AsNoTracking()
            .Include(a => a.UploadedByUser)
            .FirstAsync(a => a.Id == attachment.Id, cancellationToken);

        return new ServiceResult<DocumentAttachmentDto>(true, StatusCodes.Status201Created, MapToDto(loaded));
    }

    public async Task<ServiceResult<AttachmentDownloadResult>> GetForDownloadAsync(
        int documentId,
        int attachmentId,
        int currentUserId,
        bool isAdmin,
        bool inline,
        CancellationToken cancellationToken = default)
    {
        var attachment = await _db.DocumentAttachments
            .AsNoTracking()
            .Include(a => a.Document)
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.DocumentId == documentId, cancellationToken);

        if (attachment is null)
        {
            return new ServiceResult<AttachmentDownloadResult>(false, StatusCodes.Status404NotFound, ErrorMessage: "Fayl əlavəsi tapılmadı.");
        }

        if (PdfExportService.IsConfidential(attachment.Document.Priority, attachment.Document.SecurityRestricted))
        {
            var isParticipant =
                isAdmin ||
                attachment.Document.CreatedByUserId == currentUserId ||
                attachment.Document.AssignedToUserId == currentUserId ||
                await _db.DocumentApprovalSteps.AnyAsync(
                    s => s.DocumentId == documentId && s.ApproverUserId == currentUserId,
                    cancellationToken);

            if (!isParticipant || (!inline && !isAdmin))
            {
                return new ServiceResult<AttachmentDownloadResult>(
                    false,
                    StatusCodes.Status403Forbidden,
                    ErrorMessage: "Məxfi sənədlərin əlavələrini ixrac/yükləmə etmək təhlükəsizlik siyasətinə əsasən məhdudlaşdırılıb.");
            }
        }

        var physicalPath = Path.Combine(_env.ContentRootPath, attachment.RelativePath.Replace('/', Path.DirectorySeparatorChar));
        if (!File.Exists(physicalPath))
        {
            return new ServiceResult<AttachmentDownloadResult>(false, StatusCodes.Status404NotFound, ErrorMessage: "Fayl server diskində tapılmadı.");
        }

        return new ServiceResult<AttachmentDownloadResult>(
            true,
            StatusCodes.Status200OK,
            new AttachmentDownloadResult(physicalPath, attachment.OriginalFileName, attachment.ContentType));
    }

    public async Task<ServiceResult<bool>> DeleteAsync(
        int documentId,
        int attachmentId,
        int currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var attachment = await _db.DocumentAttachments
            .Include(a => a.Document)
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.DocumentId == documentId, cancellationToken);

        if (attachment is null)
        {
            return new ServiceResult<bool>(false, StatusCodes.Status404NotFound, ErrorMessage: "Fayl əlavəsi tapılmadı.");
        }

        var physicalPath = Path.Combine(_env.ContentRootPath, attachment.RelativePath.Replace('/', Path.DirectorySeparatorChar));
        try
        {
            if (File.Exists(physicalPath))
            {
                File.Delete(physicalPath);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not delete physical attachment file at {Path}", physicalPath);
        }

        var fileName = attachment.OriginalFileName;
        var version = attachment.Document.CurrentVersion;
        _db.DocumentAttachments.Remove(attachment);

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = documentId,
            UserId = currentUserId,
            Action = DocumentConstants.AuditActions.AttachmentDeleted,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.AttachmentDeleted),
            VersionNumber = version,
            Details = $"Fayl əlavəsi silindi: {fileName}.",
            IpAddress = ipAddress,
            CreatedAt = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);
        return new ServiceResult<bool>(true, StatusCodes.Status200OK, true);
    }

    private static DocumentAttachmentDto MapToDto(DocumentAttachment a) => new()
    {
        Id = a.Id,
        DocumentId = a.DocumentId,
        OriginalFileName = a.OriginalFileName,
        ContentType = a.ContentType,
        FileExtension = a.FileExtension,
        FileSizeBytes = a.FileSizeBytes,
        Sha256Hash = a.Sha256Hash,
        UploadedByUserId = a.UploadedByUserId,
        UploadedByUserName = a.UploadedByUser.FullName,
        UploadedAt = a.UploadedAt
    };
}

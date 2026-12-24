using System.Security.Claims;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using DgkEsd.Api.Security;
using DgkEsd.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ArchiveController : ControllerBase
{
    private readonly AppDbContext _db;

    public ArchiveController(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Nomenklatura qovluqları üzrə elektron arxiv icmalı.
    /// </summary>
    [HttpGet("folders")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(IReadOnlyList<ArchiveFolderDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ArchiveFolderDto>>> GetFolders(CancellationToken cancellationToken)
    {
        var archivedDocs = await _db.Documents
            .AsNoTracking()
            .Where(d => d.IsArchived || d.Status == "Arxiv")
            .Select(d => new
            {
                FolderCode = d.ArchiveFolderCode ?? d.NomenclatureCode ?? "ARX-00",
                ArchivedAt = d.ArchivedAt ?? d.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        var grouped = archivedDocs
            .GroupBy(x => x.FolderCode)
            .ToDictionary(
                g => g.Key,
                g => (Count: g.Count(), LastDate: (DateTime?)g.Max(x => x.ArchivedAt)));

        var folders = DocumentConstants.NomenclatureCatalog
            .Select(cat =>
            {
                grouped.TryGetValue(cat.Code, out var stats);
                return new ArchiveFolderDto
                {
                    Code = cat.Code,
                    Name = cat.Name,
                    DocumentCount = stats.Count,
                    LastArchivedAt = stats.LastDate
                };
            })
            .ToList();

        // Include any custom folder codes not in the default catalog
        foreach (var kvp in grouped)
        {
            if (folders.All(f => f.Code != kvp.Key))
            {
                folders.Add(new ArchiveFolderDto
                {
                    Code = kvp.Key,
                    Name = kvp.Key == "ARX-00" ? "Ümumi Arxiv Qovluğu" : $"Qovluq {kvp.Key}",
                    DocumentCount = kvp.Value.Count,
                    LastArchivedAt = kvp.Value.LastDate
                });
            }
        }

        return Ok(folders);
    }

    /// <summary>
    /// Elektron arxiv reyestri (nomenklatura qovluğu, növ, tarix və açar söz üzrə filtrlənən).
    /// </summary>
    [HttpGet("registry")]
    [Authorize(Policy = Permissions.Read)]
    [ProducesResponseType(typeof(PagedResultDto<ArchivedDocumentItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResultDto<ArchivedDocumentItemDto>>> GetRegistry(
        [FromQuery] string? folderCode,
        [FromQuery] string? documentType,
        [FromQuery] DateTime? dateFrom,
        [FromQuery] DateTime? dateTo,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 15,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .Include(d => d.ArchivedByUser)
            .Where(d => d.IsArchived || d.Status == "Arxiv");

        if (!string.IsNullOrWhiteSpace(folderCode))
        {
            var code = folderCode.Trim();
            query = query.Where(d => (d.ArchiveFolderCode ?? d.NomenclatureCode ?? "ARX-00") == code);
        }

        if (!string.IsNullOrWhiteSpace(documentType))
        {
            var dt = documentType.Trim();
            query = query.Where(d => d.DocumentType == dt);
        }

        if (dateFrom.HasValue)
        {
            var from = dateFrom.Value.Date;
            query = query.Where(d => (d.ArchivedAt ?? d.UpdatedAt) >= from);
        }

        if (dateTo.HasValue)
        {
            var to = dateTo.Value.Date.AddDays(1);
            query = query.Where(d => (d.ArchivedAt ?? d.UpdatedAt) < to);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(d =>
                d.RegistrationNumber.ToLower().Contains(term) ||
                d.Title.ToLower().Contains(term) ||
                (d.ArchiveReason != null && d.ArchiveReason.ToLower().Contains(term)) ||
                (d.NomenclatureCode != null && d.NomenclatureCode.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .OrderByDescending(d => d.ArchivedAt ?? d.UpdatedAt)
            .ThenByDescending(d => d.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return Ok(new PagedResultDto<ArchivedDocumentItemDto>
        {
            Items = items.Select(d => new ArchivedDocumentItemDto
            {
                Id = d.Id,
                RegistrationNumber = d.RegistrationNumber,
                RegistrationDate = d.RegistrationDate,
                Title = d.Title,
                DocumentType = d.DocumentType,
                Direction = d.Direction,
                NomenclatureCode = d.NomenclatureCode,
                ArchiveFolderCode = d.ArchiveFolderCode ?? d.NomenclatureCode ?? "ARX-00",
                ArchiveReason = d.ArchiveReason,
                RetentionYears = d.RetentionYears ?? 5,
                ArchivedAt = d.ArchivedAt ?? d.UpdatedAt,
                ArchivedByUserName = d.ArchivedByUser?.FullName ?? "Sistem",
                SenderDepartmentCode = d.SenderDepartment.Code,
                ReceiverDepartmentCode = d.ReceiverDepartment.Code,
                CurrentVersion = d.CurrentVersion
            }).ToList(),
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        });
    }

    /// <summary>
    /// İcra olunmuş və ya qüvvədən düşmüş sənədi elektron arxivə köçürür.
    /// </summary>
    [HttpPost("documents/{id:int}")]
    [HttpPost("/api/documents/{id:int}/archive")]
    [Authorize(Policy = Permissions.Archive)]
    public async Task<IActionResult> ArchiveDocument(
        int id,
        [FromBody] ArchiveDocumentRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (document is null)
        {
            return NotFound(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status404NotFound,
                Message = "Sənəd tapılmadı."
            });
        }

        if (document.CreatedByUserId != userId)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status403Forbidden,
                Message = "Yalnız sənədi yaradan müəllif onu elektron arxivə köçürə bilər."
            });
        }

        var now = DateTime.UtcNow;
        var oldStatus = document.Status;
        var folderCode = string.IsNullOrWhiteSpace(request.ArchiveFolderCode)
            ? (document.NomenclatureCode ?? "ARX-00")
            : request.ArchiveFolderCode.Trim();

        document.Status = "Arxiv";
        document.IsArchived = true;
        document.ArchivedAt = now;
        document.ArchivedByUserId = userId;
        document.ArchiveFolderCode = folderCode;
        document.ArchiveReason = request.ArchiveReason.Trim();
        document.RetentionYears = request.RetentionYears;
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
            ChangeNote = $"Elektron arxivə köçürüldü (Qovluq: {folderCode}, Saxlanma: {request.RetentionYears} il). Səbəb: {document.ArchiveReason}",
            CreatedByUserId = userId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = userId,
            Action = DocumentConstants.AuditActions.DocumentArchived,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.DocumentArchived),
            VersionNumber = document.CurrentVersion,
            OldStatus = oldStatus,
            NewStatus = "Arxiv",
            Details = $"Qovluq: {folderCode}, Saxlanma müddəti: {request.RetentionYears} il, Səbəb: {document.ArchiveReason}",
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new
        {
            message = "Sənəd uğurla elektron arxivə köçürüldü.",
            documentId = document.Id,
            archiveFolderCode = folderCode,
            archivedAt = now
        });
    }

    /// <summary>
    /// Arxivdə olan sənədi aktiv dövriyyəyə bərpa edir.
    /// </summary>
    [HttpPost("documents/{id:int}/restore")]
    [Authorize(Policy = Permissions.Archive)]
    public async Task<IActionResult> RestoreDocument(int id, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var document = await _db.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (document is null)
        {
            return NotFound(new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status404NotFound,
                Message = "Sənəd tapılmadı."
            });
        }

        if (document.CreatedByUserId != userId)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new ApiErrorResponse
            {
                StatusCode = StatusCodes.Status403Forbidden,
                Message = "Yalnız sənədi yaradan müəllif onu arxivdən bərpa edə bilər."
            });
        }

        var now = DateTime.UtcNow;
        var oldStatus = document.Status;
        document.Status = "Təsdiqlənmiş";
        document.IsArchived = false;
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
            ChangeNote = "Sənəd elektron arxivdən aktiv dövriyyəyə bərpa edildi.",
            CreatedByUserId = userId,
            CreatedAt = now
        });

        _db.AuditLogs.Add(new AuditLog
        {
            DocumentId = document.Id,
            UserId = userId,
            Action = DocumentConstants.AuditActions.DocumentRestored,
            ActionDisplayName = DocumentConstants.AuditActions.GetDisplayName(DocumentConstants.AuditActions.DocumentRestored),
            VersionNumber = document.CurrentVersion,
            OldStatus = oldStatus,
            NewStatus = document.Status,
            Details = "Sənəd arxivdən bərpa edildi.",
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString(),
            CreatedAt = now
        });

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Sənəd arxivdən uğurla bərpa edildi.", documentId = document.Id });
    }

    private bool TryGetCurrentUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out userId);
}

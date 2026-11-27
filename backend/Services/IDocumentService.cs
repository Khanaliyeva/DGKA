using DgkEsd.Api.DTOs;

namespace DgkEsd.Api.Services;

public interface IDocumentService
{
    Task<DocumentMetadataDto> GetMetadataAsync(CancellationToken cancellationToken = default);
    Task<PagedResultDto<DocumentListItemDto>> GetPagedAsync(DocumentFilterQuery filter, CancellationToken cancellationToken = default);
    Task<ServiceResult<DocumentDetailDto>> GetByIdAsync(int id, int currentUserId, string? ipAddress, bool recordView = true, CancellationToken cancellationToken = default);
    Task<ServiceResult<DocumentDetailDto>> CreateAsync(CreateDocumentRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<DocumentDetailDto>> UpdateAsync(int id, UpdateDocumentRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<DocumentDetailDto>> UpdateStatusAsync(int id, UpdateDocumentStatusRequest request, int currentUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<ServiceResult<bool>> DeleteAsync(int id, int currentUserId, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<DocumentVersionDto>>> GetVersionsAsync(int documentId, CancellationToken cancellationToken = default);
    Task<ServiceResult<IReadOnlyList<AuditLogDto>>> GetDocumentAuditLogsAsync(int documentId, CancellationToken cancellationToken = default);
    Task<PagedResultDto<AuditLogDto>> GetAuditLogsAsync(int? documentId, int? userId, string? action, string? search, int page = 1, int pageSize = 20, CancellationToken cancellationToken = default);
}

using System.Security.Claims;
using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly AppDbContext _db;

    public DashboardController(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Qısa idarə paneli icmalı (geriyə uyğunluq üçün saxlanılıb).
    /// </summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(DashboardSummaryDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardSummaryDto>> GetSummary(CancellationToken cancellationToken)
    {
        var roleName = User.FindFirstValue(ClaimTypes.Role) ?? "İcraçı";

        var totalDepartments = await _db.Departments.CountAsync(d => d.IsActive, cancellationToken);
        var totalUsers = await _db.Users.CountAsync(u => u.IsActive, cancellationToken);
        var totalDocuments = await _db.Documents.CountAsync(cancellationToken);
        var inProgressDocuments = await _db.Documents.CountAsync(d => d.Status == "İcrada", cancellationToken);
        var pendingResolutionDocuments = await _db.Documents.CountAsync(d => d.Status == "Razılaşdırmada", cancellationToken);
        var approvedDocuments = await _db.Documents.CountAsync(
            d => d.Status == "Təsdiqlənmiş" || d.Status == "Təsdiqləndi / İmzalandı",
            cancellationToken);

        var recentDocuments = await _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .OrderByDescending(d => d.CreatedAt)
            .Take(5)
            .Select(d => new DocumentSummaryDto
            {
                Id = d.Id,
                RegistrationNumber = d.RegistrationNumber,
                Title = d.Title,
                DocumentType = d.DocumentType,
                Status = d.Status,
                Priority = d.Priority,
                SenderDepartment = d.SenderDepartment.Name,
                ReceiverDepartment = d.ReceiverDepartment.Name,
                DueDate = d.DueDate,
                CreatedAt = d.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(new DashboardSummaryDto
        {
            TotalDepartments = totalDepartments,
            TotalUsers = totalUsers,
            TotalDocuments = totalDocuments,
            InProgressDocuments = inProgressDocuments,
            PendingResolutionDocuments = pendingResolutionDocuments,
            ApprovedDocuments = approvedDocuments,
            RolePermissions = GetPermissionsForRole(roleName),
            RecentDocuments = recentDocuments
        });
    }

    /// <summary>
    /// Genişləndirilmiş hesabat və analitika məlumatları (şöbə yükü, gecikən tapşırıqlar, status/növ bölgüsü, dövriyyə sürəti).
    /// </summary>
    [HttpGet("analytics")]
    [ProducesResponseType(typeof(DashboardAnalyticsDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardAnalyticsDto>> GetAnalytics(CancellationToken cancellationToken)
    {
        var roleName = User.FindFirstValue(ClaimTypes.Role) ?? "İcraçı";
        var now = DateTime.UtcNow;

        var departments = await _db.Departments
            .AsNoTracking()
            .Where(d => d.IsActive)
            .OrderBy(d => d.Id)
            .ToListAsync(cancellationToken);

        var totalUsers = await _db.Users.CountAsync(u => u.IsActive, cancellationToken);

        var documents = await _db.Documents
            .AsNoTracking()
            .Include(d => d.SenderDepartment)
            .Include(d => d.ReceiverDepartment)
            .ToListAsync(cancellationToken);

        var tasks = await _db.DocumentTasks
            .AsNoTracking()
            .Include(t => t.AssignedToUser)
            .ToListAsync(cancellationToken);

        var totalDocs = documents.Count;
        var draftDocs = documents.Count(d => d.Status == "Qaralama");
        var pendingDocs = documents.Count(d => d.Status == "Razılaşdırmada");
        var inProgressDocs = documents.Count(d => d.Status == "İcrada");
        var approvedDocs = documents.Count(d => d.Status is "Təsdiqlənmiş" or "Təsdiqləndi / İmzalandı");
        var archivedDocs = documents.Count(d => d.IsArchived || d.Status == "Arxiv");

        var overdueTasks = tasks.Count(t => t.Status != "Tamamlandı" && t.DueDate < now);
        var dueSoonTasks = tasks.Count(t => t.Status != "Tamamlandı" && t.DueDate >= now && t.DueDate <= now.AddDays(2));
        var completedTasks = tasks.Count(t => t.Status == "Tamamlandı");

        // Turnaround speed: average days from CreatedAt to UpdatedAt for Approved/Archived docs
        var finalizedDocs = documents.Where(d => d.Status is "Təsdiqlənmiş" or "Təsdiqləndi / İmzalandı" or "Arxiv").ToList();
        var avgTurnaroundDays = finalizedDocs.Count > 0
            ? Math.Round(finalizedDocs.Average(d => Math.Max(0.1, (d.UpdatedAt - d.CreatedAt).TotalDays)), 1)
            : 0.0;

        // On-time task completion rate
        var onTimeCompleted = tasks.Count(t => t.Status == "Tamamlandı" && (t.CompletedAt ?? t.UpdatedAt) <= t.DueDate);
        var onTimeRate = completedTasks > 0
            ? Math.Round((double)onTimeCompleted / completedTasks * 100.0, 1)
            : 100.0;

        var statusBreakdown = DocumentConstants.Statuses
            .Select(st =>
            {
                var count = documents.Count(d => d.Status == st);
                return new CountBreakdownDto
                {
                    Label = st,
                    Count = count,
                    Percentage = totalDocs > 0 ? Math.Round((double)count / totalDocs * 100.0, 1) : 0
                };
            })
            .ToList();

        var typeBreakdown = DocumentConstants.DocumentTypes
            .Select(tp =>
            {
                var count = documents.Count(d => d.DocumentType == tp);
                return new CountBreakdownDto
                {
                    Label = tp,
                    Count = count,
                    Percentage = totalDocs > 0 ? Math.Round((double)count / totalDocs * 100.0, 1) : 0
                };
            })
            .ToList();

        var departmentWorkloads = departments.Select(dept =>
        {
            var deptTasks = tasks.Where(t => t.AssignedToUser.DepartmentId == dept.Id).ToList();
            return new DepartmentWorkloadDto
            {
                DepartmentId = dept.Id,
                DepartmentCode = dept.Code,
                DepartmentName = dept.Name,
                SentDocuments = documents.Count(d => d.SenderDepartmentId == dept.Id),
                ReceivedDocuments = documents.Count(d => d.ReceiverDepartmentId == dept.Id),
                ActiveTasks = deptTasks.Count(t => t.Status != "Tamamlandı"),
                OverdueTasks = deptTasks.Count(t => t.Status != "Tamamlandı" && t.DueDate < now),
                CompletedTasks = deptTasks.Count(t => t.Status == "Tamamlandı")
            };
        }).ToList();

        // Last 6 months velocity
        var monthNamesAz = new[] { "", "Yan", "Fev", "Mar", "Apr", "May", "İyn", "İyl", "Avq", "Sen", "Okt", "Noy", "Dek" };
        var monthlyVelocity = Enumerable.Range(0, 6)
            .Select(offset => now.AddMonths(-5 + offset))
            .Select(dt =>
            {
                var monthDocs = documents.Where(d => d.RegistrationDate.Year == dt.Year && d.RegistrationDate.Month == dt.Month).ToList();
                return new MonthlyVelocityDto
                {
                    MonthLabel = $"{monthNamesAz[dt.Month]} {dt.Year}",
                    RegisteredCount = monthDocs.Count,
                    ApprovedOrArchivedCount = monthDocs.Count(d => d.Status is "Təsdiqlənmiş" or "Arxiv")
                };
            })
            .ToList();

        var recentDocuments = documents
            .OrderByDescending(d => d.CreatedAt)
            .Take(5)
            .Select(d => new DocumentSummaryDto
            {
                Id = d.Id,
                RegistrationNumber = d.RegistrationNumber,
                Title = d.Title,
                DocumentType = d.DocumentType,
                Status = d.Status,
                Priority = d.Priority,
                SenderDepartment = d.SenderDepartment.Name,
                ReceiverDepartment = d.ReceiverDepartment.Name,
                DueDate = d.DueDate,
                CreatedAt = d.CreatedAt
            })
            .ToList();

        return Ok(new DashboardAnalyticsDto
        {
            TotalDepartments = departments.Count,
            TotalUsers = totalUsers,
            TotalDocuments = totalDocs,
            DraftDocuments = draftDocs,
            PendingApprovalDocuments = pendingDocs,
            InProgressDocuments = inProgressDocs,
            ApprovedDocuments = approvedDocs,
            ArchivedDocuments = archivedDocs,
            TotalTasks = tasks.Count,
            OverdueTasks = overdueTasks,
            DueSoonTasks = dueSoonTasks,
            CompletedTasks = completedTasks,
            AverageTurnaroundDays = avgTurnaroundDays,
            OnTimeCompletionRate = onTimeRate,
            StatusBreakdown = statusBreakdown,
            TypeBreakdown = typeBreakdown,
            DepartmentWorkloads = departmentWorkloads,
            MonthlyVelocity = monthlyVelocity,
            RolePermissions = GetPermissionsForRole(roleName),
            RecentDocuments = recentDocuments
        });
    }

    private static IReadOnlyList<string> GetPermissionsForRole(string role) => role switch
    {
        "Admin" => new[]
        {
            "İstifadəçi, rol və icazə matrisinin idarəedilməsi",
            "Struktur bölmələrinin və təhlükəsizlik siyasətinin konfiqurasiyası",
            "Bütün sənədlərin təsdiqi, arxivlənməsi, silinməsi və audit monitorinqi",
            "Verilənlər bazasının ehtiyat nüsxəsinin (backup) ixracı"
        },
        "Rəhbərlik" => new[]
        {
            "Sənədlərə dərkənar (rezolyusiya) qoyulması və icra nəzarəti",
            "SİMA / Asan İmza ilə təsdiq və vizalama",
            "İcra olunmuş sənədlərin elektron arxivə köçürülməsi",
            "Şöbələr üzrə analitika və hesabatların izlənilməsi"
        },
        "Kargüzar" => new[]
        {
            "Daxil olan və çıxan sənədlərin qeydiyyatı və yönləndirilməsi",
            "Qeydiyyat nömrələrinin və QR/barkodların idarəedilməsi",
            "Nomenklatura qovluqları üzrə elektron arxivləşdirmə",
            "Sənədlərin redaktəsi və fayl əlavələrinin yüklənməsi"
        },
        _ => new[]
        {
            "Yeni sənədlərin yaradılması və redaktəsi",
            "Təyin edilmiş tapşırıqların qəbulu, icra faizi və hesabatı",
            "Fayl əlavələrinin yüklənməsi və sənəd versiyalarının izlənilməsi",
            "Daxili yazışmalar və axtarış reyestrindən istifadə"
        }
    };
}

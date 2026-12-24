using DgkEsd.Api.Data;
using DgkEsd.Api.DTOs;
using DgkEsd.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace DgkEsd.Api.Services;

public interface INotificationService
{
    Task NotifyUserAsync(
        int userId,
        string title,
        string message,
        string type,
        int? documentId = null,
        int? taskId = null,
        string? actionUrl = null,
        bool sendExternal = true,
        CancellationToken cancellationToken = default);

    Task<NotificationsResponseDto> GetUserNotificationsAsync(int userId, int limit = 30, CancellationToken cancellationToken = default);
    Task<int> GetUnreadCountAsync(int userId, CancellationToken cancellationToken = default);
    Task<bool> MarkAsReadAsync(int userId, int notificationId, CancellationToken cancellationToken = default);
    Task<int> MarkAllAsReadAsync(int userId, CancellationToken cancellationToken = default);
}

public class NotificationService : INotificationService
{
    private readonly AppDbContext _db;
    private readonly IEmailSmsNotificationService _externalNotifier;

    public NotificationService(AppDbContext db, IEmailSmsNotificationService externalNotifier)
    {
        _db = db;
        _externalNotifier = externalNotifier;
    }

    public async Task NotifyUserAsync(
        int userId,
        string title,
        string message,
        string type,
        int? documentId = null,
        int? taskId = null,
        string? actionUrl = null,
        bool sendExternal = true,
        CancellationToken cancellationToken = default)
    {
        var dedupeSince = DateTime.UtcNow.AddSeconds(-10);
        var duplicateExists = await _db.Notifications
            .AsNoTracking()
            .AnyAsync(n =>
                n.UserId == userId &&
                n.DocumentId == documentId &&
                n.Title == title &&
                n.Message == message &&
                !n.IsRead &&
                n.CreatedAt >= dedupeSince,
                cancellationToken);

        if (duplicateExists)
        {
            return;
        }

        var notification = new Notification
        {
            UserId = userId,
            Title = title,
            Message = message,
            Type = type,
            DocumentId = documentId,
            TaskId = taskId,
            ActionUrl = actionUrl,
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        _db.Notifications.Add(notification);
        await _db.SaveChangesAsync(cancellationToken);

        if (sendExternal)
        {
            var recipient = await _db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => new { u.Email, u.PhoneNumber })
                .FirstOrDefaultAsync(cancellationToken);

            if (recipient is not null)
            {
                await _externalNotifier.SendEmailAsync(recipient.Email, $"[DGK ESD] {title}", message, cancellationToken);
                if (!string.IsNullOrWhiteSpace(recipient.PhoneNumber))
                {
                    await _externalNotifier.SendSmsAsync(recipient.PhoneNumber, $"DGK ESD: {title} — {message}", cancellationToken);
                }
            }
        }
    }

    public async Task<NotificationsResponseDto> GetUserNotificationsAsync(
        int userId,
        int limit = 30,
        CancellationToken cancellationToken = default)
    {
        limit = Math.Clamp(limit, 1, 100);

        var unreadCount = await _db.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, cancellationToken);

        var items = await _db.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Take(limit)
            .Select(n => new NotificationDto
            {
                Id = n.Id,
                Title = n.Title,
                Message = n.Message,
                Type = n.Type,
                DocumentId = n.DocumentId,
                TaskId = n.TaskId,
                ActionUrl = n.ActionUrl,
                IsRead = n.IsRead,
                ReadAt = n.ReadAt,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return new NotificationsResponseDto
        {
            UnreadCount = unreadCount,
            Items = items
        };
    }

    public Task<int> GetUnreadCountAsync(int userId, CancellationToken cancellationToken = default) =>
        _db.Notifications.AsNoTracking().CountAsync(n => n.UserId == userId && !n.IsRead, cancellationToken);

    public async Task<bool> MarkAsReadAsync(int userId, int notificationId, CancellationToken cancellationToken = default)
    {
        var notification = await _db.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId, cancellationToken);

        if (notification is null)
        {
            return false;
        }

        if (!notification.IsRead)
        {
            notification.IsRead = true;
            notification.ReadAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }

        return true;
    }

    public async Task<int> MarkAllAsReadAsync(int userId, CancellationToken cancellationToken = default)
    {
        var unread = await _db.Notifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(cancellationToken);

        if (unread.Count == 0)
        {
            return 0;
        }

        var now = DateTime.UtcNow;
        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAt = now;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return unread.Count;
    }
}

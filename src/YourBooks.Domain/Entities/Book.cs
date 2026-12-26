namespace YourBooks.Domain.Entities;

public sealed class Book
{
    public const int MaxTitleLength = 300;
    public const int MaxDescriptionLength = 5_000;
    public const int MaxPhotoUrlLength = 2_048;
    public const int MaxCategories = 50;

    public Guid Id { get; }
    public Guid OwnerId { get; }
    public string Title { get; }
    public string? Author { get; }
    public string? Publisher { get; }
    public string? Description { get; }
    public bool IsRead { get; }
    public string? PhotoUrl { get; }
    public string? Isbn { get; }
    public IReadOnlyList<Guid> CategoryIds { get; }

    public Book(Guid id, Guid ownerId, string title, string? description, bool isRead,
        string? photoUrl, IEnumerable<Guid> categoryIds, string? publisher = null, string? author = null, string? isbn = null)
    {
        if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > MaxTitleLength)
            throw new DomainRuleException($"Informe um título de até {MaxTitleLength} caracteres.");

        if (description?.Length > MaxDescriptionLength)
            throw new DomainRuleException($"A descrição deve ter até {MaxDescriptionLength} caracteres.");

        photoUrl = NormalizePhotoUrl(photoUrl);

        var ids = categoryIds.Distinct().ToArray();
        if (ids.Length > MaxCategories)
            throw new DomainRuleException($"Um livro pode ter até {MaxCategories} categorias.");

        Id = id;
        OwnerId = ownerId;
        Title = title.Trim();
        Author = string.IsNullOrWhiteSpace(author) ? null : author.Trim();
        Publisher = string.IsNullOrWhiteSpace(publisher) ? null : publisher.Trim();
        Description = string.IsNullOrWhiteSpace(description) ? null : description.Trim();
        IsRead = isRead;
        PhotoUrl = photoUrl;
        Isbn = string.IsNullOrWhiteSpace(isbn) ? null : BookIsbn.Normalize(isbn)
            ?? throw new DomainRuleException("Informe um ISBN-10 ou ISBN-13 válido.");
        CategoryIds = Array.AsReadOnly(ids);
    }

    public static string? NormalizePhotoUrl(string? photoUrl)
    {
        var value = string.IsNullOrWhiteSpace(photoUrl) ? null : photoUrl.Trim();
        if (value is not null && (value.Length > MaxPhotoUrlLength ||
            !Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("http" or "https") || string.IsNullOrEmpty(uri.Host)))
        {
            throw new DomainRuleException("Informe uma URL HTTP ou HTTPS válida para a foto.");
        }

        return value;
    }
}

using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal sealed record UserDocument(string Id, string Email, string NormalizedEmail, string PasswordHash)
{
    public static UserDocument FromDomain(User user) =>
        new(user.Id.ToString(), user.Email, user.NormalizedEmail, user.PasswordHash);

    public User ToDomain() => new(Guid.Parse(Id), Email, PasswordHash);
}

internal sealed record CategoryDocument(string Id, string OwnerId, string Name, string NormalizedName,
    string? CanonicalName = null)
{
    public static CategoryDocument FromDomain(Category category) =>
        new(category.Id.ToString(), category.OwnerId.ToString(), category.Name, category.NormalizedName,
            CatalogNames.Key(category.Name));

    public Category ToDomain() => new(Guid.Parse(Id), Guid.Parse(OwnerId), Name);
}

internal sealed record BookDocument(string Id, string OwnerId, string Title, string? Description,
    bool IsRead, string? PhotoUrl, string[] CategoryIds, string? Publisher = null, string? Author = null, string? Isbn = null)
{
    public static BookDocument FromDomain(Book book) =>
        new(book.Id.ToString(), book.OwnerId.ToString(), book.Title, book.Description, book.IsRead,
            book.PhotoUrl, book.CategoryIds.Select(id => id.ToString()).ToArray(), book.Publisher, book.Author, book.Isbn);

    public Book ToDomain() =>
        new(Guid.Parse(Id), Guid.Parse(OwnerId), Title, Description, IsRead, PhotoUrl,
            CategoryIds.Select(Guid.Parse), Publisher, Author, Isbn);
}

internal sealed record CatalogDocument(string Id, string OwnerId, CatalogKind Kind, string Name, string NormalizedName,
    string? CanonicalName = null)
{
    public static CatalogDocument FromDomain(CatalogEntry entry) =>
        new(entry.Id.ToString(), entry.OwnerId.ToString(), entry.Kind, entry.Name, entry.NormalizedName,
            CatalogNames.Key(entry.Name));

    public CatalogEntry ToDomain() => new(Guid.Parse(Id), Guid.Parse(OwnerId), Kind, Name);
}

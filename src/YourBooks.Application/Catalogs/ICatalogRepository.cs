using YourBooks.Domain.Entities;

namespace YourBooks.Application.Catalogs;

public interface ICatalogRepository
{
    Task<IReadOnlyList<CatalogEntry>> ListAsync(Guid ownerId, CatalogKind kind, string? name,
        CancellationToken cancellationToken);
    Task<CatalogEntry?> FindAsync(Guid ownerId, CatalogKind kind, Guid id, CancellationToken cancellationToken);
    Task AddAsync(CatalogEntry entry, CancellationToken cancellationToken);
    Task<bool> UpdateAsync(CatalogEntry entry, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid ownerId, CatalogKind kind, Guid id, CancellationToken cancellationToken);
}

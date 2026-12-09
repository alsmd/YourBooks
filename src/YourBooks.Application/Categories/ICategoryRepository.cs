using YourBooks.Domain.Entities;

namespace YourBooks.Application.Categories;

public interface ICategoryRepository
{
    Task<IReadOnlyList<Category>> ListAsync(Guid ownerId, string? name, CancellationToken cancellationToken);
    Task<Category?> FindAsync(Guid ownerId, Guid id, CancellationToken cancellationToken);
    Task<HashSet<Guid>> FindExistingIdsAsync(Guid ownerId, IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken);
    Task<HashSet<Guid>> FindIdsByNamesAsync(Guid ownerId, IReadOnlyCollection<string> names,
        CancellationToken cancellationToken);
    Task AddAsync(Category category, CancellationToken cancellationToken);
    Task<bool> UpdateAsync(Category category, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken);
}

namespace YourBooks.Domain.Entities;

public enum CatalogKind
{
    Author = 1,
    Publisher = 2
}

public sealed class CatalogEntry
{
    public const int MaxNameLength = 100;

    public Guid Id { get; }
    public Guid OwnerId { get; }
    public CatalogKind Kind { get; }
    public string Name { get; }
    public string NormalizedName => Name.ToUpperInvariant();

    public CatalogEntry(Guid id, Guid ownerId, CatalogKind kind, string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > MaxNameLength)
            throw new DomainRuleException($"Informe um nome de até {MaxNameLength} caracteres.");

        Id = id;
        OwnerId = ownerId;
        Kind = kind;
        Name = name.Trim();
    }
}

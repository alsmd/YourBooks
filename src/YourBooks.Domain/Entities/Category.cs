namespace YourBooks.Domain.Entities;

public sealed class Category
{
    public const int MaxNameLength = 100;

    public Guid Id { get; }
    public Guid OwnerId { get; }
    public string Name { get; }
    public string NormalizedName => Name.ToUpperInvariant();

    public Category(Guid id, Guid ownerId, string name)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > MaxNameLength)
            throw new DomainRuleException($"Informe um nome de até {MaxNameLength} caracteres.");

        Id = id;
        OwnerId = ownerId;
        Name = name.Trim();
    }
}

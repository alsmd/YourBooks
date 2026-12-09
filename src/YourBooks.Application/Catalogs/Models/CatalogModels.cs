using System.ComponentModel.DataAnnotations;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Catalogs.Models;

public sealed record CatalogInput([Required, StringLength(CatalogEntry.MaxNameLength)] string Name);
public sealed record CatalogResult(Guid Id, string Name);
public sealed record CreateCatalogEntryModel(Guid OwnerId, CatalogKind Kind, CatalogInput Input);
public sealed record GetCatalogEntryModel(Guid OwnerId, CatalogKind Kind, Guid Id);
public sealed record ListCatalogEntriesModel(Guid OwnerId, CatalogKind Kind, string? Name);
public sealed record UpdateCatalogEntryModel(Guid OwnerId, CatalogKind Kind, Guid Id, CatalogInput Input);
public sealed record DeleteCatalogEntryModel(Guid OwnerId, CatalogKind Kind, Guid Id);

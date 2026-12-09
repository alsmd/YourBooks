using YourBooks.Application.Catalogs.Models;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Catalogs.Handlers;

public sealed class CreateCatalogEntryHandler(ICatalogRepository catalog)
{
    public async Task<CatalogResult> HandleAsync(CreateCatalogEntryModel model, CancellationToken cancellationToken)
    {
        var entry = new CatalogEntry(Guid.NewGuid(), model.OwnerId, model.Kind, model.Input.Name);
        await catalog.AddAsync(entry, cancellationToken);
        return new CatalogResult(entry.Id, entry.Name);
    }
}

public sealed class GetCatalogEntryHandler(ICatalogRepository catalog)
{
    public async Task<CatalogResult> HandleAsync(GetCatalogEntryModel model, CancellationToken cancellationToken)
    {
        var entry = await catalog.FindAsync(model.OwnerId, model.Kind, model.Id, cancellationToken)
            ?? throw new UseCaseException(Failure.NotFound, "Cadastro não encontrado.");

        return new CatalogResult(entry.Id, entry.Name);
    }
}

public sealed class ListCatalogEntriesHandler(ICatalogRepository catalog)
{
    public async Task<CatalogResult[]> HandleAsync(ListCatalogEntriesModel model, CancellationToken cancellationToken)
    {
        var entries = await catalog.ListAsync(model.OwnerId, model.Kind, model.Name, cancellationToken);
        return entries.Select(entry => new CatalogResult(entry.Id, entry.Name)).ToArray();
    }
}

public sealed class UpdateCatalogEntryHandler(ICatalogRepository catalog)
{
    public async Task<CatalogResult> HandleAsync(UpdateCatalogEntryModel model, CancellationToken cancellationToken)
    {
        var entry = new CatalogEntry(model.Id, model.OwnerId, model.Kind, model.Input.Name);
        if (!await catalog.UpdateAsync(entry, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Cadastro não encontrado.");

        return new CatalogResult(entry.Id, entry.Name);
    }
}

public sealed class DeleteCatalogEntryHandler(ICatalogRepository catalog)
{
    public async Task HandleAsync(DeleteCatalogEntryModel model, CancellationToken cancellationToken)
    {
        if (!await catalog.DeleteAsync(model.OwnerId, model.Kind, model.Id, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Cadastro não encontrado.");
    }
}

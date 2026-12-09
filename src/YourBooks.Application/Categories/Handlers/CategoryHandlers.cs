using YourBooks.Application.Categories.Models;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Categories.Handlers;

public sealed class CreateCategoryHandler(ICategoryRepository categories)
{
    public async Task<CategoryResult> HandleAsync(CreateCategoryModel model, CancellationToken cancellationToken)
    {
        var category = new Category(Guid.NewGuid(), model.OwnerId, model.Input.Name);
        await categories.AddAsync(category, cancellationToken);
        return new CategoryResult(category.Id, category.Name);
    }
}

public sealed class GetCategoryHandler(ICategoryRepository categories)
{
    public async Task<CategoryResult> HandleAsync(GetCategoryModel model, CancellationToken cancellationToken)
    {
        var category = await categories.FindAsync(model.OwnerId, model.Id, cancellationToken)
            ?? throw new UseCaseException(Failure.NotFound, "Categoria não encontrada.");

        return new CategoryResult(category.Id, category.Name);
    }
}

public sealed class ListCategoriesHandler(ICategoryRepository categories)
{
    public async Task<CategoryResult[]> HandleAsync(ListCategoriesModel model, CancellationToken cancellationToken)
    {
        var results = await categories.ListAsync(model.OwnerId, model.Name, cancellationToken);
        return results.Select(category => new CategoryResult(category.Id, category.Name)).ToArray();
    }
}

public sealed class UpdateCategoryHandler(ICategoryRepository categories)
{
    public async Task<CategoryResult> HandleAsync(UpdateCategoryModel model, CancellationToken cancellationToken)
    {
        var category = new Category(model.Id, model.OwnerId, model.Input.Name);
        if (!await categories.UpdateAsync(category, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Categoria não encontrada.");

        return new CategoryResult(category.Id, category.Name);
    }
}

public sealed class DeleteCategoryHandler(ICategoryRepository categories)
{
    public async Task HandleAsync(DeleteCategoryModel model, CancellationToken cancellationToken)
    {
        if (!await categories.DeleteAsync(model.OwnerId, model.Id, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Categoria não encontrada.");
    }
}

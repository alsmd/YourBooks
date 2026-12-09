using System.ComponentModel.DataAnnotations;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Categories.Models;

public sealed record CategoryInput([Required, StringLength(Category.MaxNameLength)] string Name);
public sealed record CategoryResult(Guid Id, string Name);
public sealed record CreateCategoryModel(Guid OwnerId, CategoryInput Input);
public sealed record GetCategoryModel(Guid OwnerId, Guid Id);
public sealed record ListCategoriesModel(Guid OwnerId, string? Name = null);
public sealed record UpdateCategoryModel(Guid OwnerId, Guid Id, CategoryInput Input);
public sealed record DeleteCategoryModel(Guid OwnerId, Guid Id);

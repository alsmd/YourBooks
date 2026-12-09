namespace YourBooks.Application.Common;

public sealed class PageRequest
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public int Page { get; }
    public int PageSize { get; }
    public int Offset { get; }

    public PageRequest(int page, int pageSize)
    {
        var offset = ((long)page - 1) * pageSize;
        if (page < 1 || pageSize is < 1 or > MaxPageSize || offset > int.MaxValue)
            throw new UseCaseException(Failure.InvalidInput, "Informe uma página e um tamanho de página válidos.");

        Page = page;
        PageSize = pageSize;
        Offset = (int)offset;
    }
}

public sealed record PageResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, long TotalItems)
{
    public long TotalPages => TotalItems / PageSize + (TotalItems % PageSize == 0 ? 0 : 1);
}

namespace YourBooks.Application.Common;

public enum Failure
{
    InvalidInput,
    Unauthorized,
    NotFound,
    Conflict,
    UnrecognizedBook,
    ProviderError,
    Unavailable
}

public sealed class UseCaseException(Failure failure, string message) : Exception(message)
{
    public Failure Failure { get; } = failure;
    public int? TokensUsed { get; init; }
}

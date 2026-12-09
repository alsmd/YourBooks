using Microsoft.AspNetCore.Diagnostics;
using MongoDB.Driver;
using YourBooks.Application.Common;
using YourBooks.Domain;

namespace YourBooks.Api.Configuration;

internal sealed class ApiExceptions(ILogger<ApiExceptions> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception,
        CancellationToken cancellationToken)
    {
        var status = exception switch
        {
            UseCaseException { Failure: Failure.InvalidInput } or DomainRuleException => 400,
            UseCaseException { Failure: Failure.Unauthorized } => 401,
            UseCaseException { Failure: Failure.NotFound } => 404,
            UseCaseException { Failure: Failure.Conflict } => 409,
            UseCaseException { Failure: Failure.UnrecognizedBook } => 422,
            UseCaseException { Failure: Failure.ProviderError } => 502,
            UseCaseException { Failure: Failure.Unavailable } or MongoException or TimeoutException => 503,
            _ => 0
        };

        if (status == 0)
            return false;

        var detail = exception.Message;
        if (exception is MongoException or TimeoutException)
        {
            logger.LogWarning("Falha de acesso ao MongoDB ({ExceptionType}).", exception.GetType().Name);
            detail = "Não foi possível acessar o MongoDB.";
        }

        var extensions = exception is UseCaseException { TokensUsed: int tokens }
            ? new Dictionary<string, object?> { ["tokensUsed"] = tokens } : null;
        await Results.Problem(statusCode: status, detail: detail, extensions: extensions).ExecuteAsync(context);
        return true;
    }
}

using System.Net;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using YourBooks.Application.Books;
using YourBooks.Application.Common;

namespace YourBooks.Infrastructure.Storage;

internal sealed class S3BookCoverStorage : IBookCoverStorage, IDisposable
{
    private readonly AmazonS3Client? client;
    private readonly string? bucketName;
    private readonly ILogger<S3BookCoverStorage> logger;

    public S3BookCoverStorage(IConfiguration configuration, ILogger<S3BookCoverStorage> logger)
    {
        this.logger = logger;
        bucketName = configuration["BookCovers:BucketName"]?.Trim();
        var accessKey = configuration["bucket_access_key"]?.Trim();
        var secretKey = configuration["bucket_secret_access_key"]?.Trim();
        var endpoint = configuration["BookCovers:Endpoint"]?.Trim();
        var region = configuration["BookCovers:Region"]?.Trim();
        if (string.IsNullOrWhiteSpace(accessKey) || string.IsNullOrWhiteSpace(secretKey) ||
            string.IsNullOrWhiteSpace(bucketName) || string.IsNullOrWhiteSpace(endpoint) || string.IsNullOrWhiteSpace(region))
            return;

        client = new AmazonS3Client(accessKey, secretKey, new AmazonS3Config
        {
            ServiceURL = endpoint,
            AuthenticationRegion = region,
            ForcePathStyle = configuration.GetValue<bool>("BookCovers:ForcePathStyle"),
            RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
            Timeout = TimeSpan.FromSeconds(20)
        });
    }

    public async Task<Guid> UploadAsync(Stream image, string contentType, CancellationToken cancellationToken)
    {
        var storage = GetClient();
        var id = Guid.NewGuid();
        try
        {
            await storage.PutObjectAsync(new PutObjectRequest
            {
                BucketName = bucketName,
                Key = Key(id),
                InputStream = image,
                ContentType = contentType,
                AutoCloseStream = false,
                UseChunkEncoding = false
            }, cancellationToken);
            return id;
        }
        catch (AmazonServiceException exception)
        {
            throw StorageFailure(exception);
        }
    }

    public async Task<StoredBookCover?> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        var storage = GetClient();
        try
        {
            var response = await storage.GetObjectAsync(bucketName, Key(id), cancellationToken);
            if (response.Headers.ContentType is "image/jpeg" or "image/png" or "image/webp")
                return new StoredBookCover(response.ResponseStream, response.Headers.ContentType);

            response.Dispose();
            return null;
        }
        catch (AmazonS3Exception exception) when (exception.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
        catch (AmazonServiceException exception)
        {
            throw StorageFailure(exception);
        }
    }

    private AmazonS3Client GetClient() => client ??
        throw new UseCaseException(Failure.Unavailable, "O armazenamento de capas ainda não foi configurado.");

    private UseCaseException StorageFailure(AmazonServiceException exception)
    {
        logger.LogWarning("Falha no armazenamento de capas (HTTP {StatusCode}).", (int)exception.StatusCode);
        return new UseCaseException(Failure.Unavailable, "Não foi possível acessar o armazenamento de capas. Tente novamente.");
    }

    private static string Key(Guid id) => $"book-covers/{id:N}";

    public void Dispose() => client?.Dispose();
}

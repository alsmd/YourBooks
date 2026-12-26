using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;
using YourBooks.Application.Auth;
using YourBooks.Application.Books;
using YourBooks.Application.Catalogs;
using YourBooks.Application.Categories;
using YourBooks.Infrastructure.Gemini;
using YourBooks.Infrastructure.Persistence;
using YourBooks.Infrastructure.Security;
using YourBooks.Infrastructure.Storage;

namespace YourBooks.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var mongoUri = new[] { configuration["MONGO_URI"], configuration["MONGO_URL"], configuration["Mongo:ConnectionString"] }
            .FirstOrDefault(value => !string.IsNullOrWhiteSpace(value))
            ?? throw new InvalidOperationException("Configure MONGO_URI com a conexão do MongoDB.");
        MongoClientSettings mongoSettings;
        try
        {
            mongoSettings = MongoClientSettings.FromConnectionString(mongoUri.Trim());
        }
        catch (Exception exception) when (exception is FormatException or ArgumentException or MongoConfigurationException)
        {
            throw new InvalidOperationException("Configure MONGO_URI com uma URI MongoDB válida.");
        }

        var databaseName = configuration["Mongo:DatabaseName"]?.Trim();
        services.AddSingleton<IMongoClient>(_ => new MongoClient(mongoSettings));
        services.AddSingleton(provider => provider.GetRequiredService<IMongoClient>()
            .GetDatabase(string.IsNullOrEmpty(databaseName) ? "yourbooks" : databaseName));
        services.AddSingleton<MongoLibrary>();
        services.AddSingleton<IUserRepository, MongoUserRepository>();
        services.AddSingleton<ICategoryRepository, MongoCategoryRepository>();
        services.AddSingleton<IBookRepository, MongoBookRepository>();
        services.AddSingleton<ICatalogRepository, MongoCatalogRepository>();
        services.AddSingleton<IPasswordService, IdentityPasswordService>();
        services.AddSingleton<IBookCoverStorage, S3BookCoverStorage>();

        var apiKey = configuration["GEMINI_API_KEY"]?.Trim();
        var model = configuration["GEMINI_MODEL"]?.Trim();
        services.AddSingleton(new GeminiSettings(apiKey, string.IsNullOrWhiteSpace(model)
            ? "gemini-3.5-flash-lite" : model));
        services.AddHttpClient<IBookRecognitionService, GeminiRecognitionService>("Gemini", client =>
        {
            client.BaseAddress = new Uri("https://generativelanguage.googleapis.com/v1beta/");
            client.Timeout = TimeSpan.FromSeconds(45);
        }).RedactLoggedHeaders(["x-goog-api-key"]);
        services.AddHttpClient<PublicCoverLookup>().ConfigurePrimaryHttpMessageHandler(PublicCoverLookup.CreateHandler)
            .RemoveAllLoggers();

        return services;
    }
}

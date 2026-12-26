using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using YourBooks.Api.Configuration;
using YourBooks.Api.Security;
using YourBooks.Application.Auth;
using YourBooks.Application.Auth.Handlers;
using YourBooks.Application.Books.Handlers;
using YourBooks.Application.Catalogs.Handlers;
using YourBooks.Application.Categories.Handlers;
using YourBooks.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
if (builder.Configuration["PORT"] is { Length: > 0 } configuredPort)
{
    if (!int.TryParse(configuredPort, out var port) || port is < 1 or > 65_535)
        throw new InvalidOperationException("Configure PORT com um número de 1 a 65535.");

    builder.WebHost.UseUrls($"http://*:{port}");
}

var services = builder.Services;
var jwt = JwtSettings.Load(builder.Configuration, builder.Environment.IsDevelopment());

services.AddControllers();
services.AddProblemDetails();
services.AddHealthChecks().AddCheck<MongoHealthCheck>("mongodb", timeout: TimeSpan.FromSeconds(5));
services.AddExceptionHandler<ApiExceptions>();
services.AddYourBooksOpenApi();
services.AddInfrastructure(builder.Configuration);
services.AddSingleton(TimeProvider.System);
services.AddSingleton(jwt);
services.AddSingleton<IAccessTokenIssuer, JwtAccessTokenIssuer>();

services.AddScoped<RegisterHandler>();
services.AddScoped<LoginHandler>();
services.AddScoped<BookCategories>();
services.AddScoped<CreateBookHandler>();
services.AddScoped<GetBookHandler>();
services.AddScoped<ListBooksHandler>();
services.AddScoped<UpdateBookHandler>();
services.AddScoped<UpdateBookCoverHandler>();
services.AddScoped<DeleteBookHandler>();
services.AddScoped<RecognizeBookHandler>();
services.AddScoped<RecognizeBookByIsbnHandler>();
services.AddScoped<CreateCategoryHandler>();
services.AddScoped<GetCategoryHandler>();
services.AddScoped<ListCategoriesHandler>();
services.AddScoped<UpdateCategoryHandler>();
services.AddScoped<DeleteCategoryHandler>();
services.AddScoped<CreateCatalogEntryHandler>();
services.AddScoped<GetCatalogEntryHandler>();
services.AddScoped<ListCatalogEntriesHandler>();
services.AddScoped<UpdateCatalogEntryHandler>();
services.AddScoped<DeleteCatalogEntryHandler>();

services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.MapInboundClaims = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = jwt.Issuer,
        ValidateAudience = true,
        ValidAudience = jwt.Audience,
        ValidateLifetime = true,
        RequireExpirationTime = true,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = jwt.Key,
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        ClockSkew = TimeSpan.FromSeconds(15)
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = context =>
        {
            var subject = context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            if (!Guid.TryParse(subject, out var userId) || userId == Guid.Empty)
                context.Fail("Token sem identificador de usuário válido.");

            return Task.CompletedTask;
        }
    };
});
services.AddAuthorization();

var app = builder.Build();
app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Swagger:Enabled"))
{
    app.MapOpenApi("/swagger/{documentName}/swagger.json");
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("./v1/swagger.json", "YourBooks API v1");
        options.UseRequestInterceptor("""
            function (request) {
                const header = Object.keys(request.headers ?? {}).find(name => name.toLowerCase() === "authorization");
                if (header && typeof request.headers[header] === "string") {
                    request.headers[header] = request.headers[header].trim().replace(/^(?:Bearer\s+)+/i, "Bearer ");
                }
                return request;
            }
            """);
    });
    app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
}

app.MapHealthChecks("/healthz").AllowAnonymous().ExcludeFromDescription();
app.MapControllers();
app.Run();

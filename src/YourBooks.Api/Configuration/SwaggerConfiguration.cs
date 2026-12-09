using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi;

namespace YourBooks.Api.Configuration;

internal static class SwaggerConfiguration
{
    private const string Scheme = "Bearer";

    public static IServiceCollection AddYourBooksOpenApi(this IServiceCollection services) =>
        services.AddOpenApi(options =>
        {
            options.OpenApiVersion = OpenApiSpecVersion.OpenApi3_0;
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info.Title = "YourBooks API";
                document.Info.Description = """
                    Para testar as rotas protegidas, execute `POST /api/auth/login` ou
                    `POST /api/auth/register` e copie o campo `token` da resposta.
                    Clique em **Authorize** no topo da página ou no cadeado da rota.
                    Cole o token em **Value** e confirme em **Authorize**.
                    O Swagger envia o cabeçalho `Authorization: Bearer <token>` nas rotas protegidas.
                    """;
                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes[Scheme] = new OpenApiSecurityScheme
                {
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT",
                    Description = "Cole o campo `token` retornado pelo cadastro ou login em **Value**."
                };

                return Task.CompletedTask;
            });
            options.AddOperationTransformer((operation, context, _) =>
            {
                var metadata = context.Description.ActionDescriptor.EndpointMetadata;
                if (metadata.OfType<IAuthorizeData>().Any() && !metadata.OfType<IAllowAnonymous>().Any())
                {
                    operation.Security ??= [];
                    operation.Security.Add(new OpenApiSecurityRequirement
                    {
                        [new OpenApiSecuritySchemeReference(Scheme, context.Document)] = []
                    });
                }

                return Task.CompletedTask;
            });
        });
}

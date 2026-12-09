FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /source
COPY global.json Directory.Build.props ./
COPY src/YourBooks.Domain/YourBooks.Domain.csproj src/YourBooks.Domain/
COPY src/YourBooks.Application/YourBooks.Application.csproj src/YourBooks.Application/
COPY src/YourBooks.Infrastructure/YourBooks.Infrastructure.csproj src/YourBooks.Infrastructure/
COPY src/YourBooks.Api/YourBooks.Api.csproj src/YourBooks.Api/
RUN dotnet restore src/YourBooks.Api/YourBooks.Api.csproj
COPY src/ src/
RUN dotnet publish src/YourBooks.Api/YourBooks.Api.csproj -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "YourBooks.Api.dll"]

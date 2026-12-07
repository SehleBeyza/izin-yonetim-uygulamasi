# Stage 1: Build & Publish
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Layer caching icin once csproj kopyala ve restore et
COPY IzinYonetim.Api/IzinYonetim.Api.csproj IzinYonetim.Api/
RUN dotnet restore IzinYonetim.Api/IzinYonetim.Api.csproj

# Kaynak kodlari kopyala ve Release publish al
COPY IzinYonetim.Api/ IzinYonetim.Api/
RUN dotnet publish IzinYonetim.Api/IzinYonetim.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    /p:UseAppHost=false

# Stage 2: Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

COPY --from=build /app/publish .

USER $APP_UID
ENTRYPOINT ["dotnet", "IzinYonetim.Api.dll"]

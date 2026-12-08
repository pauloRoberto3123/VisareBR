using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;
using System.Collections.Generic;
using VisareBR.Api.Observability;
using Xunit;

namespace VisareBR.Tests;

public class ObservabilityTests
{
    private sealed class FakeHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "VisareBR.Api";
        public string ContentRootPath { get; set; } = ".";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    [Theory]
    [InlineData("/health", false)]
    [InlineData("/health/live", false)]
    [InlineData("/assets/index-123.js", false)]
    [InlineData("/favicon.ico", false)]
    [InlineData("/robots.txt", false)]
    [InlineData("/logo.png", false)]
    [InlineData("/styles/main.css", false)]
    [InlineData("/", true)]
    [InlineData("/api/blog", true)]
    [InlineData("/api/ds160", true)]
    [InlineData("/artigos/visto-americano", true)]
    [InlineData("/imagens/artigos/visto-americano.webp", true)]
    [InlineData("/sitemap.xml", true)]
    public void ShouldTraceHttpRequest_ShouldFilterStaticAndHealthPaths(string path, bool expected)
    {
        bool actual = OpenTelemetryExtensions.ShouldTraceHttpRequest(new PathString(path));
        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData("Googlebot/2.1 (+http://www.google.com/bot.html)", "crawler")]
    [InlineData("WhatsApp/2.23.20.0 A", "crawler")]
    [InlineData("facebookexternalhit/1.1", "crawler")]
    [InlineData("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "browser_or_client")]
    [InlineData("", "unknown")]
    [InlineData(null, "unknown")]
    public void ClassifyUserAgent_ShouldIdentifyCrawlersSafely(string? userAgent, string expected)
    {
        string actual = OpenTelemetryExtensions.ClassifyUserAgent(userAgent);
        Assert.Equal(expected, actual);
    }

    [Theory]
    [InlineData(200, 512, MemoryPressureLevel.Normal)]
    [InlineData(384, 512, MemoryPressureLevel.Warning)]  // 75.0%
    [InlineData(451, 512, MemoryPressureLevel.Critical)] // 88.1%
    public void EvaluateSnapshot_ShouldClassifyMemoryPressureLevels(
        long workingSetMb,
        double containerLimitMb,
        MemoryPressureLevel expectedLevel)
    {
        long bytesPerMb = 1024L * 1024L;
        var snapshot = MemoryPressureMonitorService.EvaluateSnapshot(
            workingSetBytes: workingSetMb * bytesPerMb,
            heapSizeBytes: 120L * bytesPerMb,
            committedBytes: 180L * bytesPerMb,
            gen0Collections: 10,
            gen1Collections: 3,
            gen2Collections: 1,
            containerLimitMb: containerLimitMb);

        Assert.Equal(expectedLevel, snapshot.PressureLevel);
        Assert.Equal(workingSetMb, snapshot.WorkingSetMb);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("http://localhost:4317")]
    public void AddVisareObservability_ShouldRegisterProvidersWithOrWithoutOtlpEndpoint(string? otlpEndpoint)
    {
        var configValues = new Dictionary<string, string?>();
        if (otlpEndpoint != null)
        {
            configValues["OTEL_EXPORTER_OTLP_ENDPOINT"] = otlpEndpoint;
        }

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddVisareObservability(configuration, new FakeHostEnvironment("Production"));

        using var provider = services.BuildServiceProvider();

        Assert.NotNull(provider.GetService<TracerProvider>());
        Assert.NotNull(provider.GetService<MeterProvider>());
        Assert.NotNull(provider.GetService<HealthCheckService>());
        Assert.Contains(provider.GetServices<IHostedService>(), s => s is MemoryPressureMonitorService);
    }
}

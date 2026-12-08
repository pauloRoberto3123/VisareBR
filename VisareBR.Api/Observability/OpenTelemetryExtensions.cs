using System.Reflection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using Npgsql;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using VisareBR.Core.Data;

namespace VisareBR.Api.Observability;

public static class OpenTelemetryExtensions
{
    private static readonly string[] ExcludedStaticExtensions =
    [
        ".js", ".css", ".map", ".svg", ".png", ".jpg", ".jpeg", ".ico", ".woff", ".woff2", ".txt"
    ];

    public static WebApplicationBuilder AddVisareObservability(this WebApplicationBuilder builder)
    {
        builder.Services.AddVisareObservability(
            builder.Configuration,
            builder.Environment,
            builder.Logging);
        return builder;
    }

    public static IServiceCollection AddVisareObservability(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment,
        ILoggingBuilder? loggingBuilder = null)
    {
        services.Configure<MemoryMonitorOptions>(
            configuration.GetSection("Observability:Memory"));

        string? envOtlpEndpoint = Environment.GetEnvironmentVariable("OTEL_EXPORTER_OTLP_ENDPOINT");
        string? otlpEndpoint = ResolveOtlpEndpoint(configuration);
        bool hasOtlpEndpoint = !string.IsNullOrWhiteSpace(otlpEndpoint);
        bool hasEnvOtlpEndpoint = !string.IsNullOrWhiteSpace(envOtlpEndpoint);
        string serviceName = configuration["OTEL_SERVICE_NAME"] ?? VisareBRTelemetry.ServiceName;
        string serviceVersion = Assembly.GetExecutingAssembly().GetName().Version?.ToString() ?? "1.0.0";

        var otelBuilder = services.AddOpenTelemetry()
            .ConfigureResource(resource => resource
                .AddService(
                    serviceName: serviceName,
                    serviceVersion: serviceVersion,
                    serviceInstanceId: Environment.MachineName)
                .AddAttributes(new Dictionary<string, object>
                {
                    ["deployment.environment"] = environment.EnvironmentName
                }))
            .WithTracing(tracing =>
            {
                tracing
                    .AddSource(VisareBRTelemetry.ActivitySourceName)
                    .AddAspNetCoreInstrumentation(options =>
                    {
                        options.RecordException = true;
                        options.Filter = httpContext => ShouldTraceHttpRequest(httpContext.Request.Path);
                        options.EnrichWithHttpRequest = (activity, request) =>
                        {
                            activity.SetTag("http.user_agent_kind", ClassifyUserAgent(request.Headers.UserAgent.ToString()));
                        };
                    })
                    .AddHttpClientInstrumentation(options =>
                    {
                        options.RecordException = true;
                    })
                    .AddNpgsql();

                if (hasOtlpEndpoint)
                {
                    tracing.AddOtlpExporter(otlp => ConfigureOtlpExporter(otlp, otlpEndpoint!, hasEnvOtlpEndpoint));
                }
            })
            .WithMetrics(metrics =>
            {
                metrics
                    .AddMeter(VisareBRTelemetry.MeterName)
                    .AddAspNetCoreInstrumentation()
                    .AddHttpClientInstrumentation()
                    .AddRuntimeInstrumentation()
                    .AddProcessInstrumentation()
                    .AddMeter("Npgsql");

                if (hasOtlpEndpoint)
                {
                    metrics.AddOtlpExporter((otlp, readerOptions) =>
                    {
                        ConfigureOtlpExporter(otlp, otlpEndpoint!, hasEnvOtlpEndpoint);
                        readerOptions.PeriodicExportingMetricReaderOptions.ExportIntervalMilliseconds = 15000;
                    });
                }
            });

        if (loggingBuilder != null)
        {
            loggingBuilder.Configure(options =>
            {
                options.ActivityTrackingOptions =
                    ActivityTrackingOptions.TraceId | ActivityTrackingOptions.SpanId;
            });

            if (!environment.IsDevelopment())
            {
                loggingBuilder.AddJsonConsole(json =>
                {
                    json.IncludeScopes = true;
                    json.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
                    json.UseUtcTimestamp = true;
                });
            }

            loggingBuilder.AddOpenTelemetry(otelLogs =>
            {
                otelLogs.IncludeFormattedMessage = true;
                otelLogs.IncludeScopes = true;
                otelLogs.ParseStateValues = true;

                if (hasOtlpEndpoint)
                {
                    otelLogs.AddOtlpExporter(otlp => ConfigureOtlpExporter(otlp, otlpEndpoint!, hasEnvOtlpEndpoint));
                }
            });
        }

        services.AddHostedService<MemoryPressureMonitorService>();

        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database", failureStatus: HealthStatus.Unhealthy)
            .AddCheck<MemoryHealthCheck>("memory", failureStatus: HealthStatus.Degraded);

        return services;
    }

    public static bool ShouldTraceHttpRequest(PathString path)
    {
        string value = path.Value ?? string.Empty;
        if (string.IsNullOrEmpty(value)) return true;

        if (value.StartsWith("/health", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase) ||
            value.Equals("/favicon.ico", StringComparison.OrdinalIgnoreCase) ||
            value.Equals("/robots.txt", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        foreach (string ext in ExcludedStaticExtensions)
        {
            if (value.EndsWith(ext, StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
        }

        return true;
    }

    public static string ClassifyUserAgent(string? userAgent)
    {
        if (string.IsNullOrWhiteSpace(userAgent)) return "unknown";

        if (userAgent.Contains("bot", StringComparison.OrdinalIgnoreCase) ||
            userAgent.Contains("crawl", StringComparison.OrdinalIgnoreCase) ||
            userAgent.Contains("spider", StringComparison.OrdinalIgnoreCase) ||
            userAgent.Contains("Google", StringComparison.OrdinalIgnoreCase) ||
            userAgent.Contains("WhatsApp", StringComparison.OrdinalIgnoreCase) ||
            userAgent.Contains("facebookexternalhit", StringComparison.OrdinalIgnoreCase))
        {
            return "crawler";
        }

        return "browser_or_client";
    }

    private static string? ResolveOtlpEndpoint(IConfiguration configuration) =>
        configuration["OTEL_EXPORTER_OTLP_ENDPOINT"]
        ?? configuration["Observability:OtlpEndpoint"];

    private static void ConfigureOtlpExporter(OtlpExporterOptions options, string endpoint, bool hasEnvOtlpEndpoint)
    {
        // Only override Endpoint when configured via appsettings/IConfiguration instead of OTEL_EXPORTER_OTLP_ENDPOINT;
        // setting options.Endpoint programmatically disables the SDK's automatic /v1/{signal} path appending for http/protobuf.
        if (!hasEnvOtlpEndpoint)
        {
            options.Endpoint = new Uri(endpoint);
        }

        // Keep queue/export memory small for 512 MB containers
        options.BatchExportProcessorOptions = new BatchExportActivityProcessorOptions
        {
            MaxQueueSize = 1024,
            MaxExportBatchSize = 256,
            ScheduledDelayMilliseconds = 5000
        };
    }
}

public sealed class MemoryHealthCheck : IHealthCheck
{
    private readonly IOptions<MemoryMonitorOptions> _options;

    public MemoryHealthCheck(IOptions<MemoryMonitorOptions> options)
    {
        _options = options;
    }

    public Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var opts = _options.Value;
        var snapshot = MemoryPressureMonitorService.CaptureSnapshot(
            opts.ContainerMemoryLimitMb,
            opts.WarningThresholdPercent,
            opts.CriticalThresholdPercent);

        var data = new Dictionary<string, object>
        {
            ["workingSetMb"] = snapshot.WorkingSetMb,
            ["heapSizeMb"] = snapshot.HeapSizeMb,
            ["committedMb"] = snapshot.CommittedMb,
            ["limitMb"] = snapshot.ContainerLimitMb,
            ["utilizationPercent"] = snapshot.UtilizationPercent,
            ["gen0"] = snapshot.Gen0Collections,
            ["gen1"] = snapshot.Gen1Collections,
            ["gen2"] = snapshot.Gen2Collections
        };

        if (snapshot.PressureLevel == MemoryPressureLevel.Critical)
        {
            return Task.FromResult(HealthCheckResult.Degraded(
                $"Critical memory pressure ({snapshot.UtilizationPercent}% of {snapshot.ContainerLimitMb}MB).",
                data: data));
        }

        return Task.FromResult(HealthCheckResult.Healthy(
            $"Memory OK ({snapshot.WorkingSetMb}MB / {snapshot.ContainerLimitMb}MB).",
            data: data));
    }
}

public sealed class DatabaseHealthCheck : IHealthCheck
{
    private readonly ApplicationDbContext _context;

    public DatabaseHealthCheck(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        try
        {
            bool canConnect = await _context.Database.CanConnectAsync(cancellationToken);
            return canConnect
                ? HealthCheckResult.Healthy("PostgreSQL connection OK.")
                : HealthCheckResult.Unhealthy("PostgreSQL connection failed.");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("PostgreSQL connection threw an exception.", ex);
        }
    }
}

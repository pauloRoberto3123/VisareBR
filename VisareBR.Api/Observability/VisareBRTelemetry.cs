using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace VisareBR.Api.Observability;

/// <summary>
/// Centralized OpenTelemetry instruments (ActivitySource and Meter) for VisareBR.Api.
/// </summary>
public static class VisareBRTelemetry
{
    public const string ServiceName = "visarebr-api";
    public const string ActivitySourceName = "VisareBR.Api";
    public const string MeterName = "VisareBR.Api";

    public static readonly ActivitySource ActivitySource = new(ActivitySourceName, "1.0.0");
    public static readonly Meter Meter = new(MeterName, "1.0.0");

    public static readonly Counter<long> ImageConversions = Meter.CreateCounter<long>(
        "visarebr.images.conversions",
        unit: "{conversion}",
        description: "Number of image conversions or projections processed.");

    public static readonly Histogram<double> ImageConversionDurationMs = Meter.CreateHistogram<double>(
        "visarebr.images.duration_ms",
        unit: "ms",
        description: "Duration of ImageSharp WebP image conversions in milliseconds.");

    public static readonly Histogram<long> ImagePayloadBytes = Meter.CreateHistogram<long>(
        "visarebr.images.payload_bytes",
        unit: "By",
        description: "Size in bytes of served or converted WebP image payloads.");

    public static readonly Counter<long> PrerenderRequests = Meter.CreateCounter<long>(
        "visarebr.prerender.requests",
        unit: "{request}",
        description: "Number of SSR prerender requests handled by SpaPrerenderService.");

    public static readonly Histogram<double> PrerenderDurationMs = Meter.CreateHistogram<double>(
        "visarebr.prerender.duration_ms",
        unit: "ms",
        description: "Duration of SSR HTML prerendering in milliseconds.");

    public static readonly Counter<long> CacheOperations = Meter.CreateCounter<long>(
        "visarebr.cache.operations",
        unit: "{operation}",
        description: "IMemoryCache operations by region and outcome (hit, miss, evict).");

    public static readonly Counter<long> Ds160Events = Meter.CreateCounter<long>(
        "visarebr.ds160.events",
        unit: "{event}",
        description: "Anonymous DS-160 workflow events without PII.");

    public static readonly Counter<long> SeoRedirects = Meter.CreateCounter<long>(
        "visarebr.seo.redirects",
        unit: "{redirect}",
        description: "Server-side 301 SEO redirects served by the API.");

    public static readonly Counter<long> AdminActions = Meter.CreateCounter<long>(
        "visarebr.admin.actions",
        unit: "{action}",
        description: "Authenticated admin CMS actions (drafts, publishes, redirects).");

    public static readonly Counter<long> ProfileEvaluationLeads = Meter.CreateCounter<long>(
        "visarebr.profile_evaluation.leads",
        unit: "{lead}",
        description: "Profile evaluation leads submitted, grouped by normalized UTM source bucket.");

    static VisareBRTelemetry()
    {
        Meter.CreateObservableGauge(
            "visarebr.process.working_set_bytes",
            () => Environment.WorkingSet,
            unit: "By",
            description: "Current physical memory (working set) used by the API process.");

        Meter.CreateObservableGauge(
            "visarebr.gc.heap_size_bytes",
            () => GC.GetGCMemoryInfo().HeapSizeBytes,
            unit: "By",
            description: "Managed GC heap size in bytes.");

        Meter.CreateObservableGauge(
            "visarebr.gc.committed_bytes",
            () => GC.GetGCMemoryInfo().TotalCommittedBytes,
            unit: "By",
            description: "Total committed managed memory in bytes.");
    }

    public static Activity? StartActivity(string name, ActivityKind kind = ActivityKind.Internal) =>
        ActivitySource.StartActivity(name, kind);

    public static void RecordImageConversion(string source, double durationMs, long outputBytes, bool converted)
    {
        var tags = new TagList
        {
            { "source", source },
            { "converted", converted }
        };
        ImageConversions.Add(1, tags);
        ImageConversionDurationMs.Record(durationMs, tags);
        if (outputBytes > 0)
        {
            ImagePayloadBytes.Record(outputBytes, new TagList { { "source", source } });
        }
    }

    public static void RecordPrerender(string routeType, bool cacheHit, double durationMs)
    {
        var tags = new TagList
        {
            { "route_type", routeType },
            { "cache_hit", cacheHit }
        };
        PrerenderRequests.Add(1, tags);
        PrerenderDurationMs.Record(durationMs, tags);
    }

    public static void RecordCacheOperation(string region, string result)
    {
        CacheOperations.Add(1, new TagList
        {
            { "cache_region", region },
            { "result", result }
        });
    }

    public static void RecordDs160Event(string action)
    {
        Ds160Events.Add(1, new TagList { { "action", action } });
    }

    public static void RecordSeoRedirect(string kind)
    {
        SeoRedirects.Add(1, new TagList { { "kind", kind } });
    }

    public static void RecordAdminAction(string action)
    {
        AdminActions.Add(1, new TagList { { "action", action } });
    }

    public static void RecordProfileEvaluationLead(string? utmSource)
    {
        string bucket = NormalizeUtmBucket(utmSource);
        ProfileEvaluationLeads.Add(1, new TagList { { "utm_bucket", bucket } });
    }

    public static string NormalizeUtmBucket(string? utmSource)
    {
        if (string.IsNullOrWhiteSpace(utmSource)) return "direct";

        string lower = utmSource.Trim().ToLowerInvariant();
        if (lower.Contains("youtube")) return "youtube";
        if (lower.Contains("instagram")) return "instagram";
        if (lower.Contains("tiktok")) return "tiktok";
        if (lower.Contains("google")) return "google";
        if (lower.Contains("facebook") || lower.Contains("meta")) return "facebook";
        if (lower.Contains("whatsapp")) return "whatsapp";
        return "other";
    }
}

using Microsoft.Extensions.Options;

namespace VisareBR.Api.Observability;

public sealed class MemoryMonitorOptions
{
    public double ContainerMemoryLimitMb { get; set; } = 512.0;
    public double WarningThresholdPercent { get; set; } = 75.0;
    public double CriticalThresholdPercent { get; set; } = 88.0;
    public int PollIntervalSeconds { get; set; } = 30;
}

public readonly record struct MemorySnapshot(
    double WorkingSetMb,
    double HeapSizeMb,
    double CommittedMb,
    double ContainerLimitMb,
    double UtilizationPercent,
    int Gen0Collections,
    int Gen1Collections,
    int Gen2Collections,
    MemoryPressureLevel PressureLevel);

public enum MemoryPressureLevel
{
    Normal,
    Warning,
    Critical
}

/// <summary>
/// Periodically evaluates process and GC memory usage so pre-OOM pressure is logged externally before container termination.
/// </summary>
public sealed class MemoryPressureMonitorService : BackgroundService
{
    private const double BytesPerMegabyte = 1024.0 * 1024.0;
    private readonly ILogger<MemoryPressureMonitorService> _logger;
    private readonly MemoryMonitorOptions _options;

    public MemoryPressureMonitorService(
        ILogger<MemoryPressureMonitorService> logger,
        IOptions<MemoryMonitorOptions> options)
    {
        _logger = logger;
        _options = options.Value;
    }

    public static MemorySnapshot CaptureSnapshot(
        double containerLimitMb = 512.0,
        double warningThresholdPercent = 75.0,
        double criticalThresholdPercent = 88.0)
    {
        var gcInfo = GC.GetGCMemoryInfo();
        long workingSetBytes = Environment.WorkingSet;

        return EvaluateSnapshot(
            workingSetBytes,
            gcInfo.HeapSizeBytes,
            gcInfo.TotalCommittedBytes,
            GC.CollectionCount(0),
            GC.CollectionCount(1),
            GC.CollectionCount(2),
            containerLimitMb,
            warningThresholdPercent,
            criticalThresholdPercent);
    }

    public static MemorySnapshot EvaluateSnapshot(
        long workingSetBytes,
        long heapSizeBytes,
        long committedBytes,
        int gen0Collections,
        int gen1Collections,
        int gen2Collections,
        double containerLimitMb = 512.0,
        double warningThresholdPercent = 75.0,
        double criticalThresholdPercent = 88.0)
    {
        double safeLimitMb = containerLimitMb > 0 ? containerLimitMb : 512.0;
        double workingSetMb = Math.Round(workingSetBytes / BytesPerMegabyte, 2);
        double heapSizeMb = Math.Round(heapSizeBytes / BytesPerMegabyte, 2);
        double committedMb = Math.Round(committedBytes / BytesPerMegabyte, 2);
        double utilizationPercent = Math.Round((workingSetMb / safeLimitMb) * 100.0, 1);

        MemoryPressureLevel level = utilizationPercent >= criticalThresholdPercent
            ? MemoryPressureLevel.Critical
            : utilizationPercent >= warningThresholdPercent
                ? MemoryPressureLevel.Warning
                : MemoryPressureLevel.Normal;

        return new MemorySnapshot(
            workingSetMb,
            heapSizeMb,
            committedMb,
            safeLimitMb,
            utilizationPercent,
            gen0Collections,
            gen1Collections,
            gen2Collections,
            level);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        int intervalSeconds = Math.Clamp(_options.PollIntervalSeconds, 5, 300);
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(intervalSeconds));

        while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken))
        {
            var snapshot = CaptureSnapshot(
                _options.ContainerMemoryLimitMb,
                _options.WarningThresholdPercent,
                _options.CriticalThresholdPercent);

            if (snapshot.PressureLevel == MemoryPressureLevel.Critical)
            {
                _logger.LogError(
                    "CRITICAL memory pressure: WorkingSet={WorkingSetMb}MB ({UtilizationPercent}% of {LimitMb}MB), Heap={HeapSizeMb}MB, Committed={CommittedMb}MB, GC=[{Gen0}/{Gen1}/{Gen2}]",
                    snapshot.WorkingSetMb,
                    snapshot.UtilizationPercent,
                    snapshot.ContainerLimitMb,
                    snapshot.HeapSizeMb,
                    snapshot.CommittedMb,
                    snapshot.Gen0Collections,
                    snapshot.Gen1Collections,
                    snapshot.Gen2Collections);
            }
            else if (snapshot.PressureLevel == MemoryPressureLevel.Warning)
            {
                _logger.LogWarning(
                    "Elevated memory pressure: WorkingSet={WorkingSetMb}MB ({UtilizationPercent}% of {LimitMb}MB), Heap={HeapSizeMb}MB, Committed={CommittedMb}MB, GC=[{Gen0}/{Gen1}/{Gen2}]",
                    snapshot.WorkingSetMb,
                    snapshot.UtilizationPercent,
                    snapshot.ContainerLimitMb,
                    snapshot.HeapSizeMb,
                    snapshot.CommittedMb,
                    snapshot.Gen0Collections,
                    snapshot.Gen1Collections,
                    snapshot.Gen2Collections);
            }
            else
            {
                _logger.LogDebug(
                    "Memory heartbeat: WorkingSet={WorkingSetMb}MB ({UtilizationPercent}% of {LimitMb}MB), Heap={HeapSizeMb}MB",
                    snapshot.WorkingSetMb,
                    snapshot.UtilizationPercent,
                    snapshot.ContainerLimitMb,
                    snapshot.HeapSizeMb);
            }
        }
    }
}

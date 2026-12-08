using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using VisareBR.Api.Controllers;
using VisareBR.Api.Observability;
using VisareBR.Core.Data;
using VisareBR.Core.Entities;
using Xunit;

namespace VisareBR.Tests;

public class ProfileEvaluationLeadsTests
{
    private static ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        var config = new Mock<IConfiguration>();
        config.Setup(c => c["EncryptionKey"]).Returns("Test_Super_Secret_Key_2026_Key!");

        return new ApplicationDbContext(options, config.Object);
    }

    [Theory]
    [InlineData("youtube", "youtube")]
    [InlineData("YouTube_Ads", "youtube")]
    [InlineData("instagram", "instagram")]
    [InlineData("tiktok", "tiktok")]
    [InlineData("google", "google")]
    [InlineData("facebook", "facebook")]
    [InlineData(null, "direct")]
    [InlineData("", "direct")]
    [InlineData("newsletter_parceiro", "other")]
    public void NormalizeUtmBucket_ShouldGroupSourcesForLowCardinalityMetrics(string? utmSource, string expected)
    {
        Assert.Equal(expected, VisareBRTelemetry.NormalizeUtmBucket(utmSource));
    }

    [Fact]
    public async Task CreateLead_ShouldRejectMissingRequiredFields()
    {
        using var context = CreateContext();
        var controller = new ProfileEvaluationsController(context);

        var result = await controller.CreateLead(new ProfileEvaluationsController.CreateProfileEvaluationLeadDto());
        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task CreateGetAndDeleteLead_ShouldPersistAndReturnAttributionData()
    {
        using var context = CreateContext();
        var controller = new ProfileEvaluationsController(context);

        var createResult = await controller.CreateLead(new ProfileEvaluationsController.CreateProfileEvaluationLeadDto
        {
            Protocol = "VS-2026-9999",
            ApplicantName = "Maria Teste",
            Whatsapp = "19999998888",
            Objective = "Turismo ou visitar família/amigos",
            RecommendedVisa = "Visto B1/B2",
            EstimatedApprovalPercent = 82,
            LevelLabel = "Forte",
            UtmSource = "youtube",
            UtmMedium = "video",
            UtmCampaign = "b1b2_2026",
            Referrer = "https://www.youtube.com/",
            LandingPage = "/artigos/visto-americano?utm_source=youtube",
            OriginPage = "/artigos/visto-americano"
        });

        Assert.IsType<OkObjectResult>(createResult);

        var listResult = await controller.GetAllAdmin();
        var okList = Assert.IsType<OkObjectResult>(listResult.Result);
        var leads = Assert.IsAssignableFrom<IEnumerable<ProfileEvaluationLead>>(okList.Value).ToList();

        var saved = Assert.Single(leads);
        Assert.Equal("VS-2026-9999", saved.Protocol);
        Assert.Equal("youtube", saved.UtmSource);
        Assert.Equal("video", saved.UtmMedium);
        Assert.Equal("b1b2_2026", saved.UtmCampaign);
        Assert.Equal("/artigos/visto-americano", saved.OriginPage);

        var deleteResult = await controller.DeleteLead(saved.Id);
        Assert.IsType<NoContentResult>(deleteResult);
        Assert.Empty(await context.ProfileEvaluationLeads.ToListAsync());
    }
}

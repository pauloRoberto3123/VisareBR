using Microsoft.AspNetCore.Identity;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace VisareBR.Core.Entities;

public class ApplicationUser : IdentityUser
{
    public string FullName { get; set; } = string.Empty;
}

public class Article
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    public int ReadTimeMinutes { get; set; }
    public string FeaturedImageUrl { get; set; } = string.Empty;

    // SEO Properties
    public string MetaTitle { get; set; } = string.Empty;
    public string MetaDescription { get; set; } = string.Empty;
    public List<string> Tags { get; set; } = new();

    // Polymorphic Content Blocks
    public List<ArticleBlock> ContentBlocks { get; set; } = new();

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public string AuthorId { get; set; } = string.Empty;
    public ApplicationUser? Author { get; set; }
    public string? AuthorName { get; set; }
    public bool ShowInVisaDropdown { get; set; } = false;
    public bool ShowInOthersDropdown { get; set; } = false;
    public bool IsPublished { get; set; } = true;
    public string? DraftJson { get; set; }
    public DateTime? DraftUpdatedAt { get; set; }
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(TextBlock), typeDiscriminator: "text")]
[JsonDerivedType(typeof(ImageBlock), typeDiscriminator: "image")]
[JsonDerivedType(typeof(VideoBlock), typeDiscriminator: "video")]
[JsonDerivedType(typeof(ButtonBlock), typeDiscriminator: "button")]
[JsonDerivedType(typeof(RecommendationBlock), typeDiscriminator: "recommendation")]
public abstract class ArticleBlock
{
    public int Id { get; set; }
    public int ArticleId { get; set; }
    [JsonIgnore]
    public Article? Article { get; set; }
    public int Order { get; set; }
}

public class TextBlock : ArticleBlock
{
    public string Content { get; set; } = string.Empty;
}

public class ImageBlock : ArticleBlock
{
    public string ImageUrl { get; set; } = string.Empty;
    public string AltText { get; set; } = string.Empty;
}

public class VideoBlock : ArticleBlock
{
    public string SourceUrl { get; set; } = string.Empty;
    public string? EmbedData { get; set; }
}

public class ButtonBlock : ArticleBlock
{
    public string Label { get; set; } = string.Empty;
    public string TargetUrl { get; set; } = string.Empty;
    public string HexColorCode { get; set; } = string.Empty;
}

public class RecommendationBlock : ArticleBlock
{
    public List<int> RecommendedArticleIds { get; set; } = new();
}

public class Evaluation
{
    public int Id { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string Comment { get; set; } = string.Empty;
    public int Rating { get; set; } // 1 to 5
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsApproved { get; set; } = false;
}

public class ProfileEvaluationLead
{
    public int Id { get; set; }
    public string Protocol { get; set; } = string.Empty;
    public string ApplicantName { get; set; } = string.Empty;
    public string Whatsapp { get; set; } = string.Empty;
    public string Objective { get; set; } = string.Empty;
    public string RecommendedVisa { get; set; } = string.Empty;
    public int EstimatedApprovalPercent { get; set; }
    public string LevelLabel { get; set; } = string.Empty;
    public string? UtmSource { get; set; }
    public string? UtmMedium { get; set; }
    public string? UtmCampaign { get; set; }
    public string? Referrer { get; set; }
    public string? LandingPage { get; set; }
    public string? OriginPage { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SiteSettings
{
    public int Id { get; set; }
    public string WhatsappNumber { get; set; } = string.Empty;
    public string WhatsappDefaultMessage { get; set; } = string.Empty;
    public string CompanyEmail { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string Cnpj { get; set; } = string.Empty;

    public string YoutubeChannelId { get; set; } = string.Empty;
    public string? GoogleAnalyticsId { get; set; }
    public string CustomYoutubeVideos { get; set; } = "[]";

    // Metrics for Home Page
    public string Metric1Value { get; set; } = "+5000";
    public string Metric1Label { get; set; } = "Vistos Aprovados";
    public string Metric2Value { get; set; } = "98%";
    public string Metric2Label { get; set; } = "Índice de Sucesso";
    public string Metric3Value { get; set; } = "Suporte 24/7";
    public string Metric3Label { get; set; } = "Atendimento Especializado";
}

public class Ds160Submission
{
    public int Id { get; set; }
    public string ApplicantName { get; set; } = string.Empty; // Extracted for easy Admin viewing
    public string Email { get; set; } = string.Empty; // Extracted for easy Admin viewing
    public string PassportNumber { get; set; } = string.Empty; // Will be encrypted in DB
    public string JsonData { get; set; } = string.Empty; // The entire 8-step form payload stored as JSONB
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsReviewed { get; set; } = false;
}

public class Plan
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string ProcessingTime { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public ICollection<PlanBenefit> Benefits { get; set; } = new List<PlanBenefit>();
    public ICollection<PlanPricingTier> PricingTiers { get; set; } = new List<PlanPricingTier>();
}

public class PlanBenefit
{
    public int Id { get; set; }
    public int PlanId { get; set; }
    public string Description { get; set; } = string.Empty;
    public bool IsIncluded { get; set; } = true;
    [JsonIgnore]
    public Plan? Plan { get; set; }
}

public class PlanPricingTier
{
    public int Id { get; set; }
    public int PlanId { get; set; }
    public int ApplicantCount { get; set; }
    public decimal TotalPrice { get; set; }
    [JsonIgnore]
    public Plan? Plan { get; set; }
}

public class StandaloneService
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public bool IsActive { get; set; } = true;
    public string Description { get; set; } = string.Empty;
    public string Features { get; set; } = string.Empty;
    public string IconName { get; set; } = "Briefcase";
    public int Order { get; set; } = 0;
    public string? WhatsappCustomMessage { get; set; }
}

public class CarouselItem
{
    public int Id { get; set; }
    public string ImageUrl { get; set; } = string.Empty;
    public string? Title { get; set; }
    public string? Subtitle { get; set; }
    public string? LinkUrl { get; set; }
    public int Order { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

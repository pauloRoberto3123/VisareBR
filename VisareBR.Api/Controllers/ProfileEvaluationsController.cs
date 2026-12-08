using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VisareBR.Api.Observability;
using VisareBR.Core.Data;
using VisareBR.Core.Entities;

namespace VisareBR.Api.Controllers;

[ApiController]
[Route("api/profile-evaluations")]
public class ProfileEvaluationsController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public sealed class CreateProfileEvaluationLeadDto
    {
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
    }

    public ProfileEvaluationsController(ApplicationDbContext context)
    {
        _context = context;
    }

    [AllowAnonymous]
    [HttpPost]
    public async Task<IActionResult> CreateLead([FromBody] CreateProfileEvaluationLeadDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Protocol) || string.IsNullOrWhiteSpace(dto.ApplicantName))
        {
            return BadRequest("Protocolo e nome são obrigatórios.");
        }

        var lead = new ProfileEvaluationLead
        {
            Protocol = Truncate(dto.Protocol, 64) ?? string.Empty,
            ApplicantName = Truncate(dto.ApplicantName, 160) ?? string.Empty,
            Whatsapp = Truncate(dto.Whatsapp, 40) ?? string.Empty,
            Objective = Truncate(dto.Objective, 120) ?? string.Empty,
            RecommendedVisa = Truncate(dto.RecommendedVisa, 120) ?? string.Empty,
            EstimatedApprovalPercent = Math.Clamp(dto.EstimatedApprovalPercent, 0, 100),
            LevelLabel = Truncate(dto.LevelLabel, 80) ?? string.Empty,
            UtmSource = Truncate(dto.UtmSource, 120),
            UtmMedium = Truncate(dto.UtmMedium, 120),
            UtmCampaign = Truncate(dto.UtmCampaign, 160),
            Referrer = Truncate(dto.Referrer, 500),
            LandingPage = Truncate(dto.LandingPage, 300),
            OriginPage = Truncate(dto.OriginPage, 300),
            CreatedAt = DateTime.UtcNow
        };

        _context.ProfileEvaluationLeads.Add(lead);
        await _context.SaveChangesAsync();

        VisareBRTelemetry.RecordProfileEvaluationLead(lead.UtmSource);

        return Ok(new { id = lead.Id, protocol = lead.Protocol });
    }

    [Authorize]
    [HttpGet("admin")]
    public async Task<ActionResult<IEnumerable<ProfileEvaluationLead>>> GetAllAdmin()
    {
        var leads = await _context.ProfileEvaluationLeads
            .AsNoTracking()
            .OrderByDescending(l => l.CreatedAt)
            .Take(500)
            .ToListAsync();

        return Ok(leads);
    }

    [Authorize]
    [HttpDelete("admin/{id:int}")]
    public async Task<IActionResult> DeleteLead(int id)
    {
        var lead = await _context.ProfileEvaluationLeads.FindAsync(id);
        if (lead == null) return NotFound();

        _context.ProfileEvaluationLeads.Remove(lead);
        await _context.SaveChangesAsync();
        VisareBRTelemetry.RecordAdminAction("profile_lead_deleted");

        return NoContent();
    }

    private static string? Truncate(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        string trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed.Substring(0, maxLength);
    }
}

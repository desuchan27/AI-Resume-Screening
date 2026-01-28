import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { 
  jobPosting, 
  jobQualifications, 
  mandatoryCriteria, 
  softSkills,
  redFlagTraits, 
  jobRequirementPreference, 
  jobRequirementPreferenceFile 
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { 
  analyzeApplication, 
  extractTextFromPDF, 
  extractTextFromImage 
} from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";

// CORS Helper (Standardized)
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*", // Allow all (or restrict to your portal domain)
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

// Handle OPTIONS for Preflight
export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jobId, applicantData } = body;

    // Validation
    if (!jobId || !applicantData) {
      return NextResponse.json(
        { error: "Missing required fields (jobId, applicantData)" },
        { status: 400, headers: corsHeaders() }
      );
    }

    // 1. Fetch Job and related rules from DB
    // We only need the job description to start with
    const [job] = await db
      .select()
      .from(jobPosting)
      .where(eq(jobPosting.id, jobId))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { error: "Job posting not found" },
        { status: 404, headers: corsHeaders() }
      );
    }

    // Fetch granular screening criteria concurrently
    const [qualifications, criteria, skills, redFlags, preferences] = await Promise.all([
      db.select().from(jobQualifications).where(eq(jobQualifications.jobPostingId, jobId)),
      db.select().from(mandatoryCriteria).where(eq(mandatoryCriteria.jobPostingId, jobId)),
      db.select().from(softSkills).where(eq(softSkills.jobPostingId, jobId)),
      db.select().from(redFlagTraits).where(eq(redFlagTraits.jobPostingId, jobId)),
      db.select().from(jobRequirementPreference).where(eq(jobRequirementPreference.jobPostingId, jobId)),
    ]);

    // 2. Process Preferences and Reference Files
    // We map DB preferences into a cleaner structure for the AI
    const processedPreferences: { requirementName: string; mustHave: string[]; mustAvoid: string[] }[] = [];
    const processedReferences: { requirementName: string; fileName: string; content: string }[] = [];
    const expectedDocuments: string[] = []; // List of document names we expect the applicant to have
    
    for (const pref of preferences) {
      // Find the Requirement Name (e.g., "Resume", "Diploma")
      const reqDef = await db.query.jobRequirement.findFirst({
        where: (jr, { eq }) => eq(jr.id, pref.jobRequirementId),
      });

      if (!reqDef) continue;
      
      const requirementName = reqDef.name;
      expectedDocuments.push(requirementName);

      // Collect "Must Have" / "Must Avoid" rules
      if ((pref.mustHave && pref.mustHave.length > 0) || (pref.mustAvoid && pref.mustAvoid.length > 0)) {
        processedPreferences.push({
          requirementName,
          mustHave: pref.mustHave || [],
          mustAvoid: pref.mustAvoid || [],
        });
      }

      // Collect Reference Files (e.g., a sample of what a good document looks like)
      const refFiles = await db
        .select()
        .from(jobRequirementPreferenceFile)
        .where(eq(jobRequirementPreferenceFile.jobRequirementPreferenceId, pref.id));

      for (const file of refFiles) {
        let content = "";
        
        // Priority 1: Use pre-calculated AI analysis if available
        if (file.aiAnalysis) {
            const analysis = file.aiAnalysis as any;
            const summary = analysis.summary || "No summary available.";
            const traits = Array.isArray(analysis.traits) ? analysis.traits.join(", ") : "";
            content = `Summary: ${summary}\nKey Traits: ${traits}`;
        } else {
             // Priority 2: Extract text on-the-fly (Fallback)
             try {
                if (file.fileType === "pdf") {
                    content = await extractTextFromPDF(file.fileUrl);
                } else if (file.fileType === "image") {
                    content = await extractTextFromImage(file.fileUrl);
                }
                
                // Truncate to save context window
                if (content && content.length > 5000) {
                   content = content.substring(0, 5000) + "... [Truncated]";
                }
                
                if (!content) content = "No extractable content found in reference file.";
                else content = "Raw Content Extraction: " + content;
             } catch (e) {
                 console.error("Text extraction failed for reference file:", file.fileName, e);
                 content = "Failed to extract content from reference file.";
             }
        }

        processedReferences.push({
          requirementName,
          fileName: file.fileName || "Unknown File",
          content,
        });
      }
    }

    // 3. Perform AI Analysis
    // We pass all the gathered context to our centralized Gemini library
    const result: AIScreeningResult = await analyzeApplication({
      jobDescription: job.description,
      mandatoryCriteria: criteria.map(c => c.criteria),
      softSkills: skills.map(s => s.skill),
      redFlags: redFlags.map(r => r.trait), // NEW: Pass red flags
      expectedDocuments: expectedDocuments, 
      applicantData: applicantData,
      jobRequirementPreferences: processedPreferences,
      referenceFileContexts: processedReferences,
    });

    return NextResponse.json(result, { headers: corsHeaders() });

  } catch (error) {
    console.error("Error in analyze-application API:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: corsHeaders() }
    );
  }
}

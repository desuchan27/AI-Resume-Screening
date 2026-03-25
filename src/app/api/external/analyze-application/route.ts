import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/drizzle";
import { 
  jobPosting, 
  jobRequirement, 
  jobRequirementFile 
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { 
  analyzeApplication, 
  extractTextFromPDF, 
  extractTextFromImage 
} from "@/lib/gemini";
import { AIScreeningResult } from "@/types/job";

// CORS Helper
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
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

    if (!jobId || !applicantData) {
      return NextResponse.json(
        { error: "Missing required fields (jobId, applicantData)" },
        { status: 400, headers: corsHeaders() }
      );
    }

    // 1. Fetch Job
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

    // 2. Fetch requirements (document submission rules)
    const requirements = await db
      .select()
      .from(jobRequirement)
      .where(eq(jobRequirement.jobPostingId, jobId));

    // 3. Process Preferences and Reference Files
    const processedPreferences: { requirementName: string }[] = [];
    const processedReferences: { requirementName: string; fileName: string; content: string }[] = [];
    const expectedDocuments: string[] = [];
    const documentRequirements: { name: string; isMandatory: boolean }[] = [];
    
    for (const req of requirements) {
      const requirementName = req.name;
      expectedDocuments.push(requirementName);
      documentRequirements.push({
        name: req.name,
        isMandatory: req.isMandatory || false,
      });
      processedPreferences.push({ requirementName });

      const refFiles = await db
        .select()
        .from(jobRequirementFile)
        .where(eq(jobRequirementFile.jobRequirementId, req.id));

      for (const file of refFiles) {
        let content = "";
        
        if (file.aiAnalysis) {
          const analysis = file.aiAnalysis as any;
          const summary = analysis.summary || "No summary available.";
          const traits = Array.isArray(analysis.traits) ? analysis.traits.join(", ") : "";
          content = `Summary: ${summary}\nKey Traits: ${traits}`;
        } else {
          try {
            if (file.fileType === "pdf") {
              content = await extractTextFromPDF(file.fileUrl);
            } else if (file.fileType === "image") {
              content = await extractTextFromImage(file.fileUrl);
            }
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

    // 4. Perform AI Analysis (SAW/WSM scoring)
    const result: AIScreeningResult = await analyzeApplication({
      jobDescription: job.description,
      expectedDocuments, 
      documentRequirements,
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

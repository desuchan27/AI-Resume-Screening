import { GoogleGenAI } from "@google/genai";
import type { AIScreeningResult } from "@/types/job";

// Initialize Gemini client
if (!process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is not set in environment variables");
}

export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Extract structured personal information from document text
 */
export async function extractPersonalDataFromText(
  documentText: string
): Promise<{
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: string;
  educationalAttainment?: string;
  courseDegree?: string;
  schoolGraduated?: string;
  confidence: number;
}> {
  const prompt = `You are an expert at extracting structured information from resumes and CVs.

Analyze the following document text and extract personal information. Return ONLY a valid JSON object with the following structure:

{
  "firstName": "extracted first name or null",
  "middleName": "extracted middle name or null",
  "lastName": "extracted last name or null",
  "email": "extracted email or null",
  "phone": "extracted phone number or null",
  "address": "extracted complete address or null",
  "educationalAttainment": "highest educational level (e.g., 'College Graduate', 'High School Graduate', 'Completed Master's Degree') or null",
  "courseDegree": "course or degree name (e.g., 'Bachelor of Science in Medical Technology') or null",
  "schoolGraduated": "name of school/university or null",
  "confidence": 0.0 to 1.0 (overall confidence in extraction)
}

Important:
- Extract only what is clearly present in the document
- Use null for missing information
- For educationalAttainment, choose from: "High School Graduate", "Vocational", "College Level", "College Graduate", "Completed Master's Degree", "Vocational/TVET"
- Confidence should reflect how clear and complete the information is
- Return ONLY the JSON object, no additional text

Document text:
${documentText}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash-exp", 
      contents: prompt,
    });
    
    const text = response.text || "";
    
    // Extract JSON from response (handle markdown code blocks)
    let jsonText = text.trim();
    if (jsonText.startsWith("```json")) {
      jsonText = jsonText.replace(/```json\n?/g, "").replace(/```\n?/g, "");
    } else if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/```\n?/g, "");
    }
    
    const extracted = JSON.parse(jsonText);
    
    // Ensure confidence is present
    if (typeof extracted.confidence !== "number") {
      extracted.confidence = 0.5;
    }
    
    return extracted;
  } catch (error) {
    console.error("Error extracting personal data:", error);
    return { confidence: 0 };
  }
}

/**
 * Analyze a job application and provide screening results
 */
export async function analyzeApplication(params: {
  jobDescription: string;
  mandatoryCriteria: string[];
  softSkills: string[];
  redFlags?: string[]; // NEW: Red flag traits to detect
  expectedDocuments: string[];
  applicantData: {
    personalInfo: any;
    documents: { text: string; fileName: string }[];
    screeningAnswers: any;
  };
  jobRequirementPreferences?: {
    requirementName: string;
    mustHave: string[];
    mustAvoid: string[];
  }[];
  referenceFileContexts?: {
    requirementName: string;
    fileName: string;
    content: string; // Extracted text or summary from the reference file
  }[];
}): Promise<AIScreeningResult> {
  
  // Format preferences for prompt
  const preferencesText = params.jobRequirementPreferences?.map(p => 
    `Requirement: "${p.requirementName}"
    - Must Have: ${p.mustHave.join(", ") || "None"}
    - Must Avoid: ${p.mustAvoid.join(", ") || "None"}`
  ).join("\n") || "No specific preferences.";

  // Format reference contexts for prompt
  const referencesText = params.referenceFileContexts?.map(r =>
    `Reference for "${r.requirementName}" (File: ${r.fileName}):
    ${r.content}`
  ).join("\n\n") || "No reference files provided.";

  // Format red flags for prompt
  const redFlagsText = params.redFlags && params.redFlags.length > 0
    ? params.redFlags.map((flag, i) => `${i + 1}. ${flag}`).join("\n")
    : "No specific red flags defined.";

  const prompt = `You are an expert HR recruiter with forensic document analysis capabilities, analyzing job applications with strict attention to document authenticity.

JOB DESCRIPTION:
${params.jobDescription}

MANDATORY CRITERIA (All must be met for qualification):
${params.mandatoryCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}

SOFT SKILLS TO EVALUATE:
${params.softSkills.map((s, i) => `${i + 1}. ${s}`).join("\n")}

RED FLAGS TO DETECT (Negative indicators that should disqualify or heavily penalize):
${redFlagsText}

EXPECTED DOCUMENTS FOR THIS JOB:
${params.expectedDocuments.length > 0 
  ? params.expectedDocuments.map((doc, i) => `${i + 1}. "${doc}"`).join("\n")
  : "No specific document requirements defined."}

JOB REQUIREMENT PREFERENCES (Strict Guidelines - MUST BE ENFORCED):
${preferencesText}

REFERENCE MATERIALS (Use these as QUALITY BENCHMARKS for what authentic, professional documents look like):
${referencesText}

APPLICANT INFORMATION:
${JSON.stringify(params.applicantData.personalInfo, null, 2)}

SCREENING ANSWERS:
${JSON.stringify(params.applicantData.screeningAnswers, null, 2)}

SUBMITTED DOCUMENTS:
${params.applicantData.documents.length > 0 
  ? params.applicantData.documents.map(d => `--- DOCUMENT LABEL: "${d.fileName}" ---\n${d.text}\n--- END OF DOCUMENT ---`).join("\n\n")
  : "No documents were uploaded by the applicant."}

Analyze this application and return ONLY a valid JSON object with this exact structure:

{
  "intro": "A brief introduction acknowledging the applicant and the role.",
  "score": 0-100 (overall score),
  "title": "Brief title summarizing the assessment",
  "status": "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED",
  "description": "Short summary (1-2 sentences) of your recommendation",
  "documentAnalysis": [
    {
      "fileName": "Exact document label from input",
      "analysis": "Comprehensive analysis covering content, authenticity, and compliance",
      "authenticityScore": 0-100 (document authenticity rating),
      "authenticityIssues": ["List of specific authenticity concerns, if any"]
    }
  ],
  "criteriaAnalysis": {
    "mandatoryCriteria": [
      {
        "criteria": "exact criteria text",
        "matched": true/false,
        "evidence": "specific evidence from documents",
        "confidence": 0.0-1.0
      }
    ],
    "softSkills": [
      {
        "skill": "exact skill text",
        "score": 0-100,
        "evidence": "specific evidence from documents or answers"
      }
    ]
  },
  "redFlagAnalysis": [
    {
      "trait": "exact red flag text from the list",
      "detected": true/false,
      "evidence": "specific evidence if detected, or explanation if not",
      "severity": "LOW" | "MEDIUM" | "HIGH"
    }
  ],
  "overallAnalysis": "Comprehensive analysis of the entire application including document authenticity assessment",
  "conclusion": "Concluding summary with your recommendation for HR's consideration"
}

CRITICAL DOCUMENT AUTHENTICITY VALIDATION RULES:
- **Authenticity Score (0-100)**: Rate each document's authenticity based on:
  * 90-100: Professional formatting, official headers/logos, proper structure, signatures/seals visible
  * 70-89: Good formatting, appears legitimate but minor quality issues
  * 50-69: Basic formatting, questionable authenticity, lacks professional markers
  * 30-49: Poor quality, likely fake, missing critical official elements
  * 0-29: Obviously fake (e.g., plain text claiming to be official ID, no formatting, no official markers)

- **Authenticity Issues to Detect**:
  * Plain text documents claiming to be official IDs, licenses, or certificates
  * Missing official headers, letterheads, or logos
  * Lack of signatures, stamps, or official seals
  * Unprofessional formatting or layout
  * Inconsistent fonts or styling suggesting manual creation
  * Missing document numbers, dates, or other official identifiers
  * Content that doesn't match the document type (e.g., "PRC ID" that's just typed text)

- **Reference File Comparison**: If reference files are provided, compare submitted documents against them for:
  * Similar formatting and structure
  * Comparable level of professionalism
  * Presence of similar official elements
  * Overall quality and authenticity markers

RECOMMENDATION GUIDELINES (HR makes final decision):
- Status is your RECOMMENDATION based on the analysis below
- "QUALIFIED" recommendation when:
  * ALL mandatory criteria matched with strong evidence (confidence ≥ 0.8)
  * ALL expected documents submitted and match their types
  * ALL documents have authenticityScore ≥ 70
  * NO "Must Avoid" items present
  * NO HIGH severity red flags detected
  * NO critical authenticity issues

- "UNQUALIFIED" recommendation when ANY of:
  * Any mandatory criteria not matched
  * Critical expected documents missing
  * ANY document has authenticityScore < 50 (likely fake)
  * "Must Avoid" items found
  * HIGH severity red flags detected
  * Multiple documents with authenticity issues

- "WAITLISTED" recommendation when:
  * Criteria borderline (confidence 0.6-0.79)
  * Documents have authenticityScore 50-69 (questionable)
  * MEDIUM severity red flags detected
  * Minor authenticity concerns that need HR clarification

RED FLAG ANALYSIS:
- For EACH red flag in the list, determine if it's present in the application
- Assign severity: HIGH (disqualifying), MEDIUM (concerning), LOW (minor issue)
- Provide specific evidence from documents or answers
- High severity red flags should heavily impact the score

SCORING ALGORITHM (0-100):
Calculate score as weighted average:
- Mandatory Criteria Match: 35% (0 if any unmatched)
- Document Authenticity: 25% (average of all document authenticityScores)
- Soft Skills: 15%
- Document Completeness: 15% (all expected docs submitted)
- Preferences Compliance: 10% (Must Have present, Must Avoid absent)
- Red Flags: -5 to -30 points depending on severity

Final Score Ranges:
- 0-35: Poor Match - Critical failures in requirements or authenticity
- 36-60: Partial Match - Some requirements met but significant concerns
- 61-85: Good Fit - Meets requirements with authentic documentation
- 86-100: Excellent Match - Exceptional candidate with verified credentials

IMPORTANT: Your status is a RECOMMENDATION for HR review. The final hiring decision is made by HR personnel who will review your analysis, scores, and evidence. Be thorough, objective, and highlight both strengths and concerns to help HR make an informed decision.

Return ONLY the JSON object, no additional text or markdown formatting.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-pro",
      contents: prompt,
    });
    
    const text = response.text || "";
    
    // Extract JSON from response
    let jsonText = text.trim();
    if (jsonText.startsWith("```json")) {
      jsonText = jsonText.replace(/```json\n?/g, "").replace(/```\n?/g, "");
    } else if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/```\n?/g, "");
    }
    
    const analysis = JSON.parse(jsonText);
    
    // Validate and ensure required fields
    return {
      score: analysis.score || 0,
      status: analysis.status || "WAITLISTED",
      title: analysis.title || "Analysis Complete",
      description: analysis.description || "",
      intro: analysis.intro || "Analysis of application.",
      documentAnalysis: analysis.documentAnalysis || [],
      overallAnalysis: analysis.overallAnalysis || "No overall analysis provided.",
      conclusion: analysis.conclusion || "Review completed.",
      criteriaAnalysis: analysis.criteriaAnalysis || {
        mandatoryCriteria: [],
        softSkills: [],
      },
      redFlagAnalysis: analysis.redFlagAnalysis || [],
    };
  } catch (error) {
    console.error("Error analyzing application:", error);
    throw new Error("Failed to analyze application");
  }
}

/**
 * Extract text from a PDF file URL using Gemini Vision
 */

/**
 * Detect file type and extract text using Gemini Vision
 * Now handles robust MIME type detection from Content-Type header
 */
export async function extractTextFromURL(fileUrl: string): Promise<string> {
  try {
    console.log(`[Gemini] Fetching file for extraction: ${fileUrl}`);
    const fetchResponse = await fetch(fileUrl);
    
    if (!fetchResponse.ok) {
        console.error(`[Gemini] Failed to fetch file: ${fetchResponse.status} ${fetchResponse.statusText}`);
        return "";
    }

    const contentType = fetchResponse.headers.get("content-type") || "";
    console.log(`[Gemini] Detected Content-Type: ${contentType}`);

    const arrayBuffer = await fetchResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64Data = buffer.toString("base64");
    
    // Determine MIME type for Gemini (default to PDF if unsure but likely PDF)
    let mimeType = "application/pdf";
    if (contentType.includes("image/png")) mimeType = "image/png";
    else if (contentType.includes("image/jpeg")) mimeType = "image/jpeg";
    else if (contentType.includes("image/webp")) mimeType = "image/webp";
    else if (contentType.includes("pdf")) mimeType = "application/pdf";
    else {
        // Fallback: Check extension if Content-Type is generic (e.g. application/octet-stream)
        const lowerUrl = fileUrl.toLowerCase();
        if (lowerUrl.includes(".png")) mimeType = "image/png";
        else if (lowerUrl.includes(".jpg") || lowerUrl.includes(".jpeg")) mimeType = "image/jpeg";
        else if (lowerUrl.includes(".webp")) mimeType = "image/webp";
    }

    console.log(`[Gemini] Sending Inline Data as ${mimeType}`);

    const prompt = "Extract all text from this document. Return only the extracted text, preserving structure. Include all headers, labels, and personal details found.";

    const aiResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash-001",
      contents: [
        { text: prompt },
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
      ],
    });

    const text = aiResponse.text || "";
    console.log(`[Gemini] Extracted ${text.length} chars`);
    return text;

  } catch (error) {
    console.error("Error extracting text from URL:", error);
    return "";
  }
}

// Deprecated: Wrappers for backward compatibility if needed, but we should switch to generic extractor
export const extractTextFromPDF = extractTextFromURL;
export const extractTextFromImage = extractTextFromURL;


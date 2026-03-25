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
      model: "gemini-2.5-flash", 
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
 * Analyze a job application using MCDA/SAW approach and provide screening results
 */
export async function analyzeApplication(params: {
  jobDescription: string;
  qualifications?: {
    name: string;
    description?: string;
    weight?: number;
  }[];
  expectedDocuments: string[];
  documentRequirements?: {
    name: string;
    description?: string;
    isMandatory: boolean;
  }[];
  applicantData: {
    personalInfo: any;
    documents: { text: string; fileName: string; fileUrl?: string }[];
    screeningAnswers: any;
  };
  applicantPhotoUrl?: string;
  jobRequirementPreferences?: {
    requirementName: string;
  }[];
  referenceFileContexts?: {
    requirementName: string;
    fileName: string;
    content: string;
  }[];
  customPromptTemplate?: string;
}): Promise<AIScreeningResult> {
  
  // Format preferences for prompt
  const preferencesText = params.jobRequirementPreferences?.map(p => 
    `Requirement: "${p.requirementName}"`
  ).join("\n") || "No specific preferences.";

  // Format reference contexts for prompt
  const referencesText = params.referenceFileContexts?.map(r =>
    `Reference for "${r.requirementName}" (File: ${r.fileName}):
    ${r.content}`
  ).join("\n\n") || "No reference files provided.";

  const qualificationsText = params.qualifications && params.qualifications.length > 0
    ? params.qualifications
        .map((q, i) => `${i + 1}. "${q.name}"${q.description ? ` - ${q.description}` : ""}${q.weight ? ` (Weight: ${q.weight}%)` : ""}`)
        .join("\n")
    : "No weighted qualifications provided.";

  const defaultPrompt = `You are an expert HR recruiter with forensic document analysis capabilities, analyzing job applications using the Multi-Criteria Decision Analysis (MCDA) Weighted Sum Model (SAW/WSM).

JOB DESCRIPTION:
${params.jobDescription}

EXPECTED DOCUMENTS FOR THIS JOB:
${params.documentRequirements && params.documentRequirements.length > 0
  ? params.documentRequirements.map((doc, i) => `${i + 1}. "${doc.name}"${doc.isMandatory ? ' (MANDATORY)' : ' (OPTIONAL)'}${doc.description ? ` - Description: ${doc.description}` : ''}`).join("\n")
  : params.expectedDocuments.length > 0 
    ? params.expectedDocuments.map((doc, i) => `${i + 1}. "${doc}"`).join("\n")
    : "No specific document requirements defined."}

SCORING INSTRUCTION: For each submitted document, provide a rawScore (0-100) and evidence. Final SAW ranking uses weighted qualifications in the backend.

JOB REQUIREMENT PREFERENCES (Strict Guidelines - MUST BE ENFORCED):
${preferencesText}

REFERENCE MATERIALS (Use these as QUALITY BENCHMARKS for what authentic, professional documents look like):
${referencesText}

WEIGHTED QUALIFICATIONS FOR SAW SCORING (Trait criteria):
${qualificationsText}

APPLICANT INFORMATION:
${JSON.stringify(params.applicantData.personalInfo, null, 2)}

SCREENING ANSWERS:
${JSON.stringify(params.applicantData.screeningAnswers, null, 2)}

SUBMITTED DOCUMENTS:
${params.applicantData.documents.length > 0 
  ? params.applicantData.documents.map((d, index) => `--- DOCUMENT LABEL: "${d.fileName}" (Document #${index + 1}) ---\n${d.text}\n--- END OF DOCUMENT ---`).join("\n\n")
  : "No documents were uploaded by the applicant."}

ANALYSIS INSTRUCTIONS FOR MULTIPLE DOCUMENTS:
- Each document should be analyzed individually and thoroughly
- If multiple documents have similar requirement names (e.g., "Certificate of Trainings - File1.pdf", "Certificate of Trainings - File2.pdf"), analyze each one separately
- Look for specific content differences between documents (different certificate types, names, dates, etc.)
- Use the exact document labels provided above in your documentAnalysis array
- Do NOT duplicate analysis between different documents - each should have unique findings
- Pay special attention to document-specific details like names, dates, certificate types, and authenticity markers

Analyze this application and return ONLY a valid JSON object with this exact structure:

{
  "score": 0-100 (provisional estimate only; backend computes final SAW score),
  "status": "QUALIFIED" | "UNQUALIFIED" | "WAITLISTED",
  "title": "Brief title summarizing the assessment",
  "description": "A brief introduction acknowledging the applicant and the role, followed by a short summary (2-3 sentences) of your recommendation",
  "documentAnalysis": [
    {
      "fileName": "Exact document label from input",
      "analysis": "Comprehensive analysis covering content, authenticity, and compliance",
      "rawScore": 0-100 (score for this document before weighting),
      "authenticityScore": 0-100 (document authenticity rating),
      "authenticityIssues": ["List of specific authenticity concerns, if any"],
      "photoVerification": {
        "documentContainsPhoto": true/false,
        "similarityToApplicant": "MATCH" | "LIKELY_MATCH" | "UNCERTAIN" | "MISMATCH" (only if applicant photo provided and document contains photo),
        "concerns": ["List any identity verification concerns"],
        "confidence": 0-100 (confidence in the similarity assessment, only if comparison was possible)
      }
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
  "qualificationAnalysis": [
    {
      "qualification": "exact qualification name",
      "rawScore": 0-100,
      "evidence": "specific supporting evidence from documents/answers"
    }
  ],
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

CRITICAL: Philippine PRC Professional IDs are government-issued cards with specific features. If you see:
- "Professional Regulation Commission" header with government logos
- Professional photograph of the license holder
- Structured data fields (Last Name, First Name, Registration No., etc.)
- Professional designation in red banner (e.g., "NURSE")
- Barcode and security features
This is likely a LEGITIMATE government document and should score 85-100, NOT be flagged as fake.

- **Authenticity Issues to Detect**:
  * Plain text documents claiming to be official IDs, licenses, or certificates (text-only files without images)
  * Missing official headers, letterheads, or logos
  * Lack of signatures, stamps, or official seals
  * Unprofessional formatting or layout
  * Inconsistent fonts or styling suggesting manual creation
  * Missing document numbers, dates, or other official identifiers
  * Content that doesn't match the document type (e.g., "PRC ID" that's just typed text)

- **Philippine PRC ID Authenticity Markers** (IMPORTANT - Look for these specific features):
  * Official "Professional Regulation Commission" header
  * Government coat of arms and PRC logo
  * Professional photograph of the license holder
  * Structured data fields: Last Name, First Name, Middle Name, Registration No., Registration Date, Valid Until
  * Professional designation (e.g., "NURSE", "ENGINEER", etc.) in red banner
  * Barcode at the bottom
  * Security background pattern
  * If document contains these elements, it is likely AUTHENTIC, not fake

- **Legitimate Document Recognition**:
  * If you see a scanned image of an official government ID with photo, logos, proper formatting, and security features, rate it HIGH (80-100)
  * Only rate documents as fake/low authenticity (0-50) if they are clearly text-only files or missing ALL official markers
  * Be especially careful with Philippine government documents - they have specific formatting that should be recognized as authentic

- **Reference File Comparison**: If reference files are provided, compare submitted documents against them for:
  * Similar formatting and structure
  * Comparable level of professionalism
  * Presence of similar official elements
  * Overall quality and authenticity markers

CRITICAL PHOTO VERIFICATION RULES${params.applicantPhotoUrl ? ' (APPLICANT PHOTO PROVIDED - PERFORM VERIFICATION)' : ' (NO APPLICANT PHOTO - SKIP VERIFICATION)'}:
${params.applicantPhotoUrl ? `- **Identity Verification**: The applicant submitted a 1x1 photo. For EACH document:
  * Check if the document contains a photo (e.g., resume with photo, ID with photo)
  * If document contains a photo, compare it with the applicant's submitted 1x1 photo
  * Assess facial similarity considering reasonable variations (lighting, angle, age)
  
- **Similarity Assessment Criteria**:
  * "MATCH" (90-100% confidence): Same person, clear facial feature match
  * "LIKELY_MATCH" (70-89% confidence): Probable same person, minor variations acceptable
  * "UNCERTAIN" (40-69% confidence): Cannot determine conclusively, needs manual review
  * "MISMATCH" (0-39% confidence): Likely different people, significant facial differences
  
- **Photo Verification Concerns to Flag**:
  * Different facial features (eyes, nose, face shape)
  * Significant age discrepancy beyond reasonable time gap
  * Different gender presentation
  * One photo appears digitally manipulated
  * Photo quality too poor to make reliable comparison
  * Document photo appears to be a different person entirely
  
- **Important Considerations**:
  * Account for reasonable variations: different hairstyles, glasses, facial hair, lighting
  * Consider age differences if documents are dated (e.g., old resume vs recent photo)
  * Poor photo quality should result in "UNCERTAIN" not automatic "MISMATCH"
  * If no photo in document, set documentContainsPhoto: false and omit similarity fields` 
: `- **No Applicant Photo Provided**: Set documentContainsPhoto to true/false based on whether document contains a photo, but omit similarityToApplicant and confidence fields since no comparison is possible.`}

RECOMMENDATION GUIDELINES (HR makes final decision):
- Status is your RECOMMENDATION based on the analysis below
- "QUALIFIED" recommendation when:
  * ALL mandatory criteria matched with strong evidence (confidence ≥ 0.8)
  * ALL MANDATORY documents submitted and match their types
  * ALL documents have authenticityScore ≥ 70
  * NO "Must Avoid" items present
  * NO HIGH severity red flags detected
  * NO critical authenticity issues
  * (Optional documents missing is OK - they are bonus only)

- "UNQUALIFIED" recommendation when ANY of:
  * Any mandatory criteria not matched
  * Critical MANDATORY documents missing
  * ANY document has authenticityScore < 50 (likely fake)
  * "Must Avoid" items found
  * HIGH severity red flags detected
  * Multiple documents with authenticity issues
  * Photo verification shows "MISMATCH" (likely different person)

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

SCORING NOTE:
- Your rawScore per document is required.
- For each weighted qualification above, produce one qualificationAnalysis item with a rawScore (0-100) and evidence.
- The backend computes final SAW ranking score using HR-defined weights and cross-applicant normalization.

IMPORTANT: Your status is a RECOMMENDATION for HR review. The final hiring decision is made by HR personnel who will review your analysis, scores, and evidence. Be thorough, objective, and highlight both strengths and concerns to help HR make an informed decision.


Return ONLY the JSON object, no additional text or markdown formatting.`;

  const prompt = params.customPromptTemplate
    ? params.customPromptTemplate
        .replaceAll("{{JOB_DESCRIPTION}}", params.jobDescription)
        .replaceAll("{{EXPECTED_DOCUMENTS}}", params.expectedDocuments.join("\n"))
        .replaceAll("{{DOCUMENT_REQUIREMENTS}}", params.documentRequirements?.map((d) => `${d.name}${d.description ? ` - ${d.description}` : ""}`).join("\n") || "")
        .replaceAll("{{QUALIFICATIONS}}", qualificationsText)
        .replaceAll("{{APPLICANT_INFO}}", JSON.stringify(params.applicantData.personalInfo, null, 2))
        .replaceAll("{{SCREENING_ANSWERS}}", JSON.stringify(params.applicantData.screeningAnswers, null, 2))
        .replaceAll("{{SUBMITTED_DOCUMENTS}}", params.applicantData.documents.map((d) => `${d.fileName}: ${d.text}`).join("\n\n"))
    : defaultPrompt;

  try {
    // Prepare multimodal content parts
    const parts: any[] = [{ text: prompt }];
    
    // Add applicant photo if provided
    if (params.applicantPhotoUrl) {
      try {
        console.log('[Photo Verification] Fetching applicant photo:', params.applicantPhotoUrl);
        const photoResponse = await fetch(params.applicantPhotoUrl);
        const photoBuffer = await photoResponse.arrayBuffer();
        const photoBase64 = Buffer.from(photoBuffer).toString('base64');
        const mimeType = photoResponse.headers.get('content-type') || 'image/jpeg';
        
        console.log('[Photo Verification] Photo fetched successfully:', {
          mimeType,
          sizeKB: Math.round(photoBuffer.byteLength / 1024),
          base64Length: photoBase64.length
        });
        
        parts.push({
          inlineData: {
            mimeType,
            data: photoBase64
          }
        });
        
        parts.push({ 
          text: "\n\n☝️ ABOVE IS THE APPLICANT'S SUBMITTED 1x1 PHOTO for identity verification." 
        });
        
        console.log('[Photo Verification] Applicant photo added to multimodal content');
      } catch (error) {
        console.error("[Photo Verification] Failed to fetch applicant photo:", error);
      }
    } else {
      console.log('[Photo Verification] No applicant photo provided');
    }
    
    // Add document PDFs if photo verification is needed
    if (params.applicantPhotoUrl && params.applicantData.documents.length > 0) {
      console.log('[Photo Verification] Fetching document PDFs for visual analysis...');
      
      for (const doc of params.applicantData.documents) {
        if (doc.fileUrl) {
          try {
            const docResponse = await fetch(doc.fileUrl);
            const docBuffer = await docResponse.arrayBuffer();
            const docBase64 = Buffer.from(docBuffer).toString('base64');
            const docMimeType = docResponse.headers.get('content-type') || 'application/pdf';
            
            parts.push({
              inlineData: {
                mimeType: docMimeType,
                data: docBase64
              }
            });
            
            parts.push({
              text: `\n\n☝️ ABOVE IS THE DOCUMENT: "${doc.fileName}" - Check if this document contains a photo and compare it with the applican's 1x1 photo for identity verification.`
            });
            
            console.log(`[Photo Verification] Added document ${doc.fileName} (${Math.round(docBuffer.byteLength / 1024)}KB) as ${docMimeType}`);
          } catch (error) {
            console.error(`[Photo Verification] Failed to fetch document ${doc.fileName}:`, error);
          }
        }
      }
    }
    
    // Create contents structure
    const contents = parts.length > 1 ? [{ role: 'user', parts }] : prompt;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-pro",
      contents,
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
    
    // Debug: Log photo verification data
    if (params.applicantPhotoUrl) {
      console.log('[Photo Verification Debug] Applicant photo was provided:', params.applicantPhotoUrl);
      console.log('[Photo Verification Debug] Document analysis count:', analysis.documentAnalysis?.length || 0);
      if (analysis.documentAnalysis && analysis.documentAnalysis.length > 0) {
        analysis.documentAnalysis.forEach((doc: any, idx: number) => {
          console.log(`[Photo Verification Debug] Document ${idx + 1} (${doc.fileName}):`, {
            hasPhotoVerification: !!doc.photoVerification,
            photoVerificationData: doc.photoVerification
          });
        });
      }
    }
    
    // Validate and ensure required fields
    return {
      score: analysis.score || 0,
      status: analysis.status || "WAITLISTED",
      title: analysis.title || "Analysis Complete",
      description: analysis.description || "",
      documentAnalysis: analysis.documentAnalysis || [],
      qualificationAnalysis: analysis.qualificationAnalysis || [],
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
      model: "gemini-2.5-flash",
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

/**
 * Detect bias in job requirement text
 * Checks for discriminatory language related to physical appearance, gender, age, race, etc.
 */
export async function detectBiasInText(
  text: string,
  jobTitle?: string
): Promise<{
  hasBias: boolean;
  biasType?: string;
  explanation?: string;
  severity?: "LOW" | "MEDIUM" | "HIGH";
  suggestion?: string;
}> {
  if (!text.trim()) {
    return { hasBias: false };
  }

  const prompt = `You are an expert HR bias detection system. Your role is to identify discriminatory or biased language in job requirements.

JOB TITLE: ${jobTitle || "Not specified"}
TEXT TO ANALYZE: "${text}"

DETECT BIAS RELATED TO:
1. Physical Appearance (beautiful, handsome, attractive, good-looking, etc.)
2. Gender (male, female, man, woman) - UNLESS it's a legitimately gender-specific role (e.g., wet nurse, sperm donor)
   - NOTE: Roles like nurse, teacher, engineer, etc. should NOT have gender requirements
3. Age (young, old, under/over X years old)
4. Race, Ethnicity, or Nationality
5. Religion or Religious Beliefs
6. Marital Status or Family Planning
7. Disability or Health Status (unless it's a bona fide occupational requirement)
8. Sexual Orientation

IMPORTANT RULES:
- Be sensitive: Even subtle biases should be flagged
- Context matters: Consider if the requirement is truly necessary for the job
- Gender requirements are almost never legitimate (except for very specific roles like wet nurse, sperm donor, or religious positions)
- Nursing, teaching, engineering, and most professional roles should NEVER require specific gender

Return ONLY a valid JSON object with this structure:
{
  "hasBias": true/false,
  "biasType": "Physical Appearance" | "Gender" | "Age" | "Race/Ethnicity" | "Religion" | "Marital Status" | "Disability" | "Sexual Orientation" | null,
  "explanation": "Clear explanation of why this is biased",
  "severity": "LOW" | "MEDIUM" | "HIGH",
  "suggestion": "Alternative non-biased phrasing"
}

If no bias is detected, return:
{
  "hasBias": false
}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const responseText = response.text || "";
    
    // Extract JSON from response
    let jsonText = responseText.trim();
    if (jsonText.startsWith("```json")) {
      jsonText = jsonText.replace(/```json\n?/g, "").replace(/```\n?/g, "");
    } else if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/```\n?/g, "");
    }

    const result = JSON.parse(jsonText);
    return result;
  } catch (error) {
    console.error("Error detecting bias:", error);
    return { hasBias: false };
  }
}


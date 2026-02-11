"use server";

import { GoogleGenAI } from "@google/genai";

export async function generateJobDescription(jobTitle: string) {
  try {
    if (!jobTitle || jobTitle.trim() === "") {
      return {
        success: false,
        message: "Job title is required to generate a description",
      };
    }

    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

    const prompt = `You are a professional HR specialist. Generate a concise and professional job description for the position: "${jobTitle}".

The job description should be a single, well-written paragraph (3-5 sentences) that includes:
- What the organization is looking for
- Key responsibilities
- Important qualifications or skills required
- Any essential personal qualities or traits

Write in a professional, engaging tone. Keep it concise (around 100-150 words).

Example format:
"We are looking for dedicated Staff Nurses to join our clinical team at Manuel J. Santos Hospital. You will be responsible for providing high-quality patient care, administering medications, and collaborating with our medical staff to ensure the best outcomes for our patients. Candidates must demonstrate strong communication skills, emotional stamina, and the ability to maintain a cool demeanor under pressure."

Do not include job title, deadline, salary information, or application instructions in the description.`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const description = result.text;

    if (!description) {
      return {
        success: false,
        message: "Failed to generate description. Please try again.",
      };
    }

    return {
      success: true,
      description: description.trim(),
    };
  } catch (error) {
    console.error("Error generating job description:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to generate job description. Please try again.",
    };
  }
}

export async function polishJobDescription(currentDescription: string, jobTitle?: string) {
  try {
    if (!currentDescription || currentDescription.trim() === "") {
      return {
        success: false,
        message: "Current description is required to polish",
      };
    }

    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

    const titleContext = jobTitle ? ` for the position: "${jobTitle}"` : "";
    const prompt = `You are a professional HR specialist. Your task is to polish the following job description${titleContext}.

Input Description:
"${currentDescription}"

DIRECTIVES:
1. EXECUTE INSTRUCTIONS: If the input text contains specific user instructions (e.g., "make it shorter", "add X", "change tone"), you must EXECUTE them and integrate the result into the text. Do not reply to them.
2. POLISH TONE: Make the description professional, engaging, clear, and grammatically perfect.
3. FORMAT: Return a single, well-structured paragraph (approx. 100-150 words).
4. NO METADATA: Do not add job titles, deadlines, or random salaries unless explicitly in the input.

CRITICAL OUTPUT RULE:
Return ONLY the final polished text. Do not output "Okay", "I understand", "Here is the refined text", or any conversational filler. Just the polished paragraph.`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const description = result.text;

    if (!description) {
      return {
        success: false,
        message: "Failed to polish description. Please try again.",
      };
    }

    return {
      success: true,
      description: description.trim(),
    };
  } catch (error) {
    console.error("Error polishing job description:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to polish job description. Please try again.",
    };
  }
}

export async function generateCriteriaFromQualifications(qualifications: string[], jobTitle?: string) {
  try {
    if (!qualifications || qualifications.length === 0) {
      return {
        success: false,
        message: "Qualifications are required to generate criteria",
      };
    }

    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

    const titleContext = jobTitle ? ` for the position: "${jobTitle}"` : "";
    const qualsList = qualifications.map((q, i) => `${i + 1}. ${q}`).join('\n');
    
    const prompt = `You are an HR specialist. Based on the following job qualifications${titleContext}, generate:

1. Mandatory Criteria (must-have requirements as short tags)
2. Soft Skills (desirable personal qualities as short tags)

Qualifications:
${qualsList}

Return ONLY a JSON object with this exact structure:
{
  "mandatoryCriteria": ["tag1", "tag2", "tag3"],
  "softSkills": ["skill1", "skill2", "skill3"]
}

Guidelines:
- Mandatory criteria should be specific, measurable requirements (e.g., "Bachelor's Degree", "5+ Years Experience", "Valid License")
- Soft skills should be personal qualities (e.g., "Team Player", "Problem Solver", "Adaptable")
- Keep tags short (2-4 words max)
- Generate 4-6 items for each category
- Return ONLY the JSON, no additional text`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const responseText = result.text?.trim();
    if (!responseText) {
      return {
        success: false,
        message: "Failed to generate criteria. Please try again.",
      };
    }

    // Parse JSON response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        success: false,
        message: "Invalid response format from AI",
      };
    }

    const parsed = JSON.parse(jsonMatch[0]);

    return {
      success: true,
      mandatoryCriteria: parsed.mandatoryCriteria || [],
      softSkills: parsed.softSkills || [],
    };
  } catch (error) {
    console.error("Error generating criteria:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to generate criteria. Please try again.",
    };
  }
}

export async function generateRedFlags(qualifications: string[], existingRedFlags: string[], jobTitle?: string) {
  try {
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

    const titleContext = jobTitle ? ` for the position: "${jobTitle}"` : "";
    const qualsList = qualifications.map((q, i) => `${i + 1}. ${q}`).join('\n');
    const existingList = existingRedFlags.length > 0 
      ? `\n\nExisting red flags (generate DIFFERENT ones):\n${existingRedFlags.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
      : '';
    
    // If we already have red flags, don't generate opposites anymore, just more related ones
    const shouldGenerateOpposites = existingRedFlags.length === 0;

    const oppositesInstruction = shouldGenerateOpposites 
      ? `1. The OPPOSITE of the required qualifications (e.g., if qualification is "5+ years experience", red flag is "Less than 2 years of relevant experience")` 
      : ``;

    const prompt = `You are an HR specialist. Based on the following job qualifications${titleContext}, generate red flag traits to watch out for in candidates.

Qualifications:
${qualsList}${existingList}

Generate 3-5 red flag descriptions that are:
${oppositesInstruction}
${shouldGenerateOpposites ? "2." : "1."} Common concerning patterns for this role (e.g., "Frequent job changes", "Unexplained gaps")
${shouldGenerateOpposites ? "3." : "2."} DIFFERENT from any existing red flags listed above

Return ONLY a JSON array of strings:
["red flag 1", "red flag 2", "red flag 3"]

Guidelines:
- Write in clear, human-readable sentences (not tags)
- Be specific and actionable
- Focus on objective, measurable concerns
- Each should be 10-20 words
- Return ONLY the JSON array, no additional text`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const responseText = result.text?.trim();
    if (!responseText) {
      return {
        success: false,
        message: "Failed to generate red flags. Please try again.",
      };
    }

    // Parse JSON response
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return {
        success: false,
        message: "Invalid response format from AI",
      };
    }

    const parsed = JSON.parse(jsonMatch[0]);

    return {
      success: true,
      redFlags: Array.isArray(parsed) ? parsed : [],
    };
  } catch (error) {
    console.error("Error generating red flags:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to generate red flags. Please try again.",
    };
  }
}

export async function enhanceItem(text: string, type: "qualification" | "redFlag") {
  try {
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    
    const context = type === "qualification" 
      ? "Make this job qualification clearer, more professional, and more specific." 
      : "Make this candidate red flag description clearer, more objective, and professionally phrased.";

    const prompt = `You are an HR specialist. ${context}

Original Text: "${text}"

Return ONLY the enhanced text as a single string. Do not add quotes or explanations.`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const enhancedText = result.text?.trim();

    if (!enhancedText) {
       return { success: false, message: "Failed to enhance text" };
    }

    return { success: true, text: enhancedText };

  } catch (error) {
    console.error("Error enhancing item:", error);
    return { success: false, message: "Failed to enhance item" };
  }
}


export async function analyzeReferenceFile(fileUrl: string, fileType: "pdf" | "image") {
  try {
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    
    // Fetch the file
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch file: ${response.statusText}`);
    }
    
    const arrayBuffer = await response.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    
    const mimeType = fileType === "pdf" ? "application/pdf" : "image/jpeg"; // Defaulting image to jpeg, Gemini handles it well
    
    const prompt = `You are an HR specialist. Analyze this document (reference file for a job requirement).
    
    Your goal is to extract the key traits, qualities, or specifications described in this document to use as a screening benchmark.
    
    Return ONLY a JSON object with this structure:
    {
      "summary": "A brief 1-sentence summary of what this document represents (e.g. 'A sample evaluation form focusing on clinical skills')",
      "traits": ["Trait 1", "Trait 2", "Trait 3", "Trait 4"]
    }
    
    Guidelines:
    - Traits should be short, descriptive adjectives or noun phrases (e.g. "Attention to detail", "Professional licensure", "5+ years experience").
    - Extract 3-6 key traits.
    - Do NOT provide a 'score'.
    - Return ONLY the JSON.`;
    
    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
    });
    
    const responseText = result.text;
    if (!responseText) {
      throw new Error("No response text from AI");
    }
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      return {
        success: false,
        message: "Failed to parse AI response",
      };
    }
    
    const analysis = JSON.parse(jsonMatch[0]);
    
    return {
      success: true,
      analysis: {
        summary: analysis.summary || "No summary available",
        traits: analysis.traits || [],
      },
    };
    
  } catch (error) {
    console.error("Error analyzing reference file:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to analyze file",
    };
  }
}


export async function generateRequirementSuggestions(
  reqName: string, 
  jobTitle: string, 
  jobDescription: string,
  type: "mustHave" | "mustAvoid" | "both" = "both",
  existingMustHave: string[] = []
) {
  try {
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    
    const context = `Job Title: "${jobTitle}"\nJob Description: "${jobDescription.substring(0, 500)}..."`;
    
    let instructions = "";
    let jsonStructure = "";
    let oppositesContext = "";

    if (existingMustHave.length > 0 && type === "mustAvoid") {
        oppositesContext = `\nExisting 'Must Have' requirements:\n${existingMustHave.map(m => `- ${m}`).join('\n')}\n\nTask: Generate 'Must Avoid' items that are opposites or negative indicators of these requirements, plus other relevant red flags.`;
    }

    if (type === "mustHave") {
        instructions = `Generate 3-5 "Must Have" items (Required indicators/keywords that prove the candidate satisfies this requirement).`;
        jsonStructure = `{\n  "mustHave": ["item 1", "item 2", "item 3"]\n}`;
    } else if (type === "mustAvoid") {
        instructions = `Generate 3-5 "Must Avoid" items (Negative indicators/red flags related specifically to this requirement).${oppositesContext}`;
        jsonStructure = `{\n  "mustAvoid": ["item 1", "item 2", "item 3"]\n}`;
    } else {
        instructions = `Generate:\n1. 3-5 "Must Have" items (Required indicators/keywords).\n2. 3-5 "Must Avoid" items (Negative indicators/red flags).`;
        jsonStructure = `{\n  "mustHave": ["item 1", "item 2"],\n  "mustAvoid": ["item 1", "item 2"]\n}`;
    }
    
    const prompt = `You are an HR specialist. Based on the following job context, generate screening criteria for the specific requirement: "${reqName}".

${context}

${instructions}

Return ONLY a JSON object with this exact structure:
${jsonStructure}

Guidelines:
- Items should be short, specific phrases (e.g., "Valid NBI Clearance", "Expired Document", "No derogatory records").
- Keep them directly relevant to verifying "${reqName}".
- Return ONLY the JSON.`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const responseText = result.text?.trim();
    if (!responseText) {
      return { success: false, message: "Failed to generate suggestions" };
    }

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { success: false, message: "Invalid response format" };
    }

    const parsed = JSON.parse(jsonMatch[0]);

    return {
      success: true,
      mustHave: Array.isArray(parsed.mustHave) ? parsed.mustHave : [],
      mustAvoid: Array.isArray(parsed.mustAvoid) ? parsed.mustAvoid : [],
    };

  } catch (error) {
    console.error("Error generating requirement suggestions:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to generate suggestions",
    };
  }
}
/**
 * Check if a job requirement text contains bias
 */
export async function checkBiasInText(
  text: string,
  jobTitle?: string
): Promise<{
  success: boolean;
  hasBias: boolean;
  biasType?: string;
  explanation?: string;
  severity?: "LOW" | "MEDIUM" | "HIGH";
  suggestion?: string;
  message?: string;
}> {
  try {
    if (!text || text.trim() === "") {
      return {
        success: true,
        hasBias: false,
      };
    }

    const { detectBiasInText } = await import("@/lib/gemini");
    const result = await detectBiasInText(text, jobTitle);

    return {
      success: true,
      ...result,
    };
  } catch (error) {
    console.error("Error checking bias:", error);
    return {
      success: false,
      hasBias: false,
      message: "Failed to check for bias. Please try again.",
    };
  }
}

/**
 * Generate qualifications based on job title and description
 */
export async function generateQualifications(
  jobTitle: string,
  jobDescription?: string
): Promise<{
  success: boolean;
  qualifications?: string[];
  message?: string;
}> {
  try {
    if (!jobTitle || jobTitle.trim() === "") {
      return {
        success: false,
        message: "Job title is required to generate qualifications",
      };
    }

    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

    const descriptionContext = jobDescription
      ? `\n\nJob Description:\n"${jobDescription}"`
      : "";

    const prompt = `You are a professional HR specialist. Generate a list of specific, measurable qualifications for the position: "${jobTitle}".${descriptionContext}

Generate 3-5 key qualifications that include:
- Educational requirements (e.g., "Bachelor's degree in Computer Science")
- Years of experience (e.g., "At least 3 years of experience in...")
- Technical skills or certifications (e.g., "Proficiency in...")
- Essential competencies (e.g., "Strong communication skills")

IMPORTANT RULES:
1. Each qualification should be clear, specific, and actionable
2. Focus on objective, measurable criteria
3. Avoid biased language (no age, gender, race, or other discriminatory terms)
4. Each qualification should be 1-2 sentences maximum
5. Return ONLY a JSON array of strings, NO other text

Example output format:
["Bachelor's degree in Computer Science or related field", "At least 3 years of experience in software development", "Proficiency in JavaScript, Python, and SQL", "Strong problem-solving and analytical skills", "Excellent written and verbal communication skills"]

Return format: Pure JSON array only, no markdown, no explanations.`;

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const text = result.text?.trim();
    
    if (!text) {
      return {
        success: false,
        message: "Failed to generate qualifications. Please try again.",
      };
    }
    
    // Try to extract JSON from the response
    let qualifications: string[];
    
    // Remove markdown code blocks if present
    const jsonMatch = text.match(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/) || 
                      text.match(/(\[[\s\S]*?\])/);
    
    if (jsonMatch) {
      qualifications = JSON.parse(jsonMatch[1]);
    } else {
      qualifications = JSON.parse(text);
    }

    if (!Array.isArray(qualifications) || qualifications.length === 0) {
      return {
        success: false,
        message: "Failed to generate valid qualifications. Please try again.",
      };
    }

    return {
      success: true,
      qualifications: qualifications.map(q => q.trim()),
    };
  } catch (error) {
    console.error("Error generating qualifications:", error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to generate qualifications. Please try again.",
    };
  }
}
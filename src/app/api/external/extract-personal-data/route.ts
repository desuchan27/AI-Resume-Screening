import { NextRequest, NextResponse } from "next/server";
import { 
  extractPersonalDataFromText, 
  extractTextFromPDF, 
  extractTextFromImage 
} from "@/lib/gemini";

// CORS Helper (Standardized)
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*", // Allow all origins for now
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
    const { fileUrl } = body;

    // Validation
    if (!fileUrl) {
      return NextResponse.json(
        { error: "Missing required field: fileUrl" },
        { status: 400, headers: corsHeaders() }
      );
    }

    let text = "";
    
    // Determine file type from URL extension and extract text
    const lowerUrl = fileUrl.toLowerCase();
    
    try {
        if (lowerUrl.includes(".pdf")) {
            text = await extractTextFromPDF(fileUrl);
        } else if (lowerUrl.match(/\.(jpg|jpeg|png|webp)/)) {
            text = await extractTextFromImage(fileUrl);
        } else {
            return NextResponse.json(
                { error: "Unsupported file type. Please upload a PDF or Image (JPG, PNG)." },
                { status: 400, headers: corsHeaders() }
            );
        }
    } catch (extractError) {
        console.error("Text extraction failed:", extractError);
        return NextResponse.json(
            { error: "Failed to extract text from file.", details: String(extractError) },
            { status: 500, headers: corsHeaders() }
        );
    }

    // Check if extraction yielded results
    if (!text) {
         return NextResponse.json(
            { error: "No text could be extracted from the file." },
            { status: 422, headers: corsHeaders() }
        );       
    }

    // 2. Extract Data using AI
    const extractedData = await extractPersonalDataFromText(text);

    return NextResponse.json({
        success: true,
        data: extractedData,
        // Optional debugging info
        extractedTextLength: text.length 
    }, { headers: corsHeaders() });

  } catch (error) {
    console.error("Error in extract-personal-data API:", error);
    return NextResponse.json(
      { error: "Internal Server Error", details: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: corsHeaders() }
    );
  }
}

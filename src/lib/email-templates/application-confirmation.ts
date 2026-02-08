
import { getApplicantEmailHTML } from "./applicant-layout";


export type ApplicantData = {
  // We removed step1.requirements here in favor of explicit documents array
  documents: { name: string; url: string }[];
  step2: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    middleName?: string;
  };
  step3: {
    willingToBeAssignedInButuan: string;
    willingToBeAssignedInButuanDetails?: string;
    willingToStartASAP: string;
    willingToStartASAPDetails?: string;
    whyShouldWeHireYou: string;
    dataPrivacyConsent: boolean;
  };
};

export function getApplicationConfirmationEmailHTML(
  jobTitle: string,
  data: ApplicantData
): string {
  const { documents, step2, step3 } = data;
  const name = `${step2.firstName} ${step2.lastName}`; // Keep it simple for email greeting

  // Build Personal Info Section
  const personalInfoHtml = `
    <h3 style="color: #334155; font-size: 16px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">Personal Information</h3>
    <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #475569;">
      <tr>
        <td style="padding: 4px 0; width: 30%; font-weight: 600;">Name:</td>
        <td style="padding: 4px 0;">${step2.firstName} ${step2.middleName ? step2.middleName + " " : ""}${step2.lastName}</td>
      </tr>
      <tr>
        <td style="padding: 4px 0; font-weight: 600;">Email:</td>
        <td style="padding: 4px 0;">${step2.email}</td>
      </tr>
      <tr>
        <td style="padding: 4px 0; font-weight: 600;">Phone:</td>
        <td style="padding: 4px 0;">${step2.phone}</td>
      </tr>
    </table>
  `;

  // Build Screening Response Section
  const willingButuan = step3.willingToBeAssignedInButuan === "Other" 
    ? step3.willingToBeAssignedInButuanDetails 
    : step3.willingToBeAssignedInButuan;

  const willingStart = step3.willingToStartASAP === "Other" 
    ? step3.willingToStartASAPDetails 
    : step3.willingToStartASAP;

  const screeningHtml = `
    <h3 style="color: #334155; font-size: 16px; margin-top: 24px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">Screening Questions</h3>
    <div style="font-size: 14px; color: #475569;">
      <p style="margin-bottom: 8px;"><strong>Willing to be assigned in Butuan?</strong><br>${willingButuan}</p>
      <p style="margin-bottom: 8px;"><strong>Willing to start ASAP?</strong><br>${willingStart}</p>
      <p style="margin-bottom: 8px;"><strong>Why should we hire you?</strong><br>${step3.whyShouldWeHireYou}</p>
    </div>
  `;

  // Build Documents Section with Black Buttons
  let documentsHtml = "";
  if (documents && documents.length > 0) {
    let buttonsHtml = "";
    
    // Explicitly iterate the structured documents
    for (const doc of documents) {
        if (!doc.url) continue;

        buttonsHtml += `
          <div style="margin-bottom: 12px;">
            <p style="margin: 0 0 4px 0; font-size: 13px; font-weight: 600; color: #475569;">${doc.name}</p>
            <a href="${doc.url}" target="_blank" style="display: inline-block; background-color: #000000; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">
              View File
            </a>
          </div>
        `;
    }

    if (buttonsHtml) {
        documentsHtml = `
          <h3 style="color: #334155; font-size: 16px; margin-top: 24px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">Uploaded Documents</h3>
          <div style="margin-top: 8px;">
            ${buttonsHtml}
          </div>
        `;
    }
  }

  const messageBody = `
    <p>Dear ${step2.firstName},</p>
    <p>We have successfully received your application for the <strong>${jobTitle}</strong> position.</p>
    <p>Below is a copy of your response:</p>
    
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; margin-top: 16px;">
      ${personalInfoHtml}
      ${screeningHtml}
      ${documentsHtml}
    </div>

    <p style="margin-top: 24px;">We will review your application and get back to you soon.</p>
  `;

  return getApplicantEmailHTML(
    name,
    `Application Received - ${jobTitle}`,
    messageBody
  );
}

// Helper to decode filename from URL if encoded
function decodedFilename(filename: string): string {
    try {
        return decodeURIComponent(filename);
    } catch {
        return filename;
    }
}

function truncate(str: string, n: number) {
  return (str.length > n) ? str.slice(0, n-1) + '&hellip;' : str;
}

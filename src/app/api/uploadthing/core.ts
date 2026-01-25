import { createUploadthing, type FileRouter } from "uploadthing/next";

const f = createUploadthing();

export const ourFileRouter = {
  // PDF uploader for documents
  pdfUploader: f({ pdf: { maxFileSize: "4MB", maxFileCount: 10 } })
    .onUploadComplete(async ({ file }) => {
      console.log("PDF uploaded:", file.ufsUrl);
      return { url: file.ufsUrl };
    }),

  // Reference file uploader for jobs (images and pdfs)
  referenceFileUploader: f({ 
    pdf: { maxFileSize: "4MB", maxFileCount: 10 },
    image: { maxFileSize: "4MB", maxFileCount: 10 } 
  })
    .onUploadComplete(async ({ file }) => {
      console.log("Reference file uploaded:", file.ufsUrl);
      return { url: file.ufsUrl, name: file.name };
    }),

  // Image uploader for 1x1 photo
  imageUploader: f({ image: { maxFileSize: "2MB", maxFileCount: 1 } })
    .onUploadComplete(async ({ file }) => {
      console.log("Image uploaded:", file.ufsUrl);
      return { url: file.ufsUrl };
    }),

  // Multiple certificates uploader
  certificatesUploader: f({ pdf: { maxFileSize: "4MB", maxFileCount: 10 } })
    .onUploadComplete(async ({ file }) => {
      console.log("Certificate uploaded:", file.ufsUrl);
      return { url: file.ufsUrl };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;

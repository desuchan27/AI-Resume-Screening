import type { JobDetail } from "@/server/data/jobs";
import type {
ApplicationFormGroup,
ApplicationFormItem,
} from "@/types/application-form";

export type JobFormProps = {
  type: "add" | "edit";
  slug?: string;
  job?: JobDetail;
};

export type RequirementInput = {
  localId: string;
  name: string;
  description: string;
  isMandatory: boolean;
  acceptsMultiple: boolean;
  fileTypes: ("image" | "pdf")[];
};

export type QualificationInput = {
  localId: string;
  name: string;
  description: string;
  weight: number;
};

export type ScoringBandInput = {
  localId: string;
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

export type EditableStatus = "DRAFT" | "ACTIVE" | "CLOSED";

export type FetchedQualification = {
  id?: string;
  name?: string;
  description?: string | null;
  weight?: number | null;
};

export type FetchedRequirement = {
  id?: string;
  name?: string;
  description?: string | null;
  isMandatory?: boolean | null;
  acceptsMultiple?: boolean | null;
  fileTypes?: ("image" | "pdf")[] | null;
  fileType?: "image" | "pdf" | null;
};

export type FetchedScoringBand = {
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

export type FetchedJob = {
  passingScore?: number | null;
  scoringBands?: FetchedScoringBand[] | null;
};

export type FetchedApplicationFormItem = Partial<ApplicationFormItem>;

export type FetchedApplicationFormGroup = Partial<ApplicationFormGroup> & {
  items?: FetchedApplicationFormItem[];
};

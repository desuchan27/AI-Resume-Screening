export type ApplicationFormFieldType =
  | "text"
  | "textarea"
  | "radio"
  | "consent"
  | "multiCheckbox";

export interface ApplicationFormItem {
  id: string;
  label: string;
  fieldKey: string;
  type: ApplicationFormFieldType;
  isMandatory: boolean;
  description?: string;
  placeholder?: string;
  options?: string[];
  allowOther?: boolean;
  autoFillEnabled?: boolean;
  autoFillRequirementName?: string;
}

export interface ApplicationFormGroup {
  id: string;
  title: string;
  description?: string;
  pageTitle?: string;
  order: number;
  items: ApplicationFormItem[];
}

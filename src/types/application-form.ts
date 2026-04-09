export type ApplicationFormFieldType =
  | "text"
  | "textarea"
  | "radio"
  | "consent"
  | "multiCheckbox";

export type ApplicationFormAutoFillSource =
  | "infer-from-label"
  | "firstName"
  | "middleName"
  | "middleInitial"
  | "lastName"
  | "suffix"
  | "email"
  | "phone"
  | "address"
  | "educationalAttainment"
  | "courseDegree"
  | "schoolGraduated";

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
  autoFillSource?: ApplicationFormAutoFillSource;
}

export interface ApplicationFormGroup {
  id: string;
  title: string;
  description?: string;
  pageTitle?: string;
  order: number;
  items: ApplicationFormItem[];
}

import { UserRole } from "@/types/auth";

export interface Admin {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  image?: string;
}
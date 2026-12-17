// import { organizationClient } from "better-auth/client/plugins";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { auth } from "@/lib/auth";
export const authClient = createAuthClient({
  // plugins: [organizationClient()],
  plugins: [inferAdditionalFields<typeof auth>()],
});



import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

// cache() makes the layout, the page and any actions in one request share a single session lookup.
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

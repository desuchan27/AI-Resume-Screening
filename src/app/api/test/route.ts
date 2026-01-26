import { NextResponse } from "next/server";

export async function GET() {
    return NextResponse.json({
        ok: true,
        hasSecret: !!process.env.UPLOADTHING_SECRET,
        nodeVersion: process.version,
    });
}

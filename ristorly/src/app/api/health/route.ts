import { NextResponse } from 'next/server';

// Liveness only: no database access, no secrets, no tenant data.
export function GET() {
  return NextResponse.json({ status: 'ok', service: 'ristorly' });
}

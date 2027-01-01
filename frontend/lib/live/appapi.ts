/** Helpers shared by the business app API routes. */
import { NextResponse } from 'next/server';
import { BookingError } from './booking';
import { BusyError } from './lock';

export function bfail(e: unknown) {
  const err = e as Error & { status?: number; code?: string };
  let status = err.status || 400;
  if (e instanceof BookingError) status = e.code === 'not_found' ? 404 : e.code === 'conflict' || e.code === 'expired' ? 409 : 422;
  if (e instanceof BusyError) status = 409;
  return NextResponse.json({ error: err.message || String(e), code: err.code || (e instanceof BookingError ? e.code : undefined) }, { status });
}

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);

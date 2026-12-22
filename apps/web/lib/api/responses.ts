import { NextResponse } from "next/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

const PRIVATE_READ_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, x-acting-fursona-id",
};

/**
 * Centralized API response utilities for consistent error handling.
 * Prevents duplication and ensures uniform status codes across routes.
 */

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbidden(message = "Access denied") {
  return NextResponse.json(
    { error: message },
    { status: 403, headers: NO_STORE_HEADERS },
  );
}

export function notFound(message: string = "Resource not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function serverError(message: string) {
  console.error("API request failed:", message);
  return NextResponse.json(
    { error: "Something went wrong. Please try again." },
    { status: 500 },
  );
}

export function conflict(message: string) {
  return NextResponse.json({ error: message }, { status: 409 });
}

export function created<T>(data: T) {
  return NextResponse.json(data, { status: 201 });
}

export function ok<T>(data: T) {
  return NextResponse.json(data, { status: 200 });
}

export function okNoStore<T>(data: T) {
  return NextResponse.json(data, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}

export function okPrivateRead<T>(data: T) {
  return NextResponse.json(data, {
    status: 200,
    headers: PRIVATE_READ_HEADERS,
  });
}

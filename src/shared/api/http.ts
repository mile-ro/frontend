import type { ZodType } from "zod";
export async function api<T>(path:string, schema:ZodType<T>, signal:AbortSignal, method: "GET" | "POST" = "GET") {
  const response=await fetch(path,{method,signal,cache:"no-store",credentials:"same-origin"});
  if(!response.ok) throw new Error(String(response.status));
  return schema.parse(await response.json());
}

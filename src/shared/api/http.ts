import type { ZodType } from "zod";
export async function api<T>(path:string, schema:ZodType<T>, signal:AbortSignal, method: "GET" | "POST" | "PUT" = "GET", body?: unknown) {
  const response=await fetch(path,{method,signal,cache:"no-store",credentials:"same-origin",
    ...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  if(!response.ok) throw new Error(String(response.status));
  return schema.parse(await response.json());
}

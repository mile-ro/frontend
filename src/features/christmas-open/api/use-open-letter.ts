import { useQuery } from "@tanstack/react-query";
import { openedLetterSchema } from "@/entities/letter/model";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";

export function useOpenLetter(id:number|null){
  return useQuery({queryKey:["opened-letter",id],enabled:id!==null,
    queryFn:({signal})=>api(endpoints.open(id!),openedLetterSchema,signal,"POST"),
    staleTime:240000,gcTime:600000,retry:false});
}
export function openFailure(error:unknown){
  const status=error instanceof Error?error.message:"";
  if(status==="401")return "session";
  return ["403","404","409"].includes(status)?"closed":"retry";
}

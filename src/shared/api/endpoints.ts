export const endpoints = { open: (id:number) => "/api/letters/" + id + "/open", me: "/api/me", map: (id: string) => "/api/milemaps/" + encodeURIComponent(id) };

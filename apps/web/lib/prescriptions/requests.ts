export function isSameOrigin(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  return fetchSite
    ? fetchSite === "same-origin"
    : request.headers.get("origin") === new URL(request.url).origin;
}

export default async (request) => {
  const url = new URL(request.url);
  url.hostname = "api.telegram.org";
  return fetch(url.toString(), {
    method: request.method,
    headers: request.headers,
    body: request.body,
  });
};

export const config = { path: "/*" };
